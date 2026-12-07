/// <reference lib="webworker" />
import type * as Transformers from "@huggingface/transformers";
import type { FeatureExtractionPipeline, TextGenerationPipeline } from "@huggingface/transformers";
import type { Backend, ModelDType } from "@/types";
import { classifyError, type ChatMessage, type WorkerRequest, type WorkerResponse } from "../protocol";
import { TRANSFORMERS_VERSION } from "../vendor-version";

declare const self: DedicatedWorkerGlobalScope;

// Loaded at runtime from public/vendor (see scripts/vendor-transformers.mjs) instead of being bundled.
const VENDOR_DIR = "/vendor/transformers/";
let library: Promise<typeof Transformers> | null = null;

function lib(): Promise<typeof Transformers> {
  library ??= (import(/* webpackIgnore: true */ `${VENDOR_DIR}transformers.min.js?v=${TRANSFORMERS_VERSION}`) as Promise<typeof Transformers>).then(
    (t) => {
      t.env.allowLocalModels = false;
      t.env.useBrowserCache = true;
      const wasm = t.env.backends.onnx.wasm;
      if (wasm) wasm.wasmPaths = VENDOR_DIR;
      return t;
    }
  );
  return library;
}

interface Loaded<T> {
  pipe: T;
  device: Backend;
  modelId: string;
}

const embedders = new Map<string, Loaded<FeatureExtractionPipeline>>();
const generators = new Map<string, Loaded<TextGenerationPipeline>>();
const pending = new Map<string, Promise<void>>();
let stoppingCriteria: Transformers.InterruptableStoppingCriteria | null = null;

const post = (msg: WorkerResponse) => self.postMessage(msg);

function progressReporter(target: string) {
  const files = new Map<string, { loaded: number; total: number }>();
  return (event: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (event.status === "progress" && event.file) {
      files.set(event.file, { loaded: event.loaded ?? 0, total: event.total ?? 0 });
      let loaded = 0;
      let total = 0;
      files.forEach((f) => {
        loaded += f.loaded;
        total += f.total;
      });
      post({ type: "progress", target, loaded, total, progress: total ? (loaded / total) * 100 : 0, phase: "downloading" });
    } else if (event.status === "done" || event.status === "ready") {
      let loaded = 0;
      let total = 0;
      files.forEach((f) => {
        loaded += f.total;
        total += f.total;
      });
      post({ type: "progress", target, loaded, total, progress: 100, phase: "loading" });
    }
  };
}

async function load(req: Extract<WorkerRequest, { type: "load" }>) {
  const map = req.task === "feature-extraction" ? embedders : generators;
  const existing = map.get(req.target);
  if (existing && existing.modelId === req.modelId && existing.device === req.device) {
    post({ type: "loaded", requestId: req.requestId, target: req.target, device: existing.device, dtype: req.dtype, loadMs: 0 });
    return;
  }
  if (existing) {
    await (existing.pipe as { dispose?: () => Promise<void> }).dispose?.();
    map.delete(req.target);
  }

  const key = `${req.target}:${req.modelId}:${req.device}:${req.dtype}`;
  let job = pending.get(key);
  if (!job) {
    job = (async () => {
      const started = performance.now();
      const { pipeline } = await lib();
      // The pipeline() overloads produce a union too complex for TS; the task string fixes the runtime type.
      const create = pipeline as unknown as (task: string, model: string, options: Record<string, unknown>) => Promise<unknown>;
      const pipe = await create(req.task, req.modelId, {
        dtype: req.dtype as ModelDType,
        device: req.device,
        progress_callback: progressReporter(req.target),
      });
      map.set(req.target, { pipe, device: req.device, modelId: req.modelId } as never);
      post({
        type: "loaded",
        requestId: req.requestId,
        target: req.target,
        device: req.device,
        dtype: req.dtype,
        loadMs: performance.now() - started,
      });
    })().finally(() => pending.delete(key));
    pending.set(key, job);
    await job;
  } else {
    await job;
    const loaded = map.get(req.target);
    if (loaded) {
      post({ type: "loaded", requestId: req.requestId, target: req.target, device: loaded.device, dtype: req.dtype, loadMs: 0 });
    }
  }
}

async function embed(req: Extract<WorkerRequest, { type: "embed" }>) {
  const loaded = embedders.get(req.target);
  if (!loaded) throw new Error("Embedding model is not loaded.");
  const started = performance.now();
  const output = await loaded.pipe(req.texts, { pooling: "mean", normalize: true });
  const vectors = output.tolist() as number[][];
  post({ type: "embedded", requestId: req.requestId, vectors, latencyMs: performance.now() - started, device: loaded.device });
}

function countPromptTokens(pipe: TextGenerationPipeline, messages: ChatMessage[]): number {
  try {
    const ids = pipe.tokenizer.apply_chat_template(messages as never, {
      add_generation_prompt: true,
      tokenize: true,
      return_tensor: false,
    }) as unknown as number[];
    return Array.isArray(ids) ? ids.length : 0;
  } catch {
    return 0;
  }
}

async function generate(req: Extract<WorkerRequest, { type: "generate" }>) {
  const loaded = generators.get(req.target);
  if (!loaded) throw new Error("Generation model is not loaded.");
  const { pipe } = loaded;
  const { TextStreamer, InterruptableStoppingCriteria } = await lib();
  const stopping = new InterruptableStoppingCriteria();
  stoppingCriteria = stopping;

  let firstTokenAt: number | null = null;
  const started = performance.now();
  const streamer = new TextStreamer(pipe.tokenizer, {
    skip_prompt: true,
    skip_special_tokens: true,
    callback_function: (text: string) => {
      if (firstTokenAt === null) firstTokenAt = performance.now();
      post({ type: "token", requestId: req.requestId, text });
    },
  });

  const output = (await pipe(req.messages as never, {
    max_new_tokens: req.maxNewTokens,
    do_sample: false,
    repetition_penalty: 1.1,
    streamer,
    stopping_criteria: stopping,
  } as never)) as Array<{ generated_text: ChatMessage[] | string }>;
  const latencyMs = performance.now() - started;

  const generated = output[0]?.generated_text;
  const text = (Array.isArray(generated) ? generated.at(-1)?.content ?? "" : generated ?? "").trim();
  const outputTokens = text ? pipe.tokenizer.encode(text).length : 0;

  post({
    type: "generated",
    requestId: req.requestId,
    text,
    inputTokens: countPromptTokens(pipe, req.messages),
    outputTokens,
    latencyMs,
    firstTokenMs: firstTokenAt === null ? null : firstTokenAt - started,
    interrupted: stopping.interrupted,
    device: loaded.device,
    modelId: loaded.modelId,
  });
}

async function cacheStatus(req: Extract<WorkerRequest, { type: "cache-status" }>) {
  const cached: Record<string, boolean> = {};
  try {
    const cache = await caches.open("transformers-cache");
    const urls = (await cache.keys()).map((r) => r.url);
    // Keys look like "<repo id>/onnx/<file>"; HF URLs look like ".../<repo id>/resolve/<rev>/onnx/<file>".
    for (const key of req.modelIds) {
      const [repoId, file] = key.split("/onnx/");
      cached[key] = urls.some((u) => u.includes(`/${repoId}/resolve/`) && u.endsWith(`/onnx/${file}`));
    }
  } catch {
    for (const id of req.modelIds) cached[id] = false;
  }
  post({ type: "cache-status", requestId: req.requestId, cached });
}

self.addEventListener("message", async (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  if (req.type === "interrupt") {
    stoppingCriteria?.interrupt();
    return;
  }
  try {
    if (req.type === "load") await load(req);
    else if (req.type === "embed") await embed(req);
    else if (req.type === "generate") await generate(req);
    else if (req.type === "cache-status") await cacheStatus(req);
    else if (req.type === "unload") {
      const loaded = generators.get(req.target);
      await (loaded?.pipe as { dispose?: () => Promise<void> } | undefined)?.dispose?.();
      generators.delete(req.target);
      post({ type: "unloaded", requestId: req.requestId });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    post({
      type: "error",
      requestId: "requestId" in req ? req.requestId : undefined,
      target: "target" in req ? req.target : undefined,
      kind: classifyError(message),
      message,
    });
  }
});

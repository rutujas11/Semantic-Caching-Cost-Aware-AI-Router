import type { Backend, ModelDType } from "@/types";
import type { ChatMessage, ErrorKind, WorkerRequest, WorkerResponse } from "./protocol";

export class AIError extends Error {
  constructor(message: string, readonly kind: ErrorKind) {
    super(message);
    this.name = "AIError";
  }
}

type Pending = {
  resolve: (msg: WorkerResponse) => void;
  reject: (err: AIError) => void;
  onToken?: (text: string) => void;
};

type ProgressListener = (msg: Extract<WorkerResponse, { type: "progress" }>) => void;

let worker: Worker | null = null;
const pending = new Map<string, Pending>();
const progressListeners = new Set<ProgressListener>();
let counter = 0;

function getWorker(): Worker {
  if (typeof window === "undefined") throw new AIError("AI runs only in the browser.", "unsupported");
  if (!worker) {
    worker = new Worker(new URL("./workers/ai.worker.ts", import.meta.url), { type: "module" });
    worker.addEventListener("message", (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      if (msg.type === "progress") {
        progressListeners.forEach((l) => l(msg));
        return;
      }
      if (msg.type === "token") {
        pending.get(msg.requestId)?.onToken?.(msg.text);
        return;
      }
      if (!("requestId" in msg) || !msg.requestId) return;
      const p = pending.get(msg.requestId);
      if (!p) return;
      pending.delete(msg.requestId);
      if (msg.type === "error") p.reject(new AIError(friendlyMessage(msg.kind, msg.message), msg.kind));
      else p.resolve(msg);
    });
    worker.addEventListener("error", (event) => {
      const err = new AIError(event.message || "The AI worker crashed (possibly out of memory).", "oom");
      pending.forEach((p) => p.reject(err));
      pending.clear();
      worker = null;
    });
  }
  return worker;
}

function friendlyMessage(kind: ErrorKind, raw: string): string {
  switch (kind) {
    case "oom":
      return `The browser ran out of memory while running the model. Try a smaller model or close other tabs. (${raw})`;
    case "network":
      return `Model files could not be downloaded from Hugging Face. Check your connection and try again. (${raw})`;
    case "unsupported":
      return `This backend is not supported on this device. Switch to WASM in Settings. (${raw})`;
    default:
      return raw;
  }
}

function call<T extends WorkerResponse>(
  build: (requestId: string) => WorkerRequest,
  onToken?: (text: string) => void
): Promise<T> {
  const w = getWorker();
  const requestId = `r${++counter}`;
  return new Promise<T>((resolve, reject) => {
    pending.set(requestId, { resolve: resolve as (m: WorkerResponse) => void, reject, onToken });
    w.postMessage(build(requestId));
  });
}

export function onProgress(listener: ProgressListener): () => void {
  progressListeners.add(listener);
  return () => progressListeners.delete(listener);
}

export function loadModel(
  target: string,
  task: "feature-extraction" | "text-generation",
  modelId: string,
  dtype: ModelDType,
  device: Backend
) {
  return call<Extract<WorkerResponse, { type: "loaded" }>>((requestId) => ({
    type: "load",
    requestId,
    target,
    task,
    modelId,
    dtype,
    device,
  }));
}

export function embedTexts(texts: string[]) {
  return call<Extract<WorkerResponse, { type: "embedded" }>>((requestId) => ({
    type: "embed",
    requestId,
    target: "embedder",
    texts,
  }));
}

export function generateText(target: string, messages: ChatMessage[], maxNewTokens: number, onToken?: (t: string) => void) {
  return call<Extract<WorkerResponse, { type: "generated" }>>(
    (requestId) => ({ type: "generate", requestId, target, messages, maxNewTokens }),
    onToken
  );
}

export function interruptGeneration() {
  worker?.postMessage({ type: "interrupt" } satisfies WorkerRequest);
}

export function unloadModel(target: string) {
  return call((requestId) => ({ type: "unload", requestId, target }));
}

export async function checkModelCache(modelIds: string[]): Promise<Record<string, boolean>> {
  const res = await call<Extract<WorkerResponse, { type: "cache-status" }>>((requestId) => ({
    type: "cache-status",
    requestId,
    modelIds,
  }));
  return res.cached;
}

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { WorkerRequest, WorkerResponse } from "@/lib/ai/protocol";
import { classifyError } from "@/lib/ai/protocol";

// A stand-in Worker that speaks the real protocol so the client's request/response plumbing is exercised.
class FakeWorker {
  static last: FakeWorker | null = null;
  listeners: Array<(e: { data: WorkerResponse }) => void> = [];
  posted: WorkerRequest[] = [];
  constructor() {
    FakeWorker.last = this;
  }
  addEventListener(type: string, fn: (e: { data: WorkerResponse }) => void) {
    if (type === "message") this.listeners.push(fn);
  }
  emit(data: WorkerResponse) {
    this.listeners.forEach((l) => l({ data }));
  }
  postMessage(req: WorkerRequest) {
    this.posted.push(req);
    queueMicrotask(() => {
      if (req.type === "embed") {
        this.emit({ type: "embedded", requestId: req.requestId, vectors: req.texts.map(() => [0.6, 0.8]), latencyMs: 7, device: "wasm" });
      } else if (req.type === "generate") {
        this.emit({ type: "token", requestId: req.requestId, text: "Hel" });
        this.emit({ type: "token", requestId: req.requestId, text: "lo" });
        this.emit({
          type: "generated",
          requestId: req.requestId,
          text: "Hello",
          inputTokens: 12,
          outputTokens: 2,
          latencyMs: 50,
          firstTokenMs: 10,
          interrupted: false,
          device: "webgpu",
          modelId: "HuggingFaceTB/SmolLM2-360M-Instruct",
        });
      } else if (req.type === "load") {
        this.emit({ type: "error", requestId: req.requestId, target: req.target, kind: "network", message: "Failed to fetch" });
      }
    });
  }
}

beforeAll(() => {
  vi.stubGlobal("window", {});
  vi.stubGlobal("Worker", FakeWorker);
});
afterAll(() => vi.unstubAllGlobals());

describe("embedding & generation interface", () => {
  it("embedTexts sends texts to the worker and returns vectors with measured latency", async () => {
    const { embedTexts } = await import("@/lib/ai/ai-client");
    const res = await embedTexts(["What is semantic caching?"]);
    expect(FakeWorker.last!.posted.at(-1)).toMatchObject({ type: "embed", target: "embedder", texts: ["What is semantic caching?"] });
    expect(res.vectors).toEqual([[0.6, 0.8]]);
    expect(res.latencyMs).toBe(7);
  });

  it("generateText streams tokens and reports the model and device actually used", async () => {
    const { generateText } = await import("@/lib/ai/ai-client");
    const tokens: string[] = [];
    const res = await generateText("small", [{ role: "user", content: "hi" }], 64, (t) => tokens.push(t));
    expect(tokens.join("")).toBe("Hello");
    expect(res).toMatchObject({ text: "Hello", device: "webgpu", modelId: "HuggingFaceTB/SmolLM2-360M-Instruct", inputTokens: 12 });
  });

  it("surfaces worker errors as typed AIErrors with a helpful message", async () => {
    const { loadModel, AIError } = await import("@/lib/ai/ai-client");
    const err = await loadModel("small", "text-generation", "x/y", "q4", "wasm").catch((e) => e);
    expect(err).toBeInstanceOf(AIError);
    expect(err.kind).toBe("network");
    expect(err.message).toMatch(/Hugging Face/);
  });
});

describe("classifyError", () => {
  it("recognises common failure modes", () => {
    expect(classifyError("RangeError: Array buffer allocation failed")).toBe("oom");
    expect(classifyError("TypeError: Failed to fetch")).toBe("network");
    expect(classifyError("No available adapters. WebGPU is not supported")).toBe("unsupported");
    expect(classifyError("something odd")).toBe("unknown");
  });
});

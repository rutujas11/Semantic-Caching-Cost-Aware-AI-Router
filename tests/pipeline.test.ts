import { describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { runQuery, type GenerationResult, type PipelineDeps } from "@/lib/pipeline/run-query";
import type { CacheEntry, ModelTier } from "@/types";
import { EMB_MODEL, settings, UID, unit } from "./fixtures";

const VECTORS: Record<string, number[]> = {
  "What is semantic caching?": unit([1, 0, 0]),
  "Can you explain what semantic caching is?": unit([0.97, 0.243, 0]), // cos ≈ 0.97
  "What is Docker?": unit([0, 1, 0]),
};

function makeDeps(overrides: Partial<PipelineDeps> = {}) {
  let id = 0;
  let clock = 0;
  const generate = vi.fn(async (tier: ModelTier, query: string): Promise<GenerationResult> => ({
    text: `model output for: ${query}`,
    inputTokens: 30,
    outputTokens: 90,
    latencyMs: 1234,
    firstTokenMs: 200,
    interrupted: false,
    device: "wasm",
    modelId: tier === "large" ? "HuggingFaceTB/SmolLM2-1.7B-Instruct" : "HuggingFaceTB/SmolLM2-360M-Instruct",
  }));
  const embed = vi.fn(async (text: string) => ({ vector: VECTORS[text] ?? unit([0, 0, 1]), latencyMs: 12 }));
  const deps: PipelineDeps = {
    now: () => 10_000,
    clock: () => (clock += 1),
    newId: () => `id${++id}`,
    embed,
    prepareModel: async (tier) => ({ tier, fallbackReason: null }),
    generate,
    ...overrides,
  };
  return { deps, generate, embed };
}

const input = (query: string, entries: CacheEntry[] = [], extra = {}) => ({
  query,
  uid: UID,
  settings,
  entries,
  embeddingModelId: EMB_MODEL,
  manualTier: null,
  bypassCache: false,
  ...extra,
});

describe("runQuery pipeline", () => {
  it("first request is a miss that runs real generation and produces a cache entry", async () => {
    const { deps, generate, embed } = makeDeps();
    const r = await runQuery(input("What is semantic caching?"), deps);
    expect(r.log.cacheStatus).toBe("miss");
    expect(embed).toHaveBeenCalledWith("What is semantic caching?");
    expect(generate).toHaveBeenCalledTimes(1);
    expect(r.response).toBe("model output for: What is semantic caching?");
    expect(r.newEntry).toMatchObject({ ownerUid: UID, originalQuery: "What is semantic caching?", hitCount: 0, embeddingModelId: EMB_MODEL });
    expect(r.newEntry!.expiresAt - r.newEntry!.createdAt).toBe(settings.cacheTtlMinutes * 60_000);
    expect(r.log.actualApiCost).toBe(0);
    expect(r.log.estimatedCost).toBeGreaterThan(0);
  });

  it("an identical repeat is an exact hit that skips embedding and inference", async () => {
    const first = await runQuery(input("What is semantic caching?"), makeDeps().deps);
    const { deps, generate, embed } = makeDeps();
    const r = await runQuery(input("what is semantic caching", [first.newEntry!]), deps);
    expect(r.log.cacheStatus).toBe("hit-exact");
    expect(embed).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
    expect(r.response).toBe(first.response);
    expect(r.hitEntry!.hitCount).toBe(1);
    expect(r.log.estimatedCost).toBe(0);
    expect(r.log.estimatedCostAvoided).toBeGreaterThan(0);
  });

  it("a close paraphrase above the threshold is a semantic hit", async () => {
    const first = await runQuery(input("What is semantic caching?"), makeDeps().deps);
    const { deps, generate } = makeDeps();
    const r = await runQuery(input("Can you explain what semantic caching is?", [first.newEntry!]), deps);
    expect(r.log.cacheStatus).toBe("hit-semantic");
    expect(r.log.similarityScore).toBeGreaterThanOrEqual(settings.similarityThreshold);
    expect(r.log.matchedQuery).toBe("What is semantic caching?");
    expect(generate).not.toHaveBeenCalled();
  });

  it("an unrelated question below the threshold is a miss and never returns the unrelated answer", async () => {
    const first = await runQuery(input("What is semantic caching?"), makeDeps().deps);
    const { deps } = makeDeps();
    const r = await runQuery(input("What is Docker?", [first.newEntry!]), deps);
    expect(r.log.cacheStatus).toBe("miss");
    expect(r.response).not.toBe(first.response);
    expect(r.log.similarityScore).toBeLessThan(settings.similarityThreshold);
  });

  it("records an honest fallback when the routed model is unavailable", async () => {
    const { deps, generate } = makeDeps({
      prepareModel: async () => ({ tier: "small", fallbackReason: "large model not downloaded" }),
    });
    const r = await runQuery(input("Explain how to design a scalable RAG system with semantic caching and intelligent routing."), deps);
    expect(r.log.routedTier).toBe("large");
    expect(r.log.modelTier).toBe("small");
    expect(r.log.selectedModel).toBe("HuggingFaceTB/SmolLM2-360M-Instruct");
    expect(r.log.fallbackReason).toMatch(/not downloaded/);
    expect(generate.mock.calls[0]![0]).toBe("small");
  });

  it("propagates generation failures instead of inventing a response", async () => {
    const { deps } = makeDeps({ generate: async () => Promise.reject(new Error("out of memory")) });
    await expect(runQuery(input("What is Docker?"), deps)).rejects.toThrow("out of memory");
  });

  it("rejects an empty model output rather than caching it", async () => {
    const { deps } = makeDeps({
      generate: async () => ({ text: "", inputTokens: 1, outputTokens: 0, latencyMs: 1, firstTokenMs: null, interrupted: false, device: "wasm", modelId: "m" }),
    });
    await expect(runQuery(input("What is Docker?"), deps)).rejects.toThrow(/empty response/);
  });

  it("does not cache an interrupted (partial) generation", async () => {
    const { deps } = makeDeps({
      generate: async () => ({ text: "partial", inputTokens: 1, outputTokens: 1, latencyMs: 1, firstTokenMs: 1, interrupted: true, device: "wasm", modelId: "m" }),
    });
    const r = await runQuery(input("What is Docker?"), deps);
    expect(r.newEntry).toBeNull();
  });

  it("bypasses the cache when embeddings are unavailable", async () => {
    const { deps } = makeDeps({ embed: null });
    const r = await runQuery(input("What is Docker?"), deps);
    expect(r.log.cacheStatus).toBe("bypass");
    expect(r.newEntry).toBeNull();
  });

  it("regenerate (bypassCache) skips lookup but still embeds the fresh answer for caching", async () => {
    const first = await runQuery(input("What is semantic caching?"), makeDeps().deps);
    const { deps, generate, embed } = makeDeps();
    const r = await runQuery(input("What is semantic caching?", [first.newEntry!], { bypassCache: true }), deps);
    expect(r.log.cacheStatus).toBe("bypass");
    expect(generate).toHaveBeenCalled();
    expect(embed).toHaveBeenCalled();
    expect(r.newEntry).not.toBeNull();
  });

  it("validates the query before doing any work", async () => {
    const { deps, embed } = makeDeps();
    await expect(runQuery(input("   "), deps)).rejects.toThrow(/empty/);
    expect(embed).not.toHaveBeenCalled();
  });
});

describe("no mock AI responses in the source tree", () => {
  function files(dir: string): string[] {
    return readdirSync(dir).flatMap((f) => {
      const p = path.join(dir, f);
      return statSync(p).isDirectory() ? files(p) : [p];
    });
  }

  it("generation goes only through the Transformers.js worker", () => {
    const src = path.resolve(__dirname, "../src");
    const all = files(src).filter((f) => /\.(ts|tsx)$/.test(f));
    const worker = readFileSync(path.join(src, "lib/ai/workers/ai.worker.ts"), "utf8");
    expect(worker).toMatch(/from "@huggingface\/transformers"/);
    expect(worker).toMatch(/"text-generation"|req\.task/);
    for (const f of all) {
      const text = readFileSync(f, "utf8");
      expect(text, f).not.toMatch(/knowledge-base|mockResponse|cannedResponse|fakeResponse/i);
    }
  });
});

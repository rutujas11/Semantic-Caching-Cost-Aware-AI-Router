import type { CacheEntry, RequestLog } from "@/types";
import { DEFAULT_SETTINGS } from "@/config/defaults";
import { normalizeQuery } from "@/lib/cache/semantic-cache";

export const UID = "user-123";
export const EMB_MODEL = "Xenova/all-MiniLM-L6-v2";
export const settings = DEFAULT_SETTINGS;

export function unit(v: number[]): number[] {
  const n = Math.hypot(...v);
  return v.map((x) => x / n);
}

export function entry(overrides: Partial<CacheEntry> = {}): CacheEntry {
  const originalQuery = overrides.originalQuery ?? "What is semantic caching?";
  return {
    id: "e1",
    ownerUid: UID,
    originalQuery,
    normalizedQuery: normalizeQuery(originalQuery),
    response: "Semantic caching reuses answers for similar questions.",
    embedding: unit([1, 0, 0]),
    embeddingModelId: EMB_MODEL,
    modelId: "HuggingFaceTB/SmolLM2-360M-Instruct",
    modelTier: "small",
    backend: "wasm",
    inputTokens: 40,
    outputTokens: 120,
    createdAt: 1000,
    expiresAt: 1000 + 60_000,
    hitCount: 0,
    lastAccessedAt: 1000,
    ...overrides,
  };
}

export function log(overrides: Partial<RequestLog> = {}): RequestLog {
  return {
    id: Math.random().toString(36).slice(2),
    ownerUid: UID,
    query: "q",
    cacheStatus: "miss",
    similarityScore: null,
    matchedQuery: null,
    matchedEntryId: null,
    selectedModel: "HuggingFaceTB/SmolLM2-360M-Instruct",
    modelTier: "small",
    routedTier: "small",
    routingMode: "auto",
    routingReason: "",
    fallbackReason: null,
    complexityScore: 10,
    backend: "wasm",
    embeddingLatencyMs: 10,
    lookupLatencyMs: 1,
    inferenceLatencyMs: 1000,
    totalLatencyMs: 1100,
    inputTokens: 40,
    outputTokens: 100,
    tokenEstimate: 140,
    actualApiCost: 0,
    estimatedCost: 0.001,
    estimatedCostAvoided: 0,
    estimatedCostWithoutCache: 0.001,
    createdAt: 1_700_000_000_000,
    ...overrides,
  };
}

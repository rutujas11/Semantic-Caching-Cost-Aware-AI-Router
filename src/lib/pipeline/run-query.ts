import type {
  Backend,
  CacheEntry,
  CacheLookupResult,
  ModelTier,
  RequestLog,
  RoutingDecision,
  UserSettings,
} from "@/types";
import { findExactMatch, findSemanticMatch, normalizeQuery } from "@/lib/cache/semantic-cache";
import { routeQuery } from "@/lib/routing/router";
import { estimateHostedCost } from "@/lib/cost/cost";
import { validateQuery } from "@/lib/firebase/validators";

export type PipelinePhase = "lookup" | "embedding" | "routing" | "loading-model" | "generating" | "done";

export interface GenerationResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  firstTokenMs: number | null;
  interrupted: boolean;
  device: Backend;
  modelId: string;
}

export interface PipelineDeps {
  now: () => number;
  clock: () => number;
  embed: ((text: string) => Promise<{ vector: number[]; latencyMs: number }>) | null;
  /** Ensures a model for the tier is ready; may fall back to another tier and must say why. */
  prepareModel: (tier: ModelTier) => Promise<{ tier: ModelTier; fallbackReason: string | null }>;
  generate: (tier: ModelTier, query: string, onToken: (t: string) => void) => Promise<GenerationResult>;
  newId: () => string;
}

export interface PipelineInput {
  query: string;
  uid: string;
  settings: UserSettings;
  entries: CacheEntry[];
  embeddingModelId: string;
  manualTier: ModelTier | null;
  bypassCache: boolean;
  onPhase?: (phase: PipelinePhase) => void;
  onToken?: (text: string) => void;
}

export interface PipelineResult {
  response: string;
  log: RequestLog;
  lookup: CacheLookupResult | null;
  routing: RoutingDecision | null;
  hitEntry: CacheEntry | null;
  newEntry: CacheEntry | null;
  generation: GenerationResult | null;
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

export async function runQuery(input: PipelineInput, deps: PipelineDeps): Promise<PipelineResult> {
  const query = validateQuery(input.query);
  const { settings } = input;
  const started = deps.clock();
  const now = deps.now();
  const phase = (p: PipelinePhase) => input.onPhase?.(p);

  let embedding: number[] | null = null;
  let embeddingLatencyMs = 0;
  let lookupLatencyMs = 0;
  let lookup: CacheLookupResult | null = null;

  if (!input.bypassCache) {
    phase("lookup");
    const t0 = deps.clock();
    const exact = findExactMatch(input.entries, query, now, input.embeddingModelId);
    lookupLatencyMs = deps.clock() - t0;
    if (exact) {
      lookup = { status: "hit-exact", entry: exact, bestScore: 1, bestQuery: exact.originalQuery, comparisons: 1 };
    } else if (deps.embed) {
      phase("embedding");
      const emb = await deps.embed(query);
      embedding = emb.vector;
      embeddingLatencyMs = emb.latencyMs;
      phase("lookup");
      const t1 = deps.clock();
      lookup = findSemanticMatch(input.entries, embedding, settings.similarityThreshold, now, input.embeddingModelId);
      lookupLatencyMs += deps.clock() - t1;
    }
  }

  const baseLog = {
    id: deps.newId(),
    ownerUid: input.uid,
    query,
    actualApiCost: 0,
    createdAt: now,
    embeddingLatencyMs,
    lookupLatencyMs,
  };

  if (lookup?.entry && (lookup.status === "hit-exact" || lookup.status === "hit-semantic")) {
    const entry = lookup.entry;
    const avoided = estimateHostedCost(entry.inputTokens, entry.outputTokens, settings.pricing[entry.modelTier]);
    const hitEntry: CacheEntry = { ...entry, hitCount: entry.hitCount + 1, lastAccessedAt: now };
    phase("done");
    const { score } = routeQuery(query, settings.complexityThreshold);
    return {
      response: entry.response,
      lookup,
      routing: null,
      hitEntry,
      newEntry: null,
      generation: null,
      log: {
        ...baseLog,
        cacheStatus: lookup.status,
        similarityScore: lookup.bestScore,
        matchedQuery: entry.originalQuery,
        matchedEntryId: entry.id,
        selectedModel: entry.modelId,
        modelTier: entry.modelTier,
        routedTier: null,
        routingMode: "auto",
        routingReason: "Served from semantic cache; no model inference was needed.",
        fallbackReason: null,
        complexityScore: score,
        backend: null,
        inferenceLatencyMs: 0,
        totalLatencyMs: deps.clock() - started,
        inputTokens: 0,
        outputTokens: 0,
        tokenEstimate: 0,
        estimatedCost: 0,
        estimatedCostAvoided: avoided,
        estimatedCostWithoutCache: avoided,
      },
    };
  }

  phase("routing");
  const routing = routeQuery(query, settings.complexityThreshold, input.manualTier);

  phase("loading-model");
  const prepared = await deps.prepareModel(routing.tier);

  phase("generating");
  const generation = await deps.generate(prepared.tier, query, (t) => input.onToken?.(t));
  if (!generation.text) throw new Error("The model returned an empty response. Try rephrasing or a larger model.");

  // Embed after a bypass (e.g. regenerate) so the fresh answer can still be cached.
  if (!embedding && deps.embed) {
    const emb = await deps.embed(query);
    embedding = emb.vector;
    embeddingLatencyMs += emb.latencyMs;
  }

  const cost = estimateHostedCost(generation.inputTokens, generation.outputTokens, settings.pricing[prepared.tier]);
  const createdAt = now;
  const newEntry: CacheEntry | null =
    embedding && !generation.interrupted
      ? {
          id: deps.newId(),
          ownerUid: input.uid,
          originalQuery: query,
          normalizedQuery: normalizeQuery(query),
          response: generation.text,
          embedding: embedding.map(round6),
          embeddingModelId: input.embeddingModelId,
          modelId: generation.modelId,
          modelTier: prepared.tier,
          backend: generation.device,
          inputTokens: generation.inputTokens,
          outputTokens: generation.outputTokens,
          createdAt,
          expiresAt: createdAt + settings.cacheTtlMinutes * 60_000,
          hitCount: 0,
          lastAccessedAt: createdAt,
        }
      : null;

  phase("done");
  return {
    response: generation.text,
    lookup,
    routing,
    hitEntry: null,
    newEntry,
    generation,
    log: {
      ...baseLog,
      embeddingLatencyMs,
      cacheStatus: input.bypassCache || !lookup ? "bypass" : "miss",
      similarityScore: lookup?.bestScore ?? null,
      matchedQuery: lookup?.bestQuery ?? null,
      matchedEntryId: null,
      selectedModel: generation.modelId,
      modelTier: prepared.tier,
      routedTier: routing.tier,
      routingMode: routing.mode,
      routingReason: routing.reason,
      fallbackReason: prepared.fallbackReason,
      complexityScore: routing.score,
      backend: generation.device,
      inferenceLatencyMs: generation.latencyMs,
      totalLatencyMs: deps.clock() - started,
      inputTokens: generation.inputTokens,
      outputTokens: generation.outputTokens,
      tokenEstimate: generation.inputTokens + generation.outputTokens,
      estimatedCost: cost,
      estimatedCostAvoided: 0,
      estimatedCostWithoutCache: cost,
    },
  };
}

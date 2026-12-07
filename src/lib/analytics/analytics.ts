import type { Backend, RequestLog } from "@/types";

export interface AnalyticsSummary {
  totalRequests: number;
  cacheHits: number;
  exactHits: number;
  semanticHits: number;
  cacheMisses: number;
  bypassed: number;
  hitRate: number;
  actualApiCost: number;
  estimatedHostedCost: number;
  estimatedCostWithoutCache: number;
  estimatedCostAvoided: number;
  estimatedSavingsPercent: number;
  avgTotalLatencyMs: number;
  avgInferenceLatencyMs: number;
  avgLookupLatencyMs: number;
  avgEmbeddingLatencyMs: number;
  smallModelRequests: number;
  largeModelRequests: number;
  fallbacks: number;
  totalTokens: number;
}

const avg = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

export function isHit(log: RequestLog): boolean {
  return log.cacheStatus === "hit-exact" || log.cacheStatus === "hit-semantic";
}

export function summarize(logs: RequestLog[]): AnalyticsSummary {
  const hits = logs.filter(isHit);
  const generated = logs.filter((l) => !isHit(l));
  const estimatedHostedCost = logs.reduce((s, l) => s + l.estimatedCost, 0);
  const estimatedCostWithoutCache = logs.reduce((s, l) => s + l.estimatedCostWithoutCache, 0);
  const estimatedCostAvoided = estimatedCostWithoutCache - estimatedHostedCost;

  return {
    totalRequests: logs.length,
    cacheHits: hits.length,
    exactHits: logs.filter((l) => l.cacheStatus === "hit-exact").length,
    semanticHits: logs.filter((l) => l.cacheStatus === "hit-semantic").length,
    cacheMisses: logs.filter((l) => l.cacheStatus === "miss").length,
    bypassed: logs.filter((l) => l.cacheStatus === "bypass").length,
    hitRate: logs.length ? (hits.length / logs.length) * 100 : 0,
    actualApiCost: logs.reduce((s, l) => s + l.actualApiCost, 0),
    estimatedHostedCost,
    estimatedCostWithoutCache,
    estimatedCostAvoided,
    estimatedSavingsPercent: estimatedCostWithoutCache > 0 ? (estimatedCostAvoided / estimatedCostWithoutCache) * 100 : 0,
    avgTotalLatencyMs: avg(logs.map((l) => l.totalLatencyMs)),
    avgInferenceLatencyMs: avg(generated.map((l) => l.inferenceLatencyMs)),
    avgLookupLatencyMs: avg(logs.map((l) => l.lookupLatencyMs)),
    avgEmbeddingLatencyMs: avg(logs.filter((l) => l.embeddingLatencyMs > 0).map((l) => l.embeddingLatencyMs)),
    smallModelRequests: generated.filter((l) => l.modelTier === "small").length,
    largeModelRequests: generated.filter((l) => l.modelTier === "large").length,
    fallbacks: logs.filter((l) => l.fallbackReason).length,
    totalTokens: generated.reduce((s, l) => s + l.tokenEstimate, 0),
  };
}

/** Nearest-rank percentile. */
export function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank - 1))] as number;
}

export type Outcome = "cache" | "small" | "large";

export function outcomeOf(log: RequestLog): Outcome | null {
  if (isHit(log)) return "cache";
  if (log.modelTier === "small") return "small";
  if (log.modelTier === "large") return "large";
  return null;
}

export interface LatencyPercentiles {
  outcome: Outcome;
  p50: number;
  p90: number;
  p99: number;
  count: number;
}

export function latencyPercentiles(logs: RequestLog[]): LatencyPercentiles[] {
  return (["cache", "small", "large"] as Outcome[]).map((outcome) => {
    const values = logs.filter((l) => outcomeOf(l) === outcome).map((l) => l.totalLatencyMs);
    return {
      outcome,
      p50: percentile(values, 50),
      p90: percentile(values, 90),
      p99: percentile(values, 99),
      count: values.length,
    };
  });
}

export interface TimeBucket {
  label: string;
  start: number;
  cache: number;
  small: number;
  large: number;
  estimatedCost: number;
  estimatedCostWithoutCache: number;
}

/** Groups logs into equal buckets across [from, to]. Buckets are hours for ranges ≤ 2 days, otherwise days. */
export function bucketize(logs: RequestLog[], from: number, to: number): TimeBucket[] {
  const span = Math.max(1, to - from);
  const hour = 3_600_000;
  const size = span <= 2 * 24 * hour ? (span <= 3 * hour ? 5 * 60_000 : hour) : 24 * hour;
  const start = Math.floor(from / size) * size;
  const buckets: TimeBucket[] = [];
  for (let t = start; t <= to; t += size) {
    const d = new Date(t);
    const label =
      size >= 24 * hour
        ? d.toLocaleDateString(undefined, { month: "short", day: "numeric" })
        : d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    buckets.push({ label, start: t, cache: 0, small: 0, large: 0, estimatedCost: 0, estimatedCostWithoutCache: 0 });
  }
  for (const log of logs) {
    if (log.createdAt < start || log.createdAt > to) continue;
    const idx = Math.min(buckets.length - 1, Math.floor((log.createdAt - start) / size));
    const bucket = buckets[idx];
    if (!bucket) continue;
    const outcome = outcomeOf(log);
    if (outcome) bucket[outcome] += 1;
    bucket.estimatedCost += log.estimatedCost;
    bucket.estimatedCostWithoutCache += log.estimatedCostWithoutCache;
  }
  return buckets;
}

export function backendDistribution(logs: RequestLog[]): Array<{ backend: Backend | "cache"; count: number }> {
  const counts: Record<string, number> = { webgpu: 0, wasm: 0, cache: 0 };
  for (const log of logs) {
    if (isHit(log)) counts.cache = (counts.cache ?? 0) + 1;
    else if (log.backend) counts[log.backend] = (counts[log.backend] ?? 0) + 1;
  }
  return [
    { backend: "webgpu", count: counts.webgpu ?? 0 },
    { backend: "wasm", count: counts.wasm ?? 0 },
    { backend: "cache", count: counts.cache ?? 0 },
  ];
}

const CSV_COLUMNS: Array<keyof RequestLog> = [
  "createdAt", "query", "cacheStatus", "similarityScore", "matchedQuery", "selectedModel", "modelTier",
  "routedTier", "routingMode", "complexityScore", "fallbackReason", "backend", "embeddingLatencyMs",
  "lookupLatencyMs", "inferenceLatencyMs", "totalLatencyMs", "inputTokens", "outputTokens",
  "actualApiCost", "estimatedCost", "estimatedCostAvoided", "estimatedCostWithoutCache",
];

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  // Prefix cells that spreadsheet apps would treat as formulas.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(logs: RequestLog[]): string {
  const rows = logs.map((log) =>
    CSV_COLUMNS.map((col) => (col === "createdAt" ? new Date(log.createdAt).toISOString() : csvCell(log[col]))).join(",")
  );
  return [CSV_COLUMNS.join(","), ...rows].join("\n");
}

import { describe, expect, it } from "vitest";
import { approximateTokens, estimateHostedCost } from "@/lib/cost/cost";
import { backendDistribution, bucketize, latencyPercentiles, percentile, summarize, toCsv } from "@/lib/analytics/analytics";
import { log } from "./fixtures";

describe("cost estimation", () => {
  it("prices input and output tokens per million", () => {
    // 1M input @ $3 + 0.5M output @ $15 = 3 + 7.5
    expect(estimateHostedCost(1_000_000, 500_000, { inputPer1M: 3, outputPer1M: 15 })).toBeCloseTo(10.5, 10);
  });

  it("is zero for zero tokens", () => {
    expect(estimateHostedCost(0, 0, { inputPer1M: 3, outputPer1M: 15 })).toBe(0);
  });

  it("approximates tokens at ~4 chars each", () => {
    expect(approximateTokens("")).toBe(0);
    expect(approximateTokens("abcdefgh")).toBe(2);
  });
});

describe("analytics aggregation", () => {
  const logs = [
    log({ cacheStatus: "miss", modelTier: "small", estimatedCost: 0.002, estimatedCostWithoutCache: 0.002, totalLatencyMs: 1000 }),
    log({ cacheStatus: "miss", modelTier: "large", estimatedCost: 0.01, estimatedCostWithoutCache: 0.01, totalLatencyMs: 5000, backend: "webgpu" }),
    log({ cacheStatus: "hit-exact", estimatedCost: 0, estimatedCostAvoided: 0.002, estimatedCostWithoutCache: 0.002, totalLatencyMs: 2, backend: null, inferenceLatencyMs: 0 }),
    log({ cacheStatus: "hit-semantic", estimatedCost: 0, estimatedCostAvoided: 0.01, estimatedCostWithoutCache: 0.01, totalLatencyMs: 20, backend: null, inferenceLatencyMs: 0, similarityScore: 0.93 }),
  ];

  it("computes hit rate as hits / total × 100", () => {
    const s = summarize(logs);
    expect(s.totalRequests).toBe(4);
    expect(s.cacheHits).toBe(2);
    expect(s.hitRate).toBe(50);
    expect(s.exactHits).toBe(1);
    expect(s.semanticHits).toBe(1);
  });

  it("computes estimated savings = cost without cache - cost with cache", () => {
    const s = summarize(logs);
    expect(s.estimatedHostedCost).toBeCloseTo(0.012, 10);
    expect(s.estimatedCostWithoutCache).toBeCloseTo(0.024, 10);
    expect(s.estimatedCostAvoided).toBeCloseTo(0.012, 10);
    expect(s.estimatedSavingsPercent).toBeCloseTo(50, 10);
    expect(s.actualApiCost).toBe(0);
  });

  it("counts model usage only for generated requests", () => {
    const s = summarize(logs);
    expect(s.smallModelRequests).toBe(1);
    expect(s.largeModelRequests).toBe(1);
  });

  it("averages inference latency over generated requests only", () => {
    expect(summarize(logs).avgInferenceLatencyMs).toBe(1000);
  });

  it("returns zeros, not NaN, for no data", () => {
    const s = summarize([]);
    expect(s.hitRate).toBe(0);
    expect(s.avgTotalLatencyMs).toBe(0);
    expect(s.estimatedSavingsPercent).toBe(0);
  });

  it("computes nearest-rank percentiles", () => {
    const v = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentile(v, 50)).toBe(5);
    expect(percentile(v, 90)).toBe(9);
    expect(percentile(v, 99)).toBe(10);
    expect(percentile([], 50)).toBe(0);
  });

  it("splits latency percentiles by serving path", () => {
    const rows = latencyPercentiles(logs);
    expect(rows.find((r) => r.outcome === "cache")).toMatchObject({ count: 2, p50: 2 });
    expect(rows.find((r) => r.outcome === "large")).toMatchObject({ count: 1, p50: 5000 });
  });

  it("buckets every log exactly once", () => {
    const t0 = 1_700_000_000_000;
    const spread = [log({ createdAt: t0 }), log({ createdAt: t0 + 3_600_000 }), log({ createdAt: t0 + 7_200_000, cacheStatus: "hit-exact" })];
    const buckets = bucketize(spread, t0, t0 + 7_200_000);
    const total = buckets.reduce((s, b) => s + b.cache + b.small + b.large, 0);
    expect(total).toBe(3);
    expect(buckets.reduce((s, b) => s + b.cache, 0)).toBe(1);
  });

  it("reports the backend each request ran on", () => {
    const d = Object.fromEntries(backendDistribution(logs).map((b) => [b.backend, b.count]));
    expect(d).toEqual({ webgpu: 1, wasm: 1, cache: 2 });
  });

  it("exports CSV with escaping and formula-injection protection", () => {
    const csv = toCsv([log({ query: '=HYPERLINK("x"), "quoted"' })]);
    const [header, row] = csv.split("\n");
    expect(header).toContain("query");
    expect(row).toContain(`"'=HYPERLINK(""x""), ""quoted"""`);
  });
});

"use client";

import { useMemo, useState } from "react";
import { Download, BarChart3, Info } from "lucide-react";
import { useAppStore } from "@/store/app-store";
import { backendDistribution, bucketize, latencyPercentiles, summarize, toCsv } from "@/lib/analytics/analytics";
import { cn, formatCurrency, formatMs, formatPercent } from "@/lib/utils";
import { MAX_LOGS_LOADED } from "@/config/defaults";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { OutcomeVolumeChart } from "@/components/charts/outcome-volume-chart";
import { CostTrendChart } from "@/components/charts/cost-trend-chart";
import { LatencyChart } from "@/components/charts/latency-chart";
import { DistributionBars, SplitBar } from "@/components/charts/distribution-bars";
import { CHART, OUTCOME_COLORS, OUTCOME_LABELS } from "@/components/charts/chart-theme";

const RANGES = [
  { id: "1h", label: "1h", ms: 3_600_000 },
  { id: "24h", label: "24h", ms: 86_400_000 },
  { id: "7d", label: "7d", ms: 7 * 86_400_000 },
  { id: "30d", label: "30d", ms: 30 * 86_400_000 },
  { id: "all", label: "All", ms: Infinity },
] as const;

function Stat({ label, value, sub, est }: { label: string; value: string; sub?: string; est?: boolean }) {
  return (
    <div className="space-y-1 p-4">
      <p className="eyebrow flex items-center gap-1.5">
        {label}
        {est && <span className="rounded border border-white/10 px-1 text-[8px]">est.</span>}
      </p>
      <p className="font-mono text-xl tabular-nums">{value}</p>
      {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

export default function AnalyticsPage() {
  const allLogs = useAppStore((s) => s.logs);
  const [range, setRange] = useState<(typeof RANGES)[number]["id"]>("24h");
  const [metric, setMetric] = useState<"p50" | "p90" | "p99">("p50");

  const data = useMemo(() => {
    const now = Date.now();
    const r = RANGES.find((x) => x.id === range)!;
    const logs = Number.isFinite(r.ms) ? allLogs.filter((l) => l.createdAt >= now - r.ms) : allLogs;
    const earliest = logs.length ? Math.min(...logs.map((l) => l.createdAt)) : now - 3_600_000;
    const from = Number.isFinite(r.ms) ? Math.max(now - r.ms, earliest - 60_000) : earliest;
    return {
      logs,
      summary: summarize(logs),
      buckets: bucketize(logs, from, now),
      latency: latencyPercentiles(logs),
      backends: backendDistribution(logs),
    };
  }, [allLogs, range]);

  const exportCsv = () => {
    const blob = new Blob([toCsv(data.logs)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cachewise-requests-${range}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const s = data.summary;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="analytics"
        title="Performance & cost observability"
        description={`Computed from your stored request logs (most recent ${MAX_LOGS_LOADED}). Costs are estimates of what an equivalent hosted API would charge; actual spend is $0.`}
        actions={
          <>
            <div className="flex rounded-lg border border-white/[0.08] bg-white/[0.02] p-0.5">
              {RANGES.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setRange(r.id)}
                  className={cn(
                    "rounded-md px-3 py-1 font-mono text-xs transition-colors",
                    range === r.id ? "bg-white/[0.08] text-foreground" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <Button size="sm" variant="secondary" onClick={exportCsv} disabled={!data.logs.length}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          </>
        }
      />

      <div className="surface grid grid-cols-2 divide-white/[0.05] md:grid-cols-3 xl:grid-cols-6 xl:divide-x">
        <Stat label="Requests" value={String(s.totalRequests)} sub={`${s.cacheHits} hits · ${s.cacheMisses + s.bypassed} generated`} />
        <Stat label="Hit rate" value={formatPercent(s.hitRate)} sub={`${s.exactHits} exact · ${s.semanticHits} semantic`} />
        <Stat label="Actual API cost" value="$0.00" sub="local browser inference" />
        <Stat label="Hosted cost w/o cache" value={formatCurrency(s.estimatedCostWithoutCache)} est />
        <Stat label="Cost avoided" value={formatCurrency(s.estimatedCostAvoided)} sub={`${formatPercent(s.estimatedSavingsPercent)} saved`} est />
        <Stat label="Avg inference" value={s.totalRequests ? formatMs(s.avgInferenceLatencyMs) : "—"} sub={`lookup ${formatMs(s.avgLookupLatencyMs)} · embed ${formatMs(s.avgEmbeddingLatencyMs)}`} />
      </div>

      {data.logs.length === 0 ? (
        <Card>
          <CardContent className="p-6">
            <EmptyState icon={BarChart3} title="No requests in this range" description="Pick a wider time range or run some queries in the Playground. Analytics are never pre-populated." />
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Request distribution</CardTitle>
                <CardDescription>Requests per interval by serving path</CardDescription>
              </CardHeader>
              <CardContent>
                <OutcomeVolumeChart data={data.buckets} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Estimated cost savings</CardTitle>
                <CardDescription>Cumulative equivalent hosted cost, with vs without the semantic cache</CardDescription>
              </CardHeader>
              <CardContent>
                <CostTrendChart data={data.buckets} />
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Cache performance</CardTitle>
                <CardDescription>{formatPercent(s.hitRate)} of requests skipped inference</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <SplitBar
                  items={[
                    { key: "exact", label: "Exact hits", value: s.exactHits, color: OUTCOME_COLORS.cache },
                    { key: "semantic", label: "Semantic hits", value: s.semanticHits, color: "#0b7f68" },
                    { key: "miss", label: "Misses", value: s.cacheMisses, color: CHART.neutral },
                    { key: "bypass", label: "Bypassed", value: s.bypassed, color: "#3a4253" },
                  ]}
                />
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Bypass happens when you regenerate an answer or the embedding model is unavailable.
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Model usage</CardTitle>
                <CardDescription>{s.fallbacks ? `${s.fallbacks} large→small fallback${s.fallbacks > 1 ? "s" : ""}` : "Generated answers by tier"}</CardDescription>
              </CardHeader>
              <CardContent>
                <DistributionBars
                  items={[
                    { key: "small", label: OUTCOME_LABELS.small, value: s.smallModelRequests, color: OUTCOME_COLORS.small },
                    { key: "large", label: OUTCOME_LABELS.large, value: s.largeModelRequests, color: OUTCOME_COLORS.large },
                    { key: "cache", label: "Served by cache", value: s.cacheHits, color: OUTCOME_COLORS.cache },
                  ]}
                />
                <p className="mt-4 font-mono text-[10px] text-muted-foreground">{s.totalTokens.toLocaleString()} tokens processed by local models</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Inference backend</CardTitle>
                <CardDescription>Where each request actually ran</CardDescription>
              </CardHeader>
              <CardContent>
                <DistributionBars
                  items={data.backends.map((b) => ({
                    key: b.backend,
                    label: b.backend === "webgpu" ? "WebGPU" : b.backend === "wasm" ? "WASM (CPU)" : "No inference (cache)",
                    value: b.count,
                    color: "#94a3b8",
                  }))}
                />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
              <div>
                <CardTitle>Latency percentiles</CardTitle>
                <CardDescription>End-to-end latency per serving path (nearest-rank percentiles, log scale)</CardDescription>
              </div>
              <div className="flex rounded-lg border border-white/[0.08] bg-white/[0.02] p-0.5">
                {(["p50", "p90", "p99"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMetric(m)}
                    className={cn("rounded-md px-2.5 py-1 font-mono text-xs", metric === m ? "bg-white/[0.08] text-foreground" : "text-muted-foreground")}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
              <LatencyChart data={data.latency} metric={metric} />
              <table className="w-full self-start font-mono text-xs">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="py-2 font-normal">Path</th>
                    <th className="py-2 text-right font-normal">n</th>
                    <th className="py-2 text-right font-normal">p50</th>
                    <th className="py-2 text-right font-normal">p90</th>
                    <th className="py-2 text-right font-normal">p99</th>
                  </tr>
                </thead>
                <tbody>
                  {data.latency.map((row) => (
                    <tr key={row.outcome} className="border-t border-white/[0.05]">
                      <td className="flex items-center gap-2 py-2">
                        <span className="h-2 w-2 rounded-sm" style={{ background: OUTCOME_COLORS[row.outcome] }} />
                        {OUTCOME_LABELS[row.outcome]}
                      </td>
                      <td className="py-2 text-right text-muted-foreground">{row.count}</td>
                      <td className="py-2 text-right">{row.count ? formatMs(row.p50) : "—"}</td>
                      <td className="py-2 text-right">{row.count ? formatMs(row.p90) : "—"}</td>
                      <td className="py-2 text-right">{row.count ? formatMs(row.p99) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <p className="flex items-start gap-2 text-[11px] text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Estimated costs use the illustrative per-token prices in Settings applied to real tokenizer counts. They show what caching would save on a hosted API; they are not charges.
          </p>
        </>
      )}
    </div>
  );
}

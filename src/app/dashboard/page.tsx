"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Activity, Gauge, PiggyBank, Timer, Sparkles, ArrowUpRight, Radio } from "lucide-react";
import { useAppStore } from "@/store/app-store";
import { useBackend, useEmbedderInfo, useGeneratorInfo } from "@/hooks/use-models";
import { bucketize, latencyPercentiles, summarize } from "@/lib/analytics/analytics";
import { formatCurrency, formatMs, formatPercent } from "@/lib/utils";
import { MetricCard } from "@/components/common/metric-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/common/status-dot";
import { EmptyState } from "@/components/empty-state";
import { ActivityFeed } from "@/components/common/activity-feed";
import { OutcomeVolumeChart } from "@/components/charts/outcome-volume-chart";
import { CostTrendChart } from "@/components/charts/cost-trend-chart";
import { LatencyChart } from "@/components/charts/latency-chart";
import { DistributionBars, SplitBar } from "@/components/charts/distribution-bars";
import { CHART, OUTCOME_COLORS } from "@/components/charts/chart-theme";

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Burning the midnight oil";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function SystemStrip() {
  const session = useAppStore((s) => s.session);
  const hardware = useAppStore((s) => s.hardware);
  const embedder = useEmbedderInfo();
  const small = useGeneratorInfo("small");
  const large = useGeneratorInfo("large");
  const backend = useBackend();

  const items = [
    {
      label: "Storage",
      value: session.status !== "ready" ? "connecting…" : session.mode === "firestore" ? "Firestore · anonymous auth" : "Local IndexedDB",
      tone: session.status === "ready" ? ("ok" as const) : session.status === "error" ? ("error" as const) : ("busy" as const),
    },
    {
      label: "Inference backend",
      value: !hardware ? "detecting…" : backend === "webgpu" ? `WebGPU${hardware.shaderF16 ? " · f16" : ""}` : "WASM (CPU)",
      tone: backend === "webgpu" ? ("ok" as const) : ("warn" as const),
    },
    {
      label: "Embedding model",
      value: embedder.runtime.status === "ready" ? "MiniLM-L6 ready" : embedder.runtime.status === "idle" ? "not loaded" : embedder.runtime.status,
      tone: embedder.runtime.status === "ready" ? ("ok" as const) : embedder.runtime.status === "error" ? ("error" as const) : ("idle" as const),
    },
    {
      label: "Generation models",
      value: [small, large].filter((m) => m.runtime.status === "ready").map((m) => m.spec.params).join(" + ") || "none loaded",
      tone: small.runtime.status === "ready" || large.runtime.status === "ready" ? ("ok" as const) : ("idle" as const),
    },
  ];

  return (
    <div className="surface grid grid-cols-2 divide-white/[0.06] overflow-hidden lg:grid-cols-4 lg:divide-x">
      {items.map((i) => (
        <div key={i.label} className="space-y-1.5 p-4">
          <p className="eyebrow">{i.label}</p>
          <p className="flex items-center gap-2 text-sm">
            <StatusDot tone={i.tone} pulse={i.tone === "busy"} />
            <span className="truncate">{i.value}</span>
          </p>
        </div>
      ))}
    </div>
  );
}

export default function OverviewPage() {
  const logs = useAppStore((s) => s.logs);
  const ready = useAppStore((s) => s.session.status === "ready");

  const { summary, buckets, latency } = useMemo(() => {
    const now = Date.now();
    const from = logs.length ? Math.min(...logs.map((l) => l.createdAt)) : now - 3_600_000;
    const buckets = bucketize(logs, Math.max(from, now - 7 * 86_400_000), now);
    return { summary: summarize(logs), buckets, latency: latencyPercentiles(logs) };
  }, [logs]);

  const spark = buckets.slice(-12);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <p className="eyebrow flex items-center gap-2">
            <Radio className="h-3 w-3 text-primary" /> live overview
          </p>
          <h1 className="text-2xl font-semibold tracking-tight md:text-[28px]">
            {greeting()}. <span className="text-signal">Every repeat question is compute you don't spend.</span>
          </h1>
          <p className="text-sm text-muted-foreground">
            Real numbers from your own requests: embeddings, cache lookups and in-browser inference.
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/playground">
            <Sparkles className="h-4 w-4" /> Open Playground
          </Link>
        </Button>
      </div>

      <SystemStrip />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          index={0}
          icon={Activity}
          label="Total requests"
          value={summary.totalRequests.toLocaleString()}
          sub={`${summary.cacheMisses} generated · ${summary.cacheHits} from cache`}
          spark={spark.map((b) => b.cache + b.small + b.large)}
        />
        <MetricCard
          index={1}
          icon={Gauge}
          label="Cache hit rate"
          value={formatPercent(summary.hitRate)}
          sub={`${summary.exactHits} exact · ${summary.semanticHits} semantic`}
          accent={OUTCOME_COLORS.cache}
          spark={spark.map((b) => b.cache)}
        />
        <MetricCard
          index={2}
          icon={PiggyBank}
          label="Cost avoided"
          estimate
          value={formatCurrency(summary.estimatedCostAvoided)}
          sub={<>Actual API spend: <span className="font-mono text-foreground">$0.00</span> (local inference)</>}
          accent="hsl(var(--ember))"
        />
        <MetricCard
          index={3}
          icon={Timer}
          label="Avg latency"
          value={summary.totalRequests ? formatMs(summary.avgTotalLatencyMs) : "—"}
          sub={summary.totalRequests ? `inference ${formatMs(summary.avgInferenceLatencyMs)} · lookup ${formatMs(summary.avgLookupLatencyMs)}` : "no requests yet"}
          accent="hsl(var(--sky))"
        />
      </div>

      {ready && logs.length === 0 ? (
        <Card>
          <CardContent className="p-6">
            <EmptyState
              icon={Sparkles}
              title="No activity yet — and no fake data"
              description="Every chart here is computed from requests you make. Run the guided demo in the Playground: ask a question, ask it again, then paraphrase it and watch the cache take over."
              action={
                <Button asChild size="sm">
                  <Link href="/dashboard/playground?demo=1">
                    Start guided demo <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle>Request volume</CardTitle>
                <CardDescription>Each request is served by exactly one path: cache, small model, or large model.</CardDescription>
              </CardHeader>
              <CardContent>
                <OutcomeVolumeChart data={buckets} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Live activity</CardTitle>
                <CardDescription>Most recent pipeline executions</CardDescription>
              </CardHeader>
              <CardContent className="max-h-[300px] overflow-y-auto scrollbar-thin">
                <ActivityFeed logs={logs} limit={10} />
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Cache hits vs misses</CardTitle>
                <CardDescription>Hit rate {formatPercent(summary.hitRate)}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <SplitBar
                  items={[
                    { key: "hit", label: "Hits", value: summary.cacheHits, color: OUTCOME_COLORS.cache },
                    { key: "miss", label: "Misses", value: summary.cacheMisses, color: CHART.neutral },
                    { key: "bypass", label: "Bypassed", value: summary.bypassed, color: "#4b5567" },
                  ]}
                />
                <div className="h-px bg-white/[0.06]" />
                <p className="eyebrow">Generated by</p>
                <DistributionBars
                  items={[
                    { key: "small", label: "Small model", value: summary.smallModelRequests, color: OUTCOME_COLORS.small },
                    { key: "large", label: "Large model", value: summary.largeModelRequests, color: OUTCOME_COLORS.large },
                  ]}
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Estimated cost trend</CardTitle>
                <CardDescription>Equivalent hosted-API pricing (illustrative). Your actual spend is $0.</CardDescription>
              </CardHeader>
              <CardContent>
                <CostTrendChart data={buckets} height={230} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Latency comparison</CardTitle>
                <CardDescription>Median end-to-end latency per path (log scale)</CardDescription>
              </CardHeader>
              <CardContent>
                <LatencyChart data={latency} height={230} />
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

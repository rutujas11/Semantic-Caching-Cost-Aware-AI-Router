"use client";

import { useMemo, useState } from "react";
import { GitBranch, FlaskConical } from "lucide-react";
import { useAppStore } from "@/store/app-store";
import { routeQuery } from "@/lib/routing/router";
import { isHit } from "@/lib/analytics/analytics";
import { cn, formatMs, formatRelative } from "@/lib/utils";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { EmptyState } from "@/components/empty-state";
import { RouteDiagram } from "@/components/router/route-diagram";
import { ScoreGauge, SignalList } from "@/components/router/complexity-breakdown";
import { ModelCard } from "@/components/router/model-card";
import { CacheStatusBadge } from "@/components/common/activity-feed";
import { MAX_QUERY_LENGTH } from "@/config/defaults";

export default function RouterPage() {
  const logs = useAppStore((s) => s.logs);
  const threshold = useAppStore((s) => s.settings.complexityThreshold);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState("Design a scalable RAG architecture with semantic caching, query routing, fallback handling, and latency monitoring.");

  const selected = logs.find((l) => l.id === selectedId) ?? logs[0] ?? null;
  const selectedDecision = useMemo(() => (selected ? routeQuery(selected.query, threshold) : null), [selected, threshold]);
  const draftDecision = useMemo(() => routeQuery(draft || " ", threshold), [draft, threshold]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="model router"
        title="Routing, visualized"
        description="Each query passes through the semantic cache first. Only misses reach the complexity analyzer, which sends simple prompts to a small model and complex ones to a large model."
      />

      <Card className="overflow-hidden">
        <div className="bg-dots relative border-b border-white/[0.05] px-2 py-4 md:px-6">
          <RouteDiagram log={selected} />
        </div>
        <div className="grid grid-cols-1 gap-0 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="border-white/[0.05] p-5 lg:border-r">
            <p className="eyebrow mb-3">Recent routes (select to replay)</p>
            {logs.length === 0 ? (
              <EmptyState icon={GitBranch} title="No routed requests yet" description="Ask something in the Playground and its path will light up here." />
            ) : (
              <ul className="scrollbar-thin max-h-[260px] space-y-1 overflow-y-auto pr-1">
                {logs.slice(0, 25).map((l) => (
                  <li key={l.id}>
                    <button
                      onClick={() => setSelectedId(l.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors",
                        selected?.id === l.id ? "border-primary/25 bg-primary/[0.06]" : "border-transparent hover:bg-white/[0.03]"
                      )}
                    >
                      <CacheStatusBadge status={l.cacheStatus} />
                      <span className="min-w-0 flex-1 truncate text-[13px]">{l.query}</span>
                      <span className="hidden shrink-0 font-mono text-[10px] text-muted-foreground sm:inline">
                        {isHit(l) ? "cache" : `${l.modelTier} · ${l.complexityScore}`} · {formatMs(l.totalLatencyMs)}
                      </span>
                      <span className="hidden shrink-0 font-mono text-[10px] text-muted-foreground md:inline">{formatRelative(l.createdAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="space-y-4 p-5">
            {selected && selectedDecision ? (
              <>
                <ScoreGauge score={selected.complexityScore} threshold={threshold} />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {isHit(selected) ? "Served from cache, so the router was skipped. " : ""}
                  {selected.routingReason}
                </p>
                {selected.fallbackReason && <p className="text-xs text-warning">{selected.fallbackReason}</p>}
                <SignalList signals={selectedDecision.signals} />
              </>
            ) : (
              <p className="text-xs text-muted-foreground">Select a request to see its complexity breakdown.</p>
            )}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-primary" /> Complexity lab
            </CardTitle>
            <CardDescription>Type any prompt to see how the analyzer scores it. Nothing is generated.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea value={draft} onChange={(e) => setDraft(e.target.value.slice(0, MAX_QUERY_LENGTH))} rows={4} />
            <ScoreGauge score={draftDecision.score} threshold={threshold} />
            <SignalList signals={draftDecision.signals} />
            <div className="space-y-2.5 border-t border-white/[0.05] pt-4">
              <div className="flex items-center justify-between">
                <p className="eyebrow">Complexity threshold</p>
                <span className="font-mono text-xs text-primary">{threshold}</span>
              </div>
              <Slider min={0} max={100} step={1} value={[threshold]} onValueChange={(v) => updateSettings({ complexityThreshold: v[0] ?? threshold })} aria-label="Complexity threshold" />
              <p className="text-[11px] text-muted-foreground">Scores ≤ threshold → small model. Scores above → large model.</p>
            </div>
          </CardContent>
        </Card>
        <ModelCard tier="small" />
        <ModelCard tier="large" />
      </div>
    </div>
  );
}

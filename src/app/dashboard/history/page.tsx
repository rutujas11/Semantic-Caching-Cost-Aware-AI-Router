"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { History, Loader2, RefreshCw, ChevronDown } from "lucide-react";
import { useAppStore } from "@/store/app-store";
import { HISTORY_PAGE_SIZE } from "@/config/defaults";
import type { RequestLog } from "@/types";
import { cn, formatCurrency, formatMs, formatPercent, formatTime } from "@/lib/utils";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { CacheStatusBadge } from "@/components/common/activity-feed";

function Detail({ log }: { log: RequestLog }) {
  const rows: Array<[string, string]> = [
    ["Routing", `${log.routingMode} · ${log.routingReason}`],
    ["Fallback", log.fallbackReason ?? "none"],
    ["Matched query", log.matchedQuery ?? "—"],
    ["Embedding / lookup", `${formatMs(log.embeddingLatencyMs)} / ${formatMs(log.lookupLatencyMs)}`],
    ["Inference", formatMs(log.inferenceLatencyMs)],
    ["Tokens", `${log.inputTokens} in · ${log.outputTokens} out`],
    ["Est. cost / avoided", `${formatCurrency(log.estimatedCost)} / ${formatCurrency(log.estimatedCostAvoided)}`],
    ["Actual API cost", "$0.00"],
  ];
  return (
    <dl className="grid grid-cols-1 gap-x-8 gap-y-1.5 px-4 pb-4 pt-1 font-mono text-[11px] md:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="flex gap-3">
          <dt className="w-36 shrink-0 text-muted-foreground">{k}</dt>
          <dd className="text-foreground/85">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function HistoryPage() {
  const repository = useAppStore((s) => s.repository);
  const ready = useAppStore((s) => s.session.status === "ready");
  const version = useAppStore((s) => s.logsVersion);
  const [logs, setLogs] = useState<RequestLog[]>([]);
  const [cursor, setCursor] = useState<unknown | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [exhausted, setExhausted] = useState(false);

  const load = useCallback(
    async (reset: boolean) => {
      const repo = repository();
      if (!repo) return;
      setLoading(true);
      setError(null);
      try {
        const page = await repo.listRequestLogs(HISTORY_PAGE_SIZE, reset ? null : cursor);
        setLogs((prev) => (reset ? page.logs : [...prev, ...page.logs]));
        setCursor(page.cursor);
        setExhausted(page.cursor === null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load history");
      } finally {
        setLoading(false);
      }
    },
    [repository, cursor]
  );

  useEffect(() => {
    if (ready) void load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, version]);

  return (
    <div>
      <PageHeader
        eyebrow="request history"
        title="Every request, end to end"
        description={`Paginated ${HISTORY_PAGE_SIZE} at a time directly from storage. Click a row for its full execution details.`}
        actions={
          <Button size="sm" variant="secondary" onClick={() => void load(true)} disabled={loading}>
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} /> Refresh
          </Button>
        }
      />
      <Card>
        <CardContent className="p-0">
          {error && <p className="border-b border-white/[0.05] p-4 text-sm text-destructive">{error}</p>}
          {!loading && logs.length === 0 && !error ? (
            <div className="p-6">
              <EmptyState icon={History} title="No requests recorded" description="Requests appear here as soon as you ask something in the Playground." />
            </div>
          ) : (
            <div className="scrollbar-thin overflow-x-auto">
              <table className="w-full min-w-[880px] text-left text-[13px]">
                <thead className="border-b border-white/[0.06] font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-normal">Time</th>
                    <th className="px-4 py-3 font-normal">Query</th>
                    <th className="px-4 py-3 font-normal">Cache</th>
                    <th className="px-4 py-3 text-right font-normal">Similarity</th>
                    <th className="px-4 py-3 font-normal">Model</th>
                    <th className="px-4 py-3 text-right font-normal">Complexity</th>
                    <th className="px-4 py-3 text-right font-normal">Latency</th>
                    <th className="px-4 py-3 text-right font-normal">Est. cost</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <Fragment key={log.id}>
                      <tr
                        onClick={() => setExpanded((e) => (e === log.id ? null : log.id))}
                        className="cursor-pointer border-b border-white/[0.04] transition-colors hover:bg-white/[0.02]"
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-muted-foreground">{formatTime(log.createdAt)}</td>
                        <td className="max-w-[320px] truncate px-4 py-3">{log.query}</td>
                        <td className="px-4 py-3">
                          <CacheStatusBadge status={log.cacheStatus} />
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs">{log.similarityScore === null ? "—" : formatPercent(log.similarityScore * 100)}</td>
                        <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground">
                          {log.selectedModel?.split("/").at(-1) ?? "—"}
                          {log.backend && <span className="ml-1 text-foreground/60">· {log.backend}</span>}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs">{log.complexityScore}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs">{formatMs(log.totalLatencyMs)}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(log.estimatedCost)}</td>
                        <td className="px-2">
                          <ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform", expanded === log.id && "rotate-180")} />
                        </td>
                      </tr>
                      {expanded === log.id && (
                        <tr key={`${log.id}-d`} className="border-b border-white/[0.04] bg-black/20">
                          <td colSpan={9}>
                            <Detail log={log} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex items-center justify-between p-4 text-xs text-muted-foreground">
            <span className="font-mono">{logs.length} loaded</span>
            {!exhausted && logs.length > 0 && (
              <Button size="sm" variant="secondary" onClick={() => void load(false)} disabled={loading}>
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Load more
              </Button>
            )}
            {loading && logs.length === 0 && <Loader2 className="h-4 w-4 animate-spin" />}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

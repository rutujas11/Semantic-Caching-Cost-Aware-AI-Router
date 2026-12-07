"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Zap, Cpu, Ban } from "lucide-react";
import type { RequestLog } from "@/types";
import { isHit } from "@/lib/analytics/analytics";
import { formatMs, formatRelative, formatPercent, cn } from "@/lib/utils";
import { OUTCOME_COLORS } from "@/components/charts/chart-theme";

export function CacheStatusBadge({ status }: { status: RequestLog["cacheStatus"] }) {
  const map = {
    "hit-exact": { label: "HIT · exact", cls: "border-primary/30 bg-primary/10 text-primary" },
    "hit-semantic": { label: "HIT · semantic", cls: "border-primary/30 bg-primary/10 text-primary" },
    miss: { label: "MISS", cls: "border-ember/30 bg-ember/10 text-ember" },
    bypass: { label: "BYPASS", cls: "border-white/10 bg-white/[0.04] text-muted-foreground" },
  } as const;
  const m = map[status];
  return <span className={cn("rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium", m.cls)}>{m.label}</span>;
}

export function ActivityFeed({ logs, limit = 8 }: { logs: RequestLog[]; limit?: number }) {
  return (
    <ul className="relative space-y-1">
      <AnimatePresence initial={false}>
        {logs.slice(0, limit).map((log) => {
          const hit = isHit(log);
          const color = hit ? OUTCOME_COLORS.cache : log.modelTier === "large" ? OUTCOME_COLORS.large : OUTCOME_COLORS.small;
          const Icon = hit ? Zap : log.cacheStatus === "bypass" && !log.modelTier ? Ban : Cpu;
          return (
            <motion.li
              key={log.id}
              layout
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-start gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-white/[0.02]"
            >
              <span
                className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.06]"
                style={{ color, background: `${color}14` }}
              >
                <Icon className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] text-foreground/90">{log.query}</p>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10px] text-muted-foreground">
                  <CacheStatusBadge status={log.cacheStatus} />
                  {log.similarityScore !== null && <span>sim {formatPercent(log.similarityScore * 100)}</span>}
                  <span>{hit ? "cache" : log.selectedModel?.split("/").at(-1)}</span>
                  <span>{formatMs(log.totalLatencyMs)}</span>
                </div>
              </div>
              <span className="shrink-0 font-mono text-[10px] text-muted-foreground">{formatRelative(log.createdAt)}</span>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}

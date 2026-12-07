"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Check, Loader2, Play, RotateCcw, Sparkles } from "lucide-react";
import { useAppStore } from "@/store/app-store";
import { isHit } from "@/lib/analytics/analytics";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import type { RequestLog } from "@/types";

export const DEMOS = [
  {
    id: "exact",
    title: "Exact cache hit",
    blurb: "Ask once (miss → model), then ask the identical question again.",
    queries: ["What is semantic caching?", "What is semantic caching?"],
  },
  {
    id: "semantic",
    title: "Semantic cache hit",
    blurb: "A close paraphrase should clear the threshold; a looser one may not. Real embedding scores decide.",
    queries: ["What is semantic caching?", "Can you explain what semantic caching is?", "Explain caching based on the meaning of a query."],
  },
  {
    id: "small",
    title: "Small model routing",
    blurb: "A short definitional question scores low on complexity.",
    queries: ["What is Docker?"],
  },
  {
    id: "large",
    title: "Large model routing",
    blurb: "Multiple interconnected technical requirements push the score past the threshold.",
    queries: ["Explain how to design a scalable RAG system with semantic caching and intelligent routing."],
  },
  {
    id: "cost",
    title: "Cost optimization",
    blurb: "Repeat and rephrase earlier questions and watch avoided cost accumulate.",
    queries: ["What is Docker?", "what is docker", "Can you explain what Docker is?", "What is semantic caching?"],
  },
] as const;

type Outcome = { query: string; log: RequestLog | null };

export function DemoPanel({ highlight }: { highlight?: boolean }) {
  const ask = useAppStore((s) => s.ask);
  const busy = useAppStore((s) => s.busy);
  const resetDemo = useAppStore((s) => s.resetDemo);
  const [running, setRunning] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, Outcome[]>>({});

  const run = async (demo: (typeof DEMOS)[number]) => {
    setRunning(demo.id);
    const outcomes: Outcome[] = [];
    for (const q of demo.queries) {
      const res = await ask(q);
      outcomes.push({ query: q, log: res?.log ?? null });
      setResults((r) => ({ ...r, [demo.id]: [...outcomes] }));
      if (!res) break;
    }
    setRunning(null);
  };

  return (
    <div className={cn("surface space-y-1 p-3", highlight && "glow-signal")}>
      <div className="flex items-center justify-between px-1 pb-2">
        <p className="eyebrow flex items-center gap-1.5">
          <Sparkles className="h-3 w-3 text-primary" /> Guided demo
        </p>
        <ConfirmDialog
          title="Reset demo data?"
          description="Deletes all cache entries and request logs for your user so you can replay the demo from a cold cache. Downloaded models are kept."
          confirmLabel="Reset"
          onConfirm={async () => {
            await resetDemo();
            setResults({});
          }}
          trigger={
            <Button size="sm" variant="ghost" className="h-7 text-[11px]" disabled={busy}>
              <RotateCcw className="h-3 w-3" /> Reset demo data
            </Button>
          }
        />
      </div>
      {DEMOS.map((demo, i) => {
        const outcomes = results[demo.id];
        const done = outcomes && outcomes.length === demo.queries.length && outcomes.every((o) => o.log);
        return (
          <motion.div key={demo.id} layout className="rounded-xl border border-white/[0.05] bg-white/[0.015] p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex gap-2.5">
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border font-mono text-[10px]",
                    done ? "border-primary/40 bg-primary/15 text-primary" : "border-white/10 text-muted-foreground"
                  )}
                >
                  {done ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                <div>
                  <p className="text-[13px] font-medium">{demo.title}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{demo.blurb}</p>
                </div>
              </div>
              <Button size="icon-sm" variant="secondary" disabled={busy} onClick={() => void run(demo)} aria-label={`Run ${demo.title}`}>
                {running === demo.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              </Button>
            </div>
            {outcomes && (
              <ul className="mt-2.5 space-y-1 border-t border-white/[0.05] pt-2 font-mono text-[10px]">
                {outcomes.map((o, j) => (
                  <li key={j} className="flex items-center justify-between gap-2">
                    <span className="truncate text-muted-foreground">{o.query}</span>
                    {o.log ? (
                      <span className={cn("shrink-0", isHit(o.log) ? "text-primary" : "text-ember")}>
                        {isHit(o.log)
                          ? "HIT"
                          : o.log.routedTier && o.log.routedTier !== o.log.modelTier
                            ? `${o.log.routedTier.toUpperCase()}→${o.log.modelTier?.toUpperCase()} (fallback)`
                            : `MISS→${o.log.modelTier?.toUpperCase()}`}
                        {o.log.similarityScore !== null && ` ${formatPercent(o.log.similarityScore * 100, 0)}`}
                        {isHit(o.log) && ` · saved ${formatCurrency(o.log.estimatedCostAvoided)}`}
                      </span>
                    ) : (
                      <span className="shrink-0 text-warning">action needed ↑</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}

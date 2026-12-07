"use client";

import { motion } from "framer-motion";
import type { ComplexitySignal } from "@/types";
import { cn } from "@/lib/utils";

export function ScoreGauge({ score, threshold }: { score: number; threshold: number }) {
  const large = score > threshold;
  return (
    <div className="space-y-2">
      <div className="flex items-end justify-between">
        <div>
          <p className="eyebrow">complexity score</p>
          <p className="font-mono text-4xl tabular-nums">
            {score}
            <span className="text-base text-muted-foreground">/100</span>
          </p>
        </div>
        <span
          className={cn(
            "rounded-md border px-2 py-1 font-mono text-[11px]",
            large ? "border-ember/30 bg-ember/10 text-ember" : "border-sky/30 bg-sky/10 text-sky"
          )}
        >
          → {large ? "LARGE" : "SMALL"} model
        </span>
      </div>
      <div className="relative h-2.5 rounded-full bg-white/[0.05]">
        <motion.div
          className="h-full rounded-full"
          style={{ background: large ? "#d9821a" : "#6e8bff" }}
          initial={false}
          animate={{ width: `${score}%` }}
          transition={{ type: "spring", stiffness: 140, damping: 20 }}
        />
        <div className="absolute -top-1 h-[18px] w-[2px] rounded bg-foreground/80" style={{ left: `${threshold}%` }} />
      </div>
      <div className="flex justify-between font-mono text-[10px] text-muted-foreground">
        <span>simple</span>
        <span>threshold {threshold}</span>
        <span>complex</span>
      </div>
    </div>
  );
}

const MAX_POINTS: Record<string, number> = { length: 20, questions: 20, technical: 28, multistep: 24, reasoning: 20, output: 16 };

export function SignalList({ signals }: { signals: ComplexitySignal[] }) {
  return (
    <div className="space-y-2.5">
      {signals.map((s) => (
        <div key={s.id} className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="text-foreground/90">{s.label}</span>
            <span className={cn("font-mono", s.points > 0 ? "text-primary" : "text-muted-foreground")}>+{s.points}</span>
          </div>
          <div className="h-1 rounded-full bg-white/[0.05]">
            <motion.div
              className="h-full rounded-full bg-primary/70"
              initial={false}
              animate={{ width: `${(s.points / (MAX_POINTS[s.id] ?? 20)) * 100}%` }}
            />
          </div>
          <p className="truncate font-mono text-[10px] text-muted-foreground">{s.detail}</p>
        </div>
      ))}
    </div>
  );
}

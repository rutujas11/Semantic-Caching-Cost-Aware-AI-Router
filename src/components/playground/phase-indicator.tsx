"use client";

import { motion } from "framer-motion";
import type { PipelinePhase } from "@/lib/pipeline/run-query";
import { cn } from "@/lib/utils";

const STEPS: Array<{ id: PipelinePhase; label: string }> = [
  { id: "embedding", label: "Embed" },
  { id: "lookup", label: "Cache lookup" },
  { id: "routing", label: "Route" },
  { id: "loading-model", label: "Load model" },
  { id: "generating", label: "Generate" },
];

export function PhaseIndicator({ phase }: { phase: PipelinePhase }) {
  const activeIdx = STEPS.findIndex((s) => s.id === phase);
  return (
    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
      {STEPS.map((s, i) => {
        const active = i === activeIdx;
        const done = activeIdx > i;
        return (
          <div key={s.id} className="flex items-center gap-1.5">
            <span
              className={cn(
                "relative flex items-center gap-1.5 rounded-md border px-2 py-1 transition-colors",
                active && "border-primary/40 bg-primary/10 text-primary",
                done && "border-white/[0.06] text-foreground/70",
                !active && !done && "border-white/[0.04] text-muted-foreground/60"
              )}
            >
              {active && (
                <motion.span
                  className="h-1.5 w-1.5 rounded-full bg-primary"
                  animate={{ opacity: [1, 0.3, 1] }}
                  transition={{ duration: 1, repeat: Infinity }}
                />
              )}
              {s.label}
            </span>
            {i < STEPS.length - 1 && <span className={cn("h-px w-3", done ? "bg-primary/40" : "bg-white/10")} />}
          </div>
        );
      })}
    </div>
  );
}

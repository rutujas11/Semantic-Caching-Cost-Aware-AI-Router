"use client";

import type { LucideIcon } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2 || values.every((v) => v === 0)) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const w = 96;
  const h = 28;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - ((v - min) / (max - min || 1)) * (h - 4) - 2;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-7 w-24" aria-hidden>
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function MetricCard({
  label,
  value,
  sub,
  icon: Icon,
  accent = "hsl(var(--primary))",
  spark,
  index = 0,
  estimate,
}: {
  label: string;
  value: string;
  sub?: React.ReactNode;
  icon: LucideIcon;
  accent?: string;
  spark?: number[];
  index?: number;
  estimate?: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05, duration: 0.3 }}
      className="surface surface-hover group relative overflow-hidden p-5"
    >
      <div
        className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full opacity-[0.12] blur-2xl transition-opacity group-hover:opacity-20"
        style={{ background: accent }}
      />
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span
            className="flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.06]"
            style={{ color: accent, background: "rgba(255,255,255,0.02)" }}
          >
            <Icon className="h-3.5 w-3.5" />
          </span>
          {label}
          {estimate && <span className="rounded border border-white/10 px-1 font-mono text-[9px] uppercase tracking-wider">est.</span>}
        </div>
        {spark && <Sparkline values={spark} color={accent} />}
      </div>
      <p className={cn("mt-4 font-mono text-[28px] font-medium leading-none tracking-tight tabular-nums")}>{value}</p>
      {sub && <p className="mt-2 text-xs text-muted-foreground">{sub}</p>}
    </motion.div>
  );
}

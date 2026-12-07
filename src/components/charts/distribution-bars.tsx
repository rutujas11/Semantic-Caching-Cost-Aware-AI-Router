"use client";

import { motion } from "framer-motion";
import { formatPercent } from "@/lib/utils";

export interface DistributionItem {
  key: string;
  label: string;
  value: number;
  color: string;
  detail?: string;
}

/** Ranked horizontal bars rendered in HTML so every value and label is directly readable. */
export function DistributionBars({ items }: { items: DistributionItem[] }) {
  const total = items.reduce((s, i) => s + i.value, 0);
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="space-y-3.5">
      {items.map((item) => (
        <div key={item.key} className="group space-y-1.5" title={`${item.label}: ${item.value}`}>
          <div className="flex items-baseline justify-between text-xs">
            <span className="flex items-center gap-2 text-foreground/90">
              <span className="h-2 w-2 rounded-sm" style={{ background: item.color }} />
              {item.label}
              {item.detail && <span className="font-mono text-[10px] text-muted-foreground">{item.detail}</span>}
            </span>
            <span className="font-mono text-muted-foreground">
              <span className="text-foreground">{item.value}</span> · {formatPercent(total ? (item.value / total) * 100 : 0, 0)}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/[0.05]">
            <motion.div
              className="h-full rounded-full"
              style={{ background: item.color }}
              initial={false}
              animate={{ width: `${(item.value / max) * 100}%` }}
              transition={{ duration: 0.5, ease: "easeOut" }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/** One stacked bar for a part-to-whole split (e.g. hits vs misses) with a 2px surface gap between parts. */
export function SplitBar({ items }: { items: DistributionItem[] }) {
  const total = items.reduce((s, i) => s + i.value, 0);
  return (
    <div className="space-y-3">
      <div className="flex h-3 gap-[2px] overflow-hidden rounded-full bg-white/[0.05]">
        {total > 0 &&
          items
            .filter((i) => i.value > 0)
            .map((i) => (
              <motion.div
                key={i.key}
                className="h-full first:rounded-l-full last:rounded-r-full"
                style={{ background: i.color }}
                initial={false}
                animate={{ width: `${(i.value / total) * 100}%` }}
                transition={{ duration: 0.5 }}
                title={`${i.label}: ${i.value}`}
              />
            ))}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1.5">
        {items.map((i) => (
          <span key={i.key} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="h-2 w-2 rounded-sm" style={{ background: i.color }} />
            {i.label}
            <span className="font-mono text-foreground">{i.value}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

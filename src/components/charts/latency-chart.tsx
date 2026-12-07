"use client";

import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { LatencyPercentiles } from "@/lib/analytics/analytics";
import { formatMs } from "@/lib/utils";
import { axisProps, CHART, OUTCOME_COLORS, OUTCOME_LABELS, tooltipStyle } from "./chart-theme";

/** Bars use log scale: cache hits (ms) and generation (seconds) differ by orders of magnitude. */
export function LatencyChart({
  data,
  metric = "p50",
  height = 240,
}: {
  data: LatencyPercentiles[];
  metric?: "p50" | "p90" | "p99";
  height?: number;
}) {
  const rows = data.map((d) => ({
    name: OUTCOME_LABELS[d.outcome],
    outcome: d.outcome,
    value: d.count ? Math.max(0.1, d[metric]) : 0,
    count: d.count,
  }));
  const hasData = rows.some((r) => r.count > 0);

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} margin={{ top: 22, right: 8, left: 0, bottom: 0 }} barCategoryGap="30%">
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis dataKey="name" {...axisProps} axisLine={{ stroke: CHART.baseline }} />
        <YAxis
          {...axisProps}
          axisLine={false}
          scale={hasData ? "log" : "auto"}
          domain={hasData ? [0.1, "auto"] : [0, 1]}
          allowDataOverflow
          tickFormatter={(v: number) => formatMs(v)}
          width={60}
        />
        <Tooltip
          {...tooltipStyle}
          formatter={(v: number, _n, item) => [
            (item?.payload as { count: number })?.count ? formatMs(v) : "no data",
            `${metric} latency`,
          ]}
        />
        <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={56} isAnimationActive={false}>
          {rows.map((r) => (
            <Cell key={r.outcome} fill={OUTCOME_COLORS[r.outcome]} />
          ))}
          <LabelList
            dataKey="value"
            position="top"
            fontSize={11}
            fill={CHART.text}
            fontFamily="var(--font-geist-mono)"
            formatter={(v: number) => (v > 0 ? formatMs(v) : "—")}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

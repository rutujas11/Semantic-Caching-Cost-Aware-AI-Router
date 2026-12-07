"use client";

import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TimeBucket } from "@/lib/analytics/analytics";
import { formatCurrency } from "@/lib/utils";
import { axisProps, CHART, OUTCOME_COLORS, tooltipStyle } from "./chart-theme";

export function CostTrendChart({ data, height = 260 }: { data: TimeBucket[]; height?: number }) {
  let withCache = 0;
  let without = 0;
  const series = data.map((b) => {
    withCache += b.estimatedCost;
    without += b.estimatedCostWithoutCache;
    return { label: b.label, withCache, without };
  });

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={series} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="cost-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={OUTCOME_COLORS.cache} stopOpacity={0.35} />
            <stop offset="100%" stopColor={OUTCOME_COLORS.cache} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis dataKey="label" {...axisProps} axisLine={{ stroke: CHART.baseline }} minTickGap={24} />
        <YAxis {...axisProps} axisLine={false} tickFormatter={(v: number) => formatCurrency(v)} width={78} />
        <Tooltip {...tooltipStyle} formatter={(v: number) => formatCurrency(v)} />
        <Legend wrapperStyle={{ fontSize: 12, color: CHART.text }} iconType="plainline" />
        <Area
          type="monotone"
          dataKey="without"
          name="Est. hosted cost without cache"
          stroke={CHART.neutral}
          strokeDasharray="5 4"
          strokeWidth={2}
          fill="transparent"
          dot={false}
          isAnimationActive={false}
        />
        <Area
          type="monotone"
          dataKey="withCache"
          name="Est. hosted cost with cache"
          stroke={OUTCOME_COLORS.cache}
          strokeWidth={2}
          fill="url(#cost-fill)"
          dot={false}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

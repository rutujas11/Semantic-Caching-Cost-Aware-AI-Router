"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TimeBucket } from "@/lib/analytics/analytics";
import { axisProps, CHART, OUTCOME_COLORS, OUTCOME_LABELS, tooltipStyle } from "./chart-theme";

export function OutcomeVolumeChart({ data, height = 260 }: { data: TimeBucket[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }} barCategoryGap="24%">
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis dataKey="label" {...axisProps} axisLine={{ stroke: CHART.baseline }} minTickGap={24} />
        <YAxis {...axisProps} axisLine={false} allowDecimals={false} />
        <Tooltip {...tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12, color: CHART.text }} iconType="circle" iconSize={8} />
        {(["cache", "small", "large"] as const).map((k, i, arr) => (
          <Bar
            key={k}
            dataKey={k}
            name={OUTCOME_LABELS[k]}
            stackId="outcome"
            fill={OUTCOME_COLORS[k]}
            stroke={CHART.surface}
            strokeWidth={2}
            radius={i === arr.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
            isAnimationActive={false}
            maxBarSize={28}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

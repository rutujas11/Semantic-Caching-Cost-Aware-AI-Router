// Validated with the dataviz palette checker (dark mode, surface #0b0f17, all pairs): lightness band,
// chroma floor, CVD separation and contrast all pass. Each color is bound to one entity everywhere.
export const OUTCOME_COLORS = {
  cache: "#10ad8d",
  small: "#6e8bff",
  large: "#d9821a",
} as const;

export const OUTCOME_LABELS = {
  cache: "Cache hit",
  small: "Small model",
  large: "Large model",
} as const;

export const CHART = {
  surface: "#0b0f17",
  grid: "rgba(148,163,184,0.08)",
  axis: "#7d879a",
  baseline: "rgba(148,163,184,0.22)",
  text: "#c9d2e0",
  neutral: "#7d879a",
} as const;

export const tooltipStyle = {
  contentStyle: {
    background: "rgba(13,18,28,0.96)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 10,
    fontSize: 12,
    color: CHART.text,
    boxShadow: "0 12px 32px -12px rgba(0,0,0,0.7)",
  },
  labelStyle: { color: CHART.axis, marginBottom: 4 },
  itemStyle: { color: CHART.text },
  cursor: { stroke: "rgba(148,163,184,0.25)", fill: "rgba(148,163,184,0.06)" },
};

export const axisProps = {
  stroke: CHART.axis,
  fontSize: 11,
  tickLine: false,
  fontFamily: "var(--font-geist-mono)",
} as const;

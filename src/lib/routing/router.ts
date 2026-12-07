import type { ModelTier, RoutingDecision } from "@/types";
import { analyzeComplexity } from "./complexity";

export function routeQuery(
  query: string,
  complexityThreshold: number,
  manualTier: ModelTier | null = null
): RoutingDecision {
  const { score, signals } = analyzeComplexity(query);

  if (manualTier) {
    return {
      tier: manualTier,
      mode: "manual",
      score,
      threshold: complexityThreshold,
      signals,
      reason: `Manual override: ${manualTier} model selected by the user (complexity ${score}/100).`,
    };
  }

  const tier: ModelTier = score > complexityThreshold ? "large" : "small";
  const top = [...signals]
    .filter((s) => s.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 3);

  let reason: string;
  if (tier === "small") {
    reason = top.length
      ? `Low complexity (${score}/100 ≤ ${complexityThreshold}). Mostly a basic request; minor signals: ${top
          .map((s) => s.label.toLowerCase())
          .join(", ")}.`
      : `Low complexity (${score}/100 ≤ ${complexityThreshold}). Basic conceptual question with no reasoning or multi-step signals.`;
  } else {
    reason = `High complexity (${score}/100 > ${complexityThreshold}). Driven by ${top
      .map((s) => `${s.label.toLowerCase()} (${s.detail})`)
      .join("; ")}.`;
  }

  return { tier, mode: "auto", score, threshold: complexityThreshold, signals, reason };
}

import type { TierPricing } from "@/types";

/** Rough fallback when a real tokenizer count is unavailable (~4 characters per token for English). */
export function approximateTokens(text: string): number {
  if (!text.trim()) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

/** Estimated cost of running the same tokens on an equivalent hosted API. Not an actual charge. */
export function estimateHostedCost(inputTokens: number, outputTokens: number, pricing: TierPricing): number {
  return (inputTokens / 1_000_000) * pricing.inputPer1M + (outputTokens / 1_000_000) * pricing.outputPer1M;
}

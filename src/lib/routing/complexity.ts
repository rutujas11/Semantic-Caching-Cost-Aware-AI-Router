import type { ComplexitySignal } from "@/types";

const TECHNICAL_TERMS = [
  "api", "architecture", "kubernetes", "docker", "microservice", "database", "sharding", "index",
  "latency", "throughput", "scalable", "scalability", "distributed", "rag", "retrieval", "embedding",
  "vector", "semantic caching", "cache", "routing", "router", "load balancer", "queue", "kafka",
  "transformer", "fine-tuning", "inference", "gpu", "concurrency", "consistency", "replication",
  "authentication", "oauth", "encryption", "pipeline", "monitoring", "observability", "fallback",
  "algorithm", "complexity", "neural", "llm", "token", "serverless", "terraform", "ci/cd", "graphql",
];

const REASONING_KEYWORDS = [
  "why", "compare", "trade-off", "tradeoff", "trade-offs", "evaluate", "analyze", "analyse",
  "pros and cons", "versus", " vs ", "justify", "optimize", "optimise", "debug", "design",
  "architect", "reason", "implications", "best approach",
];

const MULTI_STEP_PATTERNS: Array<[RegExp, string]> = [
  [/\bstep[- ]by[- ]step\b/i, "step-by-step"],
  [/\b(first|then|after that|finally|next)\b.*\b(then|finally|next)\b/i, "sequenced instructions"],
  [/\bhow (do|would|should|can) (i|we|you)\b/i, "procedural how-to"],
  [/\b(implement|build|set up|setup|deploy|migrate|design)\b/i, "build/implement request"],
  [/(?:,[^,]+){2,}\band\b/i, "list of several requirements"],
];

const OUTPUT_CUES: Array<[RegExp, string]> = [
  [/\b(detailed|in detail|in depth|comprehensive|thorough)\b/i, "detailed answer requested"],
  [/\b(code|snippet|example implementation|pseudocode)\b/i, "code requested"],
  [/\b(table|diagram|outline|plan|checklist)\b/i, "structured output"],
  [/\b(explain how|walk me through|describe how)\b/i, "explanatory walkthrough"],
];

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function analyzeComplexity(query: string): { score: number; signals: ComplexitySignal[] } {
  const text = ` ${query.toLowerCase()} `;
  const signals: ComplexitySignal[] = [];

  const words = countWords(query);
  const lengthPoints = Math.min(20, Math.max(0, words - 6));
  signals.push({
    id: "length",
    label: "Query length",
    points: lengthPoints,
    detail: `${words} word${words === 1 ? "" : "s"}`,
  });

  const questions = (query.match(/\?/g) ?? []).length;
  const questionPoints = Math.min(20, Math.max(0, questions - 1) * 10);
  signals.push({
    id: "questions",
    label: "Number of questions",
    points: questionPoints,
    detail: `${Math.max(questions, 1)} question${questions > 1 ? "s" : ""}`,
  });

  const terms = TECHNICAL_TERMS.filter((t) => new RegExp(`\\b${t.replace(/[/]/g, "\\/")}s?\\b`, "i").test(text));
  signals.push({
    id: "technical",
    label: "Technical terminology",
    points: Math.min(28, terms.length * 7),
    detail: terms.length ? terms.slice(0, 6).join(", ") : "none detected",
  });

  const steps = MULTI_STEP_PATTERNS.filter(([re]) => re.test(query)).map(([, label]) => label);
  signals.push({
    id: "multistep",
    label: "Multi-step instructions",
    points: Math.min(24, steps.length * 12),
    detail: steps.length ? steps.join(", ") : "none detected",
  });

  const reasoning = REASONING_KEYWORDS.filter((k) => text.includes(k)).map((k) => k.trim());
  signals.push({
    id: "reasoning",
    label: "Reasoning requirements",
    points: Math.min(20, reasoning.length * 10),
    detail: reasoning.length ? reasoning.join(", ") : "none detected",
  });

  const cues = OUTPUT_CUES.filter(([re]) => re.test(query)).map(([, label]) => label);
  signals.push({
    id: "output",
    label: "Requested output complexity",
    points: Math.min(16, cues.length * 8),
    detail: cues.length ? cues.join(", ") : "short answer",
  });

  const score = Math.min(100, signals.reduce((sum, s) => sum + s.points, 0));
  return { score, signals };
}

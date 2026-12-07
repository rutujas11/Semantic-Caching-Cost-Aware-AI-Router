import type { UserSettings } from "@/types";

export const MAX_QUERY_LENGTH = 1000;
export const MAX_CACHE_ENTRIES_LOADED = 300;
export const MAX_LOGS_LOADED = 500;
export const HISTORY_PAGE_SIZE = 20;
export const RATE_LIMIT = { capacity: 12, refillPerMinute: 12 };

export const SYSTEM_PROMPT =
  "You are CacheWise AI, a concise and accurate technical assistant. Answer the user's question clearly. Use short paragraphs or bullet points. If you are unsure, say so.";

export const DEFAULT_SETTINGS: UserSettings = {
  similarityThreshold: 0.88,
  cacheTtlMinutes: 24 * 60,
  complexityThreshold: 35,
  embeddingModelKey: "minilm-q8",
  smallModelKey: "smollm2-360m",
  largeModelKey: "smollm2-1.7b",
  preferredBackend: "auto",
  autoRouting: true,
  autoLoadEmbedder: true,
  autoDownloadModels: false,
  maxNewTokens: { small: 256, large: 512 },
  // Illustrative hosted-API prices (USD per 1M tokens) used only for "equivalent cost" estimates.
  pricing: {
    small: { inputPer1M: 0.15, outputPer1M: 0.6 },
    large: { inputPer1M: 3, outputPer1M: 15 },
  },
};

export type Backend = "webgpu" | "wasm";
export type BackendPreference = "auto" | Backend;
export type ModelDType = "fp32" | "fp16" | "q8" | "q4" | "q4f16";
export type ModelTier = "small" | "large";
export type CacheStatus = "hit-exact" | "hit-semantic" | "miss" | "bypass";
export type RoutingMode = "auto" | "manual";

export interface GenerationModelSpec {
  key: string;
  id: string;
  label: string;
  params: string;
  family: string;
  recommendedTier: ModelTier;
  dtype: Record<Backend, ModelDType>;
  /** Download size of the ONNX weights in MB, measured from the Hugging Face repo listing. */
  sizeMB: Record<Backend, number>;
  description: string;
}

export interface EmbeddingModelSpec {
  key: string;
  id: string;
  label: string;
  dtype: ModelDType;
  sizeMB: number;
  dimensions: number;
}

export interface TierPricing {
  inputPer1M: number;
  outputPer1M: number;
}

export interface UserSettings {
  similarityThreshold: number;
  cacheTtlMinutes: number;
  complexityThreshold: number;
  embeddingModelKey: string;
  smallModelKey: string;
  largeModelKey: string;
  preferredBackend: BackendPreference;
  autoRouting: boolean;
  autoLoadEmbedder: boolean;
  autoDownloadModels: boolean;
  maxNewTokens: Record<ModelTier, number>;
  pricing: Record<ModelTier, TierPricing>;
}

export interface CacheEntry {
  id: string;
  ownerUid: string;
  originalQuery: string;
  normalizedQuery: string;
  response: string;
  embedding: number[];
  embeddingModelId: string;
  modelId: string;
  modelTier: ModelTier;
  backend: Backend;
  inputTokens: number;
  outputTokens: number;
  createdAt: number;
  expiresAt: number;
  hitCount: number;
  lastAccessedAt: number;
}

export interface RequestLog {
  id: string;
  ownerUid: string;
  query: string;
  cacheStatus: CacheStatus;
  similarityScore: number | null;
  matchedQuery: string | null;
  matchedEntryId: string | null;
  selectedModel: string | null;
  modelTier: ModelTier | null;
  routedTier: ModelTier | null;
  routingMode: RoutingMode;
  routingReason: string;
  fallbackReason: string | null;
  complexityScore: number;
  backend: Backend | null;
  embeddingLatencyMs: number;
  lookupLatencyMs: number;
  inferenceLatencyMs: number;
  totalLatencyMs: number;
  inputTokens: number;
  outputTokens: number;
  tokenEstimate: number;
  actualApiCost: number;
  estimatedCost: number;
  estimatedCostAvoided: number;
  estimatedCostWithoutCache: number;
  createdAt: number;
}

export interface ComplexitySignal {
  id: string;
  label: string;
  points: number;
  detail: string;
}

export interface RoutingDecision {
  tier: ModelTier;
  mode: RoutingMode;
  score: number;
  threshold: number;
  signals: ComplexitySignal[];
  reason: string;
}

export interface CacheLookupResult {
  status: CacheStatus;
  entry: CacheEntry | null;
  bestScore: number | null;
  bestQuery: string | null;
  comparisons: number;
}

export type ModelLoadStatus = "idle" | "downloading" | "loading" | "ready" | "error";

export interface ModelRuntimeState {
  status: ModelLoadStatus;
  progress: number;
  loadedBytes: number;
  totalBytes: number;
  device: Backend | null;
  dtype: ModelDType | null;
  error: string | null;
  cached: boolean;
}

export interface HardwareInfo {
  webgpu: boolean;
  shaderF16: boolean;
  adapterDescription: string | null;
  crossOriginIsolated: boolean;
  hardwareConcurrency: number | null;
  deviceMemoryGB: number | null;
  storageQuotaMB: number | null;
  storageUsageMB: number | null;
  userAgent: string;
}

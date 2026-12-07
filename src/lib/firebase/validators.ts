import type { CacheEntry, RequestLog, UserSettings } from "@/types";
import { MAX_QUERY_LENGTH } from "@/config/defaults";

export const MAX_RESPONSE_LENGTH = 12_000;
export const MAX_EMBEDDING_DIMS = 1024;

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export function assertOwner(record: { ownerUid: string }, uid: string): void {
  if (!uid) throw new ValidationError("Not signed in.");
  if (record.ownerUid !== uid) throw new ValidationError("Record does not belong to the current user.");
}

export function validateQuery(query: string): string {
  const trimmed = query.trim();
  if (!trimmed) throw new ValidationError("Query is empty.");
  if (trimmed.length > MAX_QUERY_LENGTH) {
    throw new ValidationError(`Query exceeds ${MAX_QUERY_LENGTH} characters.`);
  }
  return trimmed;
}

const finite = (n: unknown) => typeof n === "number" && Number.isFinite(n);

export function validateCacheEntry(entry: CacheEntry, uid: string): CacheEntry {
  assertOwner(entry, uid);
  if (!entry.originalQuery || entry.originalQuery.length > MAX_QUERY_LENGTH) throw new ValidationError("Invalid query.");
  if (!entry.response || entry.response.length > MAX_RESPONSE_LENGTH) throw new ValidationError("Invalid response.");
  if (!Array.isArray(entry.embedding) || entry.embedding.length === 0 || entry.embedding.length > MAX_EMBEDDING_DIMS) {
    throw new ValidationError("Invalid embedding.");
  }
  if (!entry.embedding.every(finite)) throw new ValidationError("Embedding contains non-finite values.");
  if (!(entry.expiresAt > entry.createdAt)) throw new ValidationError("Expiry must be after creation.");
  return entry;
}

export function validateRequestLog(log: RequestLog, uid: string): RequestLog {
  assertOwner(log, uid);
  if (!log.query || log.query.length > MAX_QUERY_LENGTH) throw new ValidationError("Invalid query.");
  const numbers = [log.totalLatencyMs, log.estimatedCost, log.complexityScore, log.createdAt];
  if (!numbers.every(finite)) throw new ValidationError("Log contains invalid numbers.");
  return log;
}

export function sanitizeSettings(input: Partial<UserSettings>, defaults: UserSettings): UserSettings {
  const clamp = (v: unknown, lo: number, hi: number, fallback: number) =>
    finite(v) ? Math.min(hi, Math.max(lo, v as number)) : fallback;
  const merged = { ...defaults, ...input };
  return {
    ...merged,
    similarityThreshold: clamp(merged.similarityThreshold, 0.5, 0.999, defaults.similarityThreshold),
    cacheTtlMinutes: clamp(merged.cacheTtlMinutes, 1, 60 * 24 * 30, defaults.cacheTtlMinutes),
    complexityThreshold: clamp(merged.complexityThreshold, 0, 100, defaults.complexityThreshold),
    maxNewTokens: {
      small: clamp(merged.maxNewTokens?.small, 32, 1024, defaults.maxNewTokens.small),
      large: clamp(merged.maxNewTokens?.large, 32, 2048, defaults.maxNewTokens.large),
    },
    pricing: {
      small: {
        inputPer1M: clamp(merged.pricing?.small?.inputPer1M, 0, 1000, defaults.pricing.small.inputPer1M),
        outputPer1M: clamp(merged.pricing?.small?.outputPer1M, 0, 1000, defaults.pricing.small.outputPer1M),
      },
      large: {
        inputPer1M: clamp(merged.pricing?.large?.inputPer1M, 0, 1000, defaults.pricing.large.inputPer1M),
        outputPer1M: clamp(merged.pricing?.large?.outputPer1M, 0, 1000, defaults.pricing.large.outputPer1M),
      },
    },
  };
}

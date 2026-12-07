import type { CacheEntry, CacheLookupResult } from "@/types";
import { cosineSimilarity } from "@/lib/similarity";

export function normalizeQuery(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isExpired(entry: CacheEntry, now: number): boolean {
  return entry.expiresAt <= now;
}

export function liveEntries(entries: CacheEntry[], now: number): CacheEntry[] {
  return entries.filter((e) => !isExpired(e, now));
}

export function findExactMatch(
  entries: CacheEntry[],
  query: string,
  now: number,
  embeddingModelId: string
): CacheEntry | null {
  const normalized = normalizeQuery(query);
  return (
    entries.find(
      (e) => e.normalizedQuery === normalized && e.embeddingModelId === embeddingModelId && !isExpired(e, now)
    ) ?? null
  );
}

/** Scans live entries produced by the same embedding model and returns the best cosine match. */
export function findSemanticMatch(
  entries: CacheEntry[],
  queryEmbedding: number[],
  threshold: number,
  now: number,
  embeddingModelId: string
): CacheLookupResult {
  let best: CacheEntry | null = null;
  let bestScore = -Infinity;
  let comparisons = 0;

  for (const entry of entries) {
    if (isExpired(entry, now)) continue;
    if (entry.embeddingModelId !== embeddingModelId) continue;
    if (entry.embedding.length !== queryEmbedding.length) continue;
    comparisons++;
    const score = cosineSimilarity(queryEmbedding, entry.embedding);
    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }

  if (!best) return { status: "miss", entry: null, bestScore: null, bestQuery: null, comparisons };

  const hit = bestScore >= threshold;
  return {
    status: hit ? "hit-semantic" : "miss",
    entry: hit ? best : null,
    bestScore,
    bestQuery: best.originalQuery,
    comparisons,
  };
}

/** Keeps the store bounded: drops expired entries, then least-recently-used beyond maxEntries. */
export function selectEvictions(entries: CacheEntry[], maxEntries: number, now: number): string[] {
  const expired = entries.filter((e) => isExpired(e, now)).map((e) => e.id);
  const live = liveEntries(entries, now).sort((a, b) => b.lastAccessedAt - a.lastAccessedAt);
  const overflow = live.slice(maxEntries).map((e) => e.id);
  return [...expired, ...overflow];
}

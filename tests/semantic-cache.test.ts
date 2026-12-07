import { describe, expect, it } from "vitest";
import {
  findExactMatch,
  findSemanticMatch,
  isExpired,
  normalizeQuery,
  selectEvictions,
} from "@/lib/cache/semantic-cache";
import { EMB_MODEL, entry, unit } from "./fixtures";

describe("normalizeQuery / exact matching", () => {
  it("ignores case, punctuation and whitespace", () => {
    expect(normalizeQuery("  What IS   semantic caching?! ")).toBe("what is semantic caching");
  });

  it("finds an exact match for a re-typed question", () => {
    const e = entry();
    expect(findExactMatch([e], "what is SEMANTIC caching", 2000, EMB_MODEL)?.id).toBe("e1");
  });

  it("does not exact-match a different question", () => {
    expect(findExactMatch([entry()], "What is Docker?", 2000, EMB_MODEL)).toBeNull();
  });

  it("does not return expired entries", () => {
    expect(findExactMatch([entry()], "What is semantic caching?", 1000 + 60_000, EMB_MODEL)).toBeNull();
  });
});

describe("findSemanticMatch", () => {
  const near = unit([0.95, 0.312, 0]); // cos ≈ 0.95 with [1,0,0]
  const far = unit([0.5, 0.866, 0]); // cos ≈ 0.5

  it("returns a hit when similarity meets the threshold", () => {
    const r = findSemanticMatch([entry()], near, 0.88, 2000, EMB_MODEL);
    expect(r.status).toBe("hit-semantic");
    expect(r.entry?.id).toBe("e1");
    expect(r.bestScore).toBeCloseTo(0.95, 2);
  });

  it("returns a miss below the threshold but still reports the closest score", () => {
    const r = findSemanticMatch([entry()], far, 0.88, 2000, EMB_MODEL);
    expect(r.status).toBe("miss");
    expect(r.entry).toBeNull();
    expect(r.bestScore).toBeCloseTo(0.5, 2);
    expect(r.bestQuery).toBe("What is semantic caching?");
  });

  it("treats the threshold as inclusive", () => {
    const r = findSemanticMatch([entry()], near, 0.95, 2000, EMB_MODEL);
    const exactScore = r.bestScore!;
    expect(findSemanticMatch([entry()], near, exactScore, 2000, EMB_MODEL).status).toBe("hit-semantic");
  });

  it("picks the best of several entries", () => {
    const a = entry({ id: "a", embedding: unit([0, 1, 0]) });
    const b = entry({ id: "b", embedding: unit([1, 0.1, 0]) });
    expect(findSemanticMatch([a, b], unit([1, 0, 0]), 0.9, 2000, EMB_MODEL).entry?.id).toBe("b");
  });

  it("never compares embeddings from a different embedding model", () => {
    const other = entry({ embeddingModelId: "sentence-transformers/all-MiniLM-L6-v2" });
    const r = findSemanticMatch([other], unit([1, 0, 0]), 0.5, 2000, EMB_MODEL);
    expect(r.status).toBe("miss");
    expect(r.comparisons).toBe(0);
  });

  it("skips expired entries", () => {
    const r = findSemanticMatch([entry({ expiresAt: 1500 })], unit([1, 0, 0]), 0.5, 1500, EMB_MODEL);
    expect(r.status).toBe("miss");
    expect(r.comparisons).toBe(0);
  });

  it("is a miss on an empty cache", () => {
    expect(findSemanticMatch([], unit([1, 0, 0]), 0.88, 0, EMB_MODEL)).toMatchObject({ status: "miss", bestScore: null });
  });
});

describe("expiration and eviction", () => {
  it("isExpired is true at and after expiresAt", () => {
    const e = entry({ expiresAt: 5000 });
    expect(isExpired(e, 4999)).toBe(false);
    expect(isExpired(e, 5000)).toBe(true);
  });

  it("evicts expired entries and least-recently-used overflow", () => {
    const entries = [
      entry({ id: "old", lastAccessedAt: 1, expiresAt: 10_000 }),
      entry({ id: "new", lastAccessedAt: 3, expiresAt: 10_000 }),
      entry({ id: "mid", lastAccessedAt: 2, expiresAt: 10_000 }),
      entry({ id: "dead", expiresAt: 50 }),
    ];
    expect(selectEvictions(entries, 2, 100).sort()).toEqual(["dead", "old"]);
  });
});

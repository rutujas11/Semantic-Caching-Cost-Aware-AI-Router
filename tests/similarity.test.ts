import { describe, expect, it } from "vitest";
import { cosineSimilarity, normalizeVector } from "@/lib/similarity";

describe("cosineSimilarity", () => {
  it("is 1 for identical direction regardless of magnitude", () => {
    expect(cosineSimilarity([1, 2, 3], [2, 4, 6])).toBeCloseTo(1, 10);
  });

  it("is 0 for orthogonal vectors and -1 for opposite vectors", () => {
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0, 10);
    expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1, 10);
  });

  it("matches a hand-computed value", () => {
    // (1*2 + 2*1) / (sqrt(5) * sqrt(5)) = 4/5
    expect(cosineSimilarity([1, 2], [2, 1])).toBeCloseTo(0.8, 10);
  });

  it("returns 0 for zero vectors instead of NaN", () => {
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
  });

  it("throws on dimension mismatch", () => {
    expect(() => cosineSimilarity([1, 2], [1, 2, 3])).toThrow(/mismatch/);
  });

  it("normalizeVector produces unit length", () => {
    expect(Math.hypot(...normalizeVector([3, 4]))).toBeCloseTo(1, 10);
  });
});

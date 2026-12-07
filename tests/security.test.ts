import { describe, expect, it } from "vitest";
import { assertOwner, sanitizeSettings, validateCacheEntry, validateQuery, validateRequestLog, ValidationError } from "@/lib/firebase/validators";
import { TokenBucket } from "@/lib/security/rate-limiter";
import { DEFAULT_SETTINGS, MAX_QUERY_LENGTH } from "@/config/defaults";
import { readFileSync } from "node:fs";
import path from "node:path";
import { entry, log, UID } from "./fixtures";

describe("user ownership validation", () => {
  it("accepts records owned by the current user", () => {
    expect(() => assertOwner({ ownerUid: UID }, UID)).not.toThrow();
    expect(validateCacheEntry(entry(), UID).id).toBe("e1");
    expect(validateRequestLog(log(), UID).ownerUid).toBe(UID);
  });

  it("rejects records belonging to another user", () => {
    expect(() => validateCacheEntry(entry({ ownerUid: "someone-else" }), UID)).toThrow(ValidationError);
    expect(() => validateRequestLog(log({ ownerUid: "someone-else" }), UID)).toThrow(/does not belong/);
  });

  it("rejects writes when not signed in", () => {
    expect(() => assertOwner({ ownerUid: "" }, "")).toThrow(/Not signed in/);
  });

  it("rejects malformed cache entries", () => {
    expect(() => validateCacheEntry(entry({ embedding: [] }), UID)).toThrow(/embedding/i);
    expect(() => validateCacheEntry(entry({ embedding: [NaN, 1] }), UID)).toThrow(/non-finite/);
    expect(() => validateCacheEntry(entry({ expiresAt: 0 }), UID)).toThrow(/Expiry/);
    expect(() => validateCacheEntry(entry({ response: "" }), UID)).toThrow(/response/);
  });

  it("firestore.rules scopes every document to request.auth.uid and denies everything else", () => {
    const rules = readFileSync(path.resolve(__dirname, "../firestore.rules"), "utf8");
    expect(rules).toMatch(/request\.auth\.uid == uid/);
    expect(rules).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
    expect(rules).not.toMatch(/allow read, write: if true/);
  });
});

describe("request validation", () => {
  it("trims and accepts normal queries", () => {
    expect(validateQuery("  hello  ")).toBe("hello");
  });

  it("rejects empty and oversized queries", () => {
    expect(() => validateQuery("   ")).toThrow(/empty/);
    expect(() => validateQuery("x".repeat(MAX_QUERY_LENGTH + 1))).toThrow(/exceeds/);
  });

  it("clamps settings to safe ranges", () => {
    const s = sanitizeSettings({ similarityThreshold: 5, complexityThreshold: -10, cacheTtlMinutes: NaN }, DEFAULT_SETTINGS);
    expect(s.similarityThreshold).toBe(0.999);
    expect(s.complexityThreshold).toBe(0);
    expect(s.cacheTtlMinutes).toBe(DEFAULT_SETTINGS.cacheTtlMinutes);
  });
});

describe("rate limiting", () => {
  it("allows a burst up to capacity, then blocks until refill", () => {
    const bucket = new TokenBucket(3, 60, 0);
    expect([bucket.tryConsume(0), bucket.tryConsume(0), bucket.tryConsume(0)]).toEqual([true, true, true]);
    expect(bucket.tryConsume(0)).toBe(false);
    expect(bucket.msUntilNextToken(0)).toBe(1000);
    expect(bucket.tryConsume(1000)).toBe(true);
  });
});

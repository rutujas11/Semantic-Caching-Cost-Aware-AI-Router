import { describe, expect, it } from "vitest";
import { analyzeComplexity } from "@/lib/routing/complexity";
import { routeQuery } from "@/lib/routing/router";

describe("complexity scoring", () => {
  it("scores a basic definition low", () => {
    const { score } = analyzeComplexity("What is Docker?");
    expect(score).toBeLessThanOrEqual(35);
  });

  it("scores a multi-part architecture request high", () => {
    const { score, signals } = analyzeComplexity(
      "Design a scalable RAG architecture with semantic caching, query routing, fallback handling, and latency monitoring."
    );
    expect(score).toBeGreaterThan(35);
    expect(signals.find((s) => s.id === "technical")!.points).toBeGreaterThan(0);
    expect(signals.find((s) => s.id === "multistep")!.points).toBeGreaterThan(0);
  });

  it("does not rely solely on length", () => {
    const longButSimple = "Could you please tell me in a few friendly words what the colour of a clear summer sky usually is";
    const shortButComplex = "Compare Kafka vs RabbitMQ trade-offs for distributed microservices.";
    expect(analyzeComplexity(shortButComplex).score).toBeGreaterThan(analyzeComplexity(longButSimple).score);
  });

  it("counts multiple questions", () => {
    const one = analyzeComplexity("What is a cache?");
    const three = analyzeComplexity("What is a cache? Why use it? When does it fail?");
    expect(three.score).toBeGreaterThan(one.score);
  });

  it("is always within 0–100", () => {
    const huge = Array(50).fill("Design and implement a distributed kubernetes architecture step by step with code, compare trade-offs?").join(" ");
    const { score } = analyzeComplexity(huge);
    expect(score).toBeLessThanOrEqual(100);
    expect(analyzeComplexity("").score).toBeGreaterThanOrEqual(0);
  });
});

describe("routeQuery", () => {
  it("routes simple queries to the small model with an explanation", () => {
    const d = routeQuery("What is Docker?", 35);
    expect(d.tier).toBe("small");
    expect(d.mode).toBe("auto");
    expect(d.reason).toMatch(/Low complexity/);
  });

  it("routes the spec's complex RAG question to the large model", () => {
    const d = routeQuery("Explain how to design a scalable RAG system with semantic caching and intelligent routing.", 35);
    expect(d.tier).toBe("large");
    expect(d.reason).toMatch(/High complexity/);
  });

  it("respects the configurable threshold", () => {
    const q = "Explain how to design a scalable RAG system with semantic caching and intelligent routing.";
    expect(routeQuery(q, 100).tier).toBe("small");
    expect(routeQuery("What is Docker?", 0).tier).toBe("large");
  });

  it("applies a manual override", () => {
    const d = routeQuery("What is Docker?", 35, "large");
    expect(d.tier).toBe("large");
    expect(d.mode).toBe("manual");
  });
});

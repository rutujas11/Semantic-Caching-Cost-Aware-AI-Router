"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ScanSearch, Loader2, ArrowLeftRight } from "lucide-react";
import { useAppStore } from "@/store/app-store";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn, formatMs } from "@/lib/utils";

const PRESETS: Array<[string, string]> = [
  ["What is semantic caching?", "Explain caching based on the meaning of a query."],
  ["How do I reset my password?", "I forgot my login credentials, what should I do?"],
  ["What is Docker?", "What is the capital of France?"],
];

export function SimilarityInspector() {
  const compare = useAppStore((s) => s.compareSimilarity);
  const threshold = useAppStore((s) => s.settings.similarityThreshold);
  const [a, setA] = useState(PRESETS[0]![0]);
  const [b, setB] = useState(PRESETS[0]![1]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ score: number; latencyMs: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (!a.trim() || !b.trim()) return;
    setLoading(true);
    setError(null);
    try {
      setResult(await compare(a, b));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Comparison failed");
    } finally {
      setLoading(false);
    }
  };

  const pct = result ? Math.max(0, result.score) * 100 : 0;
  const passes = result ? result.score >= threshold : false;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ScanSearch className="h-4 w-4 text-primary" /> Similarity inspector
        </CardTitle>
        <CardDescription>Embed two questions with the real model and see their cosine similarity.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Input value={a} onChange={(e) => setA(e.target.value)} placeholder="First question" maxLength={500} />
        <div className="flex justify-center text-muted-foreground">
          <ArrowLeftRight className="h-3.5 w-3.5" />
        </div>
        <Input value={b} onChange={(e) => setB(e.target.value)} placeholder="Second question" maxLength={500} />
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map(([x, y], i) => (
            <button
              key={i}
              onClick={() => {
                setA(x);
                setB(y);
                setResult(null);
              }}
              className="rounded-md border border-white/[0.06] px-2 py-1 text-[11px] text-muted-foreground hover:border-white/15 hover:text-foreground"
            >
              Preset {i + 1}
            </button>
          ))}
        </div>
        <Button className="w-full" onClick={() => void run()} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanSearch className="h-4 w-4" />} Compare embeddings
        </Button>
        {error && <p className="text-xs text-destructive">{error}</p>}
        {result && (
          <div className="space-y-3 rounded-xl border border-white/[0.06] bg-black/20 p-4">
            <div className="flex items-end justify-between">
              <div>
                <p className="eyebrow">cosine similarity</p>
                <p className="font-mono text-3xl tabular-nums">{result.score.toFixed(4)}</p>
              </div>
              <span
                className={cn(
                  "rounded-md border px-2 py-1 font-mono text-[11px]",
                  passes ? "border-primary/30 bg-primary/10 text-primary" : "border-white/10 text-muted-foreground"
                )}
              >
                {passes ? "would be a cache HIT" : "would be a cache MISS"}
              </span>
            </div>
            <div className="relative h-2.5 rounded-full bg-white/[0.05]">
              <motion.div
                className={cn("h-full rounded-full", passes ? "bg-primary" : "bg-sky/70")}
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.6, ease: "easeOut" }}
              />
              <div className="absolute -top-1 h-[18px] w-[2px] rounded bg-foreground/80" style={{ left: `${threshold * 100}%` }} title="threshold" />
            </div>
            <div className="flex justify-between font-mono text-[10px] text-muted-foreground">
              <span>0</span>
              <span>threshold {threshold.toFixed(2)}</span>
              <span>1</span>
            </div>
            <p className="font-mono text-[10px] text-muted-foreground">Embedded 2 texts in {formatMs(result.latencyMs)} (384-d, mean-pooled, L2-normalized)</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

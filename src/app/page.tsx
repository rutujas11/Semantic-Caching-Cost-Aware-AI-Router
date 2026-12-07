"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Cpu, Database, GitBranch, Lock, Zap, Gauge } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/common/logo";

const FEATURES = [
  { icon: Database, title: "Real semantic cache", text: "MiniLM-L6 embeddings + cosine similarity decide when an earlier answer can be reused. Configurable threshold, TTL and invalidation." },
  { icon: GitBranch, title: "Cost-aware routing", text: "A 0–100 complexity score sends simple prompts to SmolLM2-360M and multi-step technical ones to SmolLM2-1.7B." },
  { icon: Cpu, title: "In-browser inference", text: "Transformers.js + ONNX Runtime run open-source Hugging Face models on WebGPU, or WASM when WebGPU is missing." },
  { icon: Gauge, title: "Honest observability", text: "Measured latency, tokenizer-based token counts and clearly labelled cost estimates. Actual API spend: $0." },
  { icon: Lock, title: "Private by default", text: "Anonymous Firebase auth with owner-only Firestore rules. Nobody else can read your cache or history." },
  { icon: Zap, title: "Zero API keys", text: "No OpenAI, no Gemini, no Hugging Face token. Deploys to Vercel's free tier as a static app." },
];

const TRACE = [
  { t: "query", v: "“Explain caching based on meaning”" },
  { t: "embed", v: "384-d vector · 18ms" },
  { t: "cache", v: "best match 0.91 ≥ 0.88 → HIT" },
  { t: "router", v: "skipped (served from cache)" },
  { t: "cost", v: "est. $0.0042 avoided · actual $0" },
];

export default function LandingPage() {
  const [onboarded, setOnboarded] = useState(false);
  useEffect(() => setOnboarded(localStorage.getItem("cachewise:onboarded") === "1"), []);
  const cta = onboarded ? { href: "/dashboard", label: "Open dashboard" } : { href: "/onboarding", label: "Get started" };

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0">
        <div className="bg-grid mask-fade-b absolute inset-0 h-[800px]" />
        <div className="absolute left-1/2 top-[-200px] h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-primary/[0.09] blur-[140px]" />
        <div className="absolute right-[-200px] top-[300px] h-[400px] w-[500px] rounded-full bg-sky/[0.06] blur-[120px]" />
      </div>

      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Logo />
        <div className="flex items-center gap-2">
          <Button asChild size="sm">
            <Link href={cta.href}>{cta.label}</Link>
          </Button>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl px-6 pb-24">
        <section className="grid items-center gap-12 pt-12 lg:grid-cols-[1.1fr_0.9fr] lg:pt-20">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 font-mono text-[11px] text-muted-foreground">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" /> open-source models · running in your browser
            </span>
            <h1 className="mt-6 text-4xl font-semibold leading-[1.05] tracking-tight md:text-6xl">
              Intelligence,
              <br />
              <span className="text-signal">without the unnecessary compute.</span>
            </h1>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-muted-foreground">
              CacheWise AI is an inference router for RAG-style apps. It recognises when a question has effectively been answered before, and when
              it hasn't, it picks the smallest model that can handle it.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href={cta.href}>
                  {cta.label} <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="secondary">
                <Link href="/dashboard/playground?demo=1">Try the guided demo</Link>
              </Button>
            </div>
            <p className="mt-4 font-mono text-[11px] text-muted-foreground">First load downloads a 23 MB embedding model. Generation models (273 MB+) download only when you approve.</p>
          </motion.div>

          <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, delay: 0.15 }} className="surface relative overflow-hidden p-1">
            <div className="flex items-center gap-1.5 border-b border-white/[0.05] px-4 py-3">
              <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
              <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
              <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
              <span className="ml-3 font-mono text-[11px] text-muted-foreground">execution trace (example)</span>
            </div>
            <div className="space-y-2 p-5 font-mono text-[12.5px]">
              {TRACE.map((row, i) => (
                <motion.div
                  key={row.t}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.4 + i * 0.18 }}
                  className="flex gap-4 rounded-lg border border-white/[0.04] bg-black/20 px-3 py-2.5"
                >
                  <span className="w-14 shrink-0 text-sky/80">{row.t}</span>
                  <span className={row.t === "cache" || row.t === "cost" ? "text-primary" : "text-foreground/85"}>{row.v}</span>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </section>

        <section className="mt-24 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.05 }}
              className="surface surface-hover p-6"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.06] bg-primary/10 text-primary">
                <f.icon className="h-4 w-4" />
              </span>
              <p className="mt-4 font-medium">{f.title}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.text}</p>
            </motion.div>
          ))}
        </section>
      </main>

      <footer className="relative border-t border-white/[0.05] py-6 text-center font-mono text-[11px] text-muted-foreground">
        CacheWise AI · Transformers.js · Hugging Face · Firebase · Next.js
      </footer>
    </div>
  );
}

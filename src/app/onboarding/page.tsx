"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { ArrowRight, Check, Cloud, Cpu, HardDrive, Loader2, Sparkles, Wifi, Zap, AlertTriangle } from "lucide-react";
import { useAppStore } from "@/store/app-store";
import { useEmbedderInfo, useGeneratorInfo } from "@/hooks/use-models";
import { Logo } from "@/components/common/logo";
import { Button } from "@/components/ui/button";
import { ModelLoadControl, ModelStatusBadge } from "@/components/common/model-status";
import { cn, formatMs } from "@/lib/utils";
import type { ModelTier } from "@/types";

const STEPS = ["Welcome", "Connect", "Embeddings", "Models", "Test", "Ready"] as const;

function StepShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.25 }} className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>
      </div>
      {children}
    </motion.div>
  );
}

function GenOption({ tier, optional }: { tier: ModelTier; optional?: boolean }) {
  const info = useGeneratorInfo(tier);
  const loadGenerator = useAppStore((s) => s.loadGenerator);
  return (
    <div className="space-y-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">
            {tier} model {optional && "· optional"}
          </p>
          <p className="text-sm font-medium">{info.spec.label}</p>
          <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{info.spec.id}</p>
        </div>
        <ModelStatusBadge runtime={info.runtime} cached={info.cached} />
      </div>
      <ModelLoadControl runtime={info.runtime} cached={info.cached} sizeMB={info.sizeMB} onLoad={() => loadGenerator(tier).catch((e: Error) => toast.error(e.message))} />
    </div>
  );
}

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const init = useAppStore((s) => s.init);
  const session = useAppStore((s) => s.session);
  const hardware = useAppStore((s) => s.hardware);
  const loadEmbedder = useAppStore((s) => s.loadEmbedder);
  const compare = useAppStore((s) => s.compareSimilarity);
  const embedder = useEmbedderInfo();
  const small = useGeneratorInfo("small");
  const [test, setTest] = useState<{ related: number; unrelated: number; latencyMs: number } | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (step === 1) void init();
    if (step === 2) void loadEmbedder();
  }, [step, init, loadEmbedder]);

  const runTest = async () => {
    setTesting(true);
    try {
      const a = await compare("What is semantic caching?", "How does caching by meaning work?");
      const b = await compare("What is semantic caching?", "Best pizza toppings for a party");
      setTest({ related: a.score, unrelated: b.score, latencyMs: a.latencyMs + b.latencyMs });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Test failed");
    } finally {
      setTesting(false);
    }
  };

  useEffect(() => {
    if (step === 4 && !test && !testing && embedder.runtime.status === "ready") void runTest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, embedder.runtime.status]);

  const finish = () => {
    localStorage.setItem("cachewise:onboarded", "1");
    router.push(small.runtime.status === "ready" ? "/dashboard/playground?demo=1" : "/dashboard");
  };

  const canContinue =
    step === 0 ||
    (step === 1 && session.status === "ready" && hardware !== null) ||
    (step === 2 && (embedder.runtime.status === "ready" || embedder.runtime.status === "error")) ||
    step === 3 ||
    (step === 4 && (test !== null || embedder.runtime.status === "error")) ||
    step === 5;

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="pointer-events-none absolute inset-0">
        <div className="bg-grid mask-radial absolute inset-0" />
        <div className="absolute left-1/2 top-1/3 h-[420px] w-[620px] -translate-x-1/2 rounded-full bg-primary/[0.08] blur-[130px]" />
      </div>

      <div className="relative w-full max-w-xl">
        <div className="mb-8 flex items-center justify-between">
          <Logo />
          <span className="font-mono text-[11px] text-muted-foreground">
            step {step + 1}/{STEPS.length}
          </span>
        </div>
        <div className="mb-8 flex gap-1.5">
          {STEPS.map((s, i) => (
            <div key={s} className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
              <motion.div className="h-full bg-primary" initial={false} animate={{ width: i <= step ? "100%" : "0%" }} transition={{ duration: 0.4 }} />
            </div>
          ))}
        </div>

        <div className="surface p-6 md:p-8">
          <AnimatePresence mode="wait">
            {step === 0 && (
              <StepShell key="0" title="Welcome to CacheWise AI" subtitle="An inference router that runs real open-source models directly in your browser.">
                <ul className="space-y-3 text-sm">
                  {[
                    [Cpu, "Models run locally with Transformers.js. Your prompts never go to an AI API."],
                    [Wifi, "Model weights download once from Hugging Face and are cached by the browser. This uses bandwidth and storage (23 MB to ~1.4 GB depending on what you enable)."],
                    [Cloud, "You'll be signed in anonymously so your cache and analytics are private to you."],
                  ].map(([Icon, text], i) => {
                    const I = Icon as typeof Cpu;
                    return (
                      <li key={i} className="flex gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <I className="h-3.5 w-3.5" />
                        </span>
                        <span className="pt-1 text-muted-foreground">{text as string}</span>
                      </li>
                    );
                  })}
                </ul>
              </StepShell>
            )}

            {step === 1 && (
              <StepShell key="1" title="Connecting" subtitle="Anonymous authentication and a hardware capability check.">
                <div className="space-y-2">
                  <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                    <span className="flex items-center gap-3 text-sm">
                      {session.mode === "local" ? <HardDrive className="h-4 w-4 text-sky" /> : <Cloud className="h-4 w-4 text-primary" />}
                      {session.status === "ready"
                        ? session.mode === "firestore"
                          ? "Signed in anonymously to Firebase"
                          : "Using local browser storage (Firebase not configured)"
                        : session.status === "error"
                          ? "Storage failed"
                          : "Signing in…"}
                    </span>
                    {session.status === "ready" ? <Check className="h-4 w-4 text-success" /> : session.status === "error" ? <AlertTriangle className="h-4 w-4 text-destructive" /> : <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                  </div>
                  {session.error && <p className="text-xs text-warning">{session.error}</p>}
                  <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                    <span className="flex items-center gap-3 text-sm">
                      <Zap className={cn("h-4 w-4", hardware?.webgpu ? "text-primary" : "text-warning")} />
                      {!hardware ? "Checking WebGPU…" : hardware.webgpu ? `WebGPU available${hardware.shaderF16 ? " with f16 support" : ""}` : "WebGPU unavailable: models will run on WASM (CPU), slower but compatible"}
                    </span>
                    {hardware ? <Check className="h-4 w-4 text-success" /> : <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                  </div>
                </div>
              </StepShell>
            )}

            {step === 2 && (
              <StepShell key="2" title="Loading the embedding model" subtitle="all-MiniLM-L6-v2 turns each question into a 384-dimensional vector. This powers semantic matching.">
                <div className="space-y-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">{embedder.spec.label}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">{embedder.spec.id}</p>
                    </div>
                    <ModelStatusBadge runtime={embedder.runtime} cached={embedder.cached} />
                  </div>
                  <ModelLoadControl runtime={embedder.runtime} cached={embedder.cached} sizeMB={embedder.spec.sizeMB} onLoad={() => void loadEmbedder()} label="Retry download" />
                </div>
              </StepShell>
            )}

            {step === 3 && (
              <StepShell key="3" title="Choose your generation models" subtitle="Nothing downloads until you click. You can skip and download later from the Playground or Model Router.">
                <div className="space-y-3">
                  <GenOption tier="small" />
                  <GenOption tier="large" optional />
                  <p className="text-[11px] text-muted-foreground">
                    Tip: without the large model, complex prompts fall back to the small model, and the app tells you when that happens.
                  </p>
                </div>
              </StepShell>
            )}

            {step === 4 && (
              <StepShell key="4" title="Test query" subtitle="Embedding two pairs of questions with the real model to check semantic matching works on this device.">
                {embedder.runtime.status === "error" ? (
                  <p className="text-sm text-warning">The embedding model failed to load, so caching will be bypassed. You can retry from the Playground.</p>
                ) : !test ? (
                  <div className="flex items-center gap-3 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Running…
                  </div>
                ) : (
                  <div className="space-y-3 font-mono text-xs">
                    {[
                      ["semantic caching ↔ caching by meaning", test.related],
                      ["semantic caching ↔ pizza toppings", test.unrelated],
                    ].map(([label, score]) => (
                      <div key={label as string} className="space-y-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">{label as string}</span>
                          <span className="text-primary">{(score as number).toFixed(3)}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/[0.05]">
                          <motion.div className="h-full rounded-full bg-primary" initial={{ width: 0 }} animate={{ width: `${Math.max(0, score as number) * 100}%` }} />
                        </div>
                      </div>
                    ))}
                    <p className="text-muted-foreground">Embedded 4 texts in {formatMs(test.latencyMs)}. Related questions score much higher than unrelated ones.</p>
                  </div>
                )}
              </StepShell>
            )}

            {step === 5 && (
              <StepShell key="5" title="You're all set" subtitle="Head to the Playground and run the guided demo to see caching and routing in action.">
                <div className="flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/[0.05] p-4 text-sm">
                  <Sparkles className="h-4 w-4 text-primary" />
                  {small.runtime.status === "ready" ? "Small model loaded. You can start chatting immediately." : "No generation model loaded yet. You'll be offered a download on your first question."}
                </div>
              </StepShell>
            )}
          </AnimatePresence>

          <div className="mt-8 flex items-center justify-between">
            <Button variant="ghost" size="sm" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
              Back
            </Button>
            {step < STEPS.length - 1 ? (
              <Button onClick={() => setStep((s) => s + 1)} disabled={!canContinue}>
                {step === 3 ? "Continue" : "Next"} <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={finish}>
                Enter dashboard <ArrowRight className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

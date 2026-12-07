"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Copy, RefreshCw, ChevronDown, Terminal, Zap, Cpu, AlertTriangle, Download, CornerDownRight, X } from "lucide-react";
import { useAppStore, type ChatTurn as Turn } from "@/store/app-store";
import { getGenerationModel } from "@/config/models";
import { useBackend } from "@/hooks/use-models";
import { isHit } from "@/lib/analytics/analytics";
import { cn, formatMB, formatMs, formatPercent } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Markdown } from "./markdown";
import { ExecutionTrace } from "./execution-trace";
import { PhaseIndicator } from "./phase-indicator";
import { CacheStatusBadge } from "@/components/common/activity-feed";

function NeedsDownload({ turn }: { turn: Turn }) {
  const { tier, modelKey } = turn.needsDownload!;
  const spec = getGenerationModel(modelKey);
  const backend = useBackend();
  const runtime = useAppStore((s) => s.generators[tier]);
  const loadGenerator = useAppStore((s) => s.loadGenerator);
  const ask = useAppStore((s) => s.ask);
  const dismissTurn = useAppStore((s) => s.dismissTurn);
  const busy = runtime.status === "downloading" || runtime.status === "loading";

  const download = async () => {
    try {
      await loadGenerator(tier);
      dismissTurn(turn.id);
      await ask(turn.query, { manualTier: turn.manualTier });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Model failed to load");
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-sky/20 bg-sky/[0.04] p-4">
      <div className="flex items-start gap-3">
        <Download className="mt-0.5 h-4 w-4 text-sky" />
        <div className="space-y-1 text-sm">
          <p>
            The router needs the <span className="font-medium">{tier}</span> model: <span className="font-mono text-xs">{spec.id}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            One-time download of {formatMB(spec.sizeMB[backend])} from Hugging Face, stored in your browser cache. It runs entirely on
            your device ({backend === "webgpu" ? "WebGPU" : "WASM/CPU"}).
          </p>
        </div>
      </div>
      {busy ? (
        <div className="space-y-1">
          <Progress value={runtime.progress} indeterminate={runtime.status === "loading" || !runtime.totalBytes} />
          <p className="font-mono text-[10px] text-muted-foreground">
            {runtime.status === "loading" ? "initializing model…" : `${Math.round(runtime.progress)}% downloaded`}
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={download}>
            <Download className="h-3.5 w-3.5" /> Download & answer
          </Button>
          {tier === "large" && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                dismissTurn(turn.id);
                void ask(turn.query, { manualTier: "small" });
              }}
            >
              Use small model instead
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function ChatTurnView({ turn }: { turn: Turn }) {
  const [open, setOpen] = useState(false);
  const regenerate = useAppStore((s) => s.regenerate);
  const dismissTurn = useAppStore((s) => s.dismissTurn);
  const busy = useAppStore((s) => s.busy);
  const result = turn.result;
  const hit = result ? isHit(result.log) : false;
  const text = result?.response ?? turn.streamText;

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    toast.success("Response copied");
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-md border border-white/[0.08] bg-white/[0.05] px-4 py-2.5 text-[14px]">
          {turn.query}
          {turn.manualTier && (
            <span className="ml-2 rounded border border-white/10 px-1 font-mono text-[9px] uppercase text-muted-foreground">
              {turn.manualTier} forced
            </span>
          )}
        </div>
      </div>

      <div className="flex gap-3">
        <div
          className={cn(
            "mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
            hit ? "border-primary/30 bg-primary/10 text-primary" : "border-white/[0.08] bg-white/[0.03] text-sky"
          )}
        >
          {hit ? <Zap className="h-4 w-4" /> : <Cpu className="h-4 w-4" />}
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          {turn.status === "running" && (
            <div className="space-y-3">
              <PhaseIndicator phase={turn.phase} />
              {turn.streamText ? (
                <div>
                  <Markdown text={turn.streamText} />
                  <span className="ml-0.5 inline-block h-4 w-1.5 animate-blink bg-primary align-middle" />
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="h-3 w-3/4 animate-pulse rounded bg-white/[0.05]" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-white/[0.05]" />
                </div>
              )}
            </div>
          )}

          {turn.status === "error" && turn.needsDownload && <NeedsDownload turn={turn} />}
          {turn.status === "error" && !turn.needsDownload && (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-destructive/20 bg-destructive/[0.05] p-3 text-sm text-destructive">
              <span className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {turn.error}
              </span>
              <Button size="icon-sm" variant="ghost" onClick={() => dismissTurn(turn.id)} aria-label="Dismiss">
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}

          {(turn.status === "done" || turn.status === "cancelled") && result && (
            <>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-muted-foreground">
                <CacheStatusBadge status={result.log.cacheStatus} />
                {result.log.similarityScore !== null && (
                  <span className="rounded-md border border-white/[0.06] px-1.5 py-0.5">
                    {hit ? "similarity" : "closest"} {formatPercent(result.log.similarityScore * 100)}
                  </span>
                )}
                <span className="rounded-md border border-white/[0.06] px-1.5 py-0.5">
                  {hit ? `cached from ${result.log.selectedModel?.split("/").at(-1)}` : result.log.selectedModel?.split("/").at(-1)}
                </span>
                {result.generation && (
                  <span className="rounded-md border border-white/[0.06] px-1.5 py-0.5">{result.generation.device}</span>
                )}
                <span className="rounded-md border border-white/[0.06] px-1.5 py-0.5">{formatMs(result.log.totalLatencyMs)}</span>
                {turn.status === "cancelled" && <span className="text-warning">cancelled</span>}
              </div>

              {result.log.fallbackReason && (
                <p className="flex items-start gap-2 rounded-lg border border-warning/20 bg-warning/[0.05] px-3 py-2 text-xs text-warning">
                  <CornerDownRight className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {result.log.fallbackReason}
                </p>
              )}
              {hit && result.log.matchedQuery && result.log.cacheStatus === "hit-semantic" && (
                <p className="text-xs text-muted-foreground">
                  Reused the answer to <span className="text-foreground/80">“{result.log.matchedQuery}”</span>
                </p>
              )}

              <Markdown text={text} />

              <div className="flex flex-wrap items-center gap-1">
                <Button size="sm" variant="ghost" onClick={copy}>
                  <Copy className="h-3.5 w-3.5" /> Copy
                </Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void regenerate(turn.id)}>
                  <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setOpen((o) => !o)} className={cn(open && "text-primary")}>
                  <Terminal className="h-3.5 w-3.5" /> Execution trace
                  <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
                </Button>
              </div>
              <AnimatePresence initial={false}>
                {open && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <ExecutionTrace result={result} />
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
}

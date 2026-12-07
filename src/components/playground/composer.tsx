"use client";

import { useRef, useState } from "react";
import { ArrowUp, Square, Wand2, Feather, Brain } from "lucide-react";
import { useAppStore } from "@/store/app-store";
import { MAX_QUERY_LENGTH } from "@/config/defaults";
import { cn } from "@/lib/utils";
import type { ModelTier } from "@/types";

const MODES: Array<{ id: "auto" | ModelTier; label: string; icon: typeof Wand2 }> = [
  { id: "auto", label: "Auto-route", icon: Wand2 },
  { id: "small", label: "Small", icon: Feather },
  { id: "large", label: "Large", icon: Brain },
];

export function Composer() {
  const [value, setValue] = useState("");
  const ask = useAppStore((s) => s.ask);
  const cancel = useAppStore((s) => s.cancel);
  const busy = useAppStore((s) => s.busy);
  const autoRouting = useAppStore((s) => s.settings.autoRouting);
  const threshold = useAppStore((s) => s.settings.similarityThreshold);
  const [mode, setMode] = useState<"auto" | ModelTier>("auto");
  const ref = useRef<HTMLTextAreaElement>(null);
  const effectiveMode = mode === "auto" && !autoRouting ? "small" : mode;

  const submit = async () => {
    const q = value.trim();
    if (!q || busy) return;
    setValue("");
    await ask(q, { manualTier: effectiveMode === "auto" ? null : effectiveMode });
    ref.current?.focus();
  };

  return (
    <div className="surface relative p-2 focus-within:border-primary/30">
      <textarea
        ref={ref}
        value={value}
        onChange={(e) => setValue(e.target.value.slice(0, MAX_QUERY_LENGTH))}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void submit();
          }
        }}
        rows={2}
        placeholder="Ask anything. Repeat or rephrase a question to see the semantic cache work…"
        className="w-full resize-none bg-transparent px-3 py-2 text-[14px] outline-none placeholder:text-muted-foreground/70"
        aria-label="Query"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex rounded-lg border border-white/[0.06] bg-white/[0.02] p-0.5">
            {MODES.map((m) => (
              <button
                key={m.id}
                onClick={() => setMode(m.id)}
                disabled={m.id === "auto" && !autoRouting}
                title={m.id === "auto" && !autoRouting ? "Automatic routing is disabled in Settings" : undefined}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors disabled:opacity-40",
                  effectiveMode === m.id ? "bg-white/[0.08] text-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <m.icon className={cn("h-3 w-3", effectiveMode === m.id && "text-primary")} />
                {m.label}
              </button>
            ))}
          </div>
          <span className="rounded-md border border-white/[0.06] px-2 py-1 font-mono text-[10px] text-muted-foreground">
            threshold <span className="text-primary">{threshold.toFixed(2)}</span>
          </span>
          <span className="hidden font-mono text-[10px] text-muted-foreground/60 sm:inline">
            {value.length}/{MAX_QUERY_LENGTH}
          </span>
        </div>
        {busy ? (
          <button
            onClick={cancel}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.06] px-3 text-xs hover:bg-white/[0.1]"
          >
            <Square className="h-3 w-3 fill-current" /> Stop
          </button>
        ) : (
          <button
            onClick={() => void submit()}
            disabled={!value.trim()}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-[0_0_16px_-2px_hsl(var(--primary)/0.6)] transition-all hover:brightness-110 disabled:opacity-30 disabled:shadow-none"
            aria-label="Send"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

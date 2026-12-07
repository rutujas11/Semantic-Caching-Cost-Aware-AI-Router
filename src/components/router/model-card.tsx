"use client";

import { toast } from "sonner";
import { Feather, Brain } from "lucide-react";
import { useAppStore } from "@/store/app-store";
import { useGeneratorInfo } from "@/hooks/use-models";
import { isHit } from "@/lib/analytics/analytics";
import { formatMB, formatMs } from "@/lib/utils";
import { ModelLoadControl, ModelStatusBadge } from "@/components/common/model-status";
import { OUTCOME_COLORS } from "@/components/charts/chart-theme";
import type { ModelTier } from "@/types";

export function ModelCard({ tier }: { tier: ModelTier }) {
  const info = useGeneratorInfo(tier);
  const logs = useAppStore((s) => s.logs);
  const hardware = useAppStore((s) => s.hardware);
  const loadGenerator = useAppStore((s) => s.loadGenerator);
  const unloadGenerator = useAppStore((s) => s.unloadGenerator);

  const mine = logs.filter((l) => !isHit(l) && l.selectedModel === info.spec.id);
  const avgLatency = mine.length ? mine.reduce((s, l) => s + l.inferenceLatencyMs, 0) / mine.length : null;
  const tokS = mine.length
    ? mine.reduce((s, l) => s + (l.inferenceLatencyMs ? l.outputTokens / (l.inferenceLatencyMs / 1000) : 0), 0) / mine.length
    : null;
  const color = tier === "large" ? OUTCOME_COLORS.large : OUTCOME_COLORS.small;
  const Icon = tier === "large" ? Brain : Feather;
  const availability =
    info.backend === "webgpu" ? "WebGPU available" : tier === "large" ? "CPU only: expect slow generation" : "CPU (WASM) available";

  const rows: Array<[string, string]> = [
    ["Model ID", info.spec.id],
    ["Parameters", info.spec.params],
    ["Download size", `${formatMB(info.sizeMB)} (${info.dtype})`],
    ["Runtime backend", info.runtime.status === "ready" ? `${info.runtime.device} · ${info.runtime.dtype}` : `${info.backend} (planned)`],
    ["Avg observed inference", avgLatency === null ? "no requests yet" : formatMs(avgLatency)],
    ["Avg throughput", tokS === null ? "—" : `${tokS.toFixed(1)} tok/s`],
    ["Requests served", String(mine.length)],
    ["Availability", hardware ? availability : "detecting…"],
  ];

  return (
    <div className="surface relative overflow-hidden p-5">
      <div className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }} />
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.06]" style={{ color, background: `${color}14` }}>
            <Icon className="h-5 w-5" />
          </span>
          <div>
            <p className="eyebrow">{tier} tier</p>
            <p className="text-[15px] font-semibold">{info.spec.label}</p>
          </div>
        </div>
        <ModelStatusBadge runtime={info.runtime} cached={info.cached} />
      </div>
      <p className="mb-4 text-xs text-muted-foreground">{info.spec.description}</p>
      <dl className="mb-4 space-y-1.5 font-mono text-[11px]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="truncate text-right text-foreground/90">{v}</dd>
          </div>
        ))}
      </dl>
      <ModelLoadControl
        runtime={info.runtime}
        cached={info.cached}
        sizeMB={info.sizeMB}
        onLoad={() => loadGenerator(tier).catch((e: Error) => toast.error(e.message))}
      />
      {info.runtime.status === "ready" && (
        <button onClick={() => void unloadGenerator(tier)} className="mt-1 w-full text-center text-[11px] text-muted-foreground hover:text-foreground">
          Unload from memory
        </button>
      )}
    </div>
  );
}

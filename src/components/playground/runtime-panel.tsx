"use client";

import { toast } from "sonner";
import { useAppStore } from "@/store/app-store";
import { useEmbedderInfo, useGeneratorInfo } from "@/hooks/use-models";
import { ModelLoadControl, ModelStatusBadge } from "@/components/common/model-status";
import { Slider } from "@/components/ui/slider";
import type { ModelTier } from "@/types";

function GeneratorRow({ tier }: { tier: ModelTier }) {
  const info = useGeneratorInfo(tier);
  const loadGenerator = useAppStore((s) => s.loadGenerator);
  return (
    <div className="space-y-2 rounded-xl border border-white/[0.05] bg-white/[0.015] p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="eyebrow">{tier} model</p>
          <p className="truncate text-[13px] font-medium">{info.spec.label}</p>
        </div>
        <ModelStatusBadge runtime={info.runtime} cached={info.cached} />
      </div>
      <ModelLoadControl
        runtime={info.runtime}
        cached={info.cached}
        sizeMB={info.sizeMB}
        onLoad={() => loadGenerator(tier).catch((e: Error) => toast.error(e.message))}
      />
    </div>
  );
}

export function RuntimePanel() {
  const embedder = useEmbedderInfo();
  const loadEmbedder = useAppStore((s) => s.loadEmbedder);
  const threshold = useAppStore((s) => s.settings.similarityThreshold);
  const updateSettings = useAppStore((s) => s.updateSettings);

  return (
    <div className="surface space-y-3 p-3">
      <p className="eyebrow px-1">Runtime</p>
      <div className="space-y-2 rounded-xl border border-white/[0.05] bg-white/[0.015] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="eyebrow">embeddings</p>
            <p className="truncate text-[13px] font-medium">{embedder.spec.label}</p>
          </div>
          <ModelStatusBadge runtime={embedder.runtime} cached={embedder.cached} />
        </div>
        <ModelLoadControl runtime={embedder.runtime} cached={embedder.cached} sizeMB={embedder.spec.sizeMB} onLoad={() => void loadEmbedder()} />
      </div>
      <GeneratorRow tier="small" />
      <GeneratorRow tier="large" />
      <div className="space-y-2.5 rounded-xl border border-white/[0.05] bg-white/[0.015] p-3">
        <div className="flex items-center justify-between">
          <p className="eyebrow">Similarity threshold</p>
          <span className="font-mono text-xs text-primary">{threshold.toFixed(2)}</span>
        </div>
        <Slider
          min={0.5}
          max={0.99}
          step={0.01}
          value={[threshold]}
          onValueChange={(v) => updateSettings({ similarityThreshold: v[0] ?? threshold })}
          aria-label="Similarity threshold"
        />
        <p className="text-[11px] leading-snug text-muted-foreground">
          A cached answer is reused only when cosine similarity ≥ threshold. Higher = stricter, fewer false matches.
        </p>
      </div>
    </div>
  );
}

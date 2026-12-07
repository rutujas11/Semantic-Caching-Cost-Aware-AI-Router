"use client";

import { useAppStore, modelFileKey } from "@/store/app-store";
import { getEmbeddingModel, getGenerationModel, resolveDType } from "@/config/models";
import { resolveBackend } from "@/lib/ai/hardware";
import type { ModelTier } from "@/types";

export function useBackend() {
  const preferred = useAppStore((s) => s.settings.preferredBackend);
  const hardware = useAppStore((s) => s.hardware);
  return resolveBackend(preferred, hardware);
}

export function useGeneratorInfo(tier: ModelTier) {
  const key = useAppStore((s) => (tier === "small" ? s.settings.smallModelKey : s.settings.largeModelKey));
  const runtime = useAppStore((s) => s.generators[tier]);
  const shaderF16 = useAppStore((s) => s.hardware?.shaderF16 ?? false);
  const cachedFiles = useAppStore((s) => s.cachedFiles);
  const backend = useBackend();
  const spec = getGenerationModel(key);
  const dtype = resolveDType(spec, backend, shaderF16);
  const cached = Boolean(cachedFiles[modelFileKey(spec.id, dtype)]);
  const isCurrent = runtime.modelKey === spec.key;
  return {
    spec,
    backend,
    dtype,
    sizeMB: spec.sizeMB[backend],
    cached,
    runtime: isCurrent || runtime.status === "downloading" || runtime.status === "loading" ? runtime : { ...runtime, status: "idle" as const },
  };
}

export function useEmbedderInfo() {
  const key = useAppStore((s) => s.settings.embeddingModelKey);
  const runtime = useAppStore((s) => s.embedder);
  const cachedFiles = useAppStore((s) => s.cachedFiles);
  const spec = getEmbeddingModel(key);
  return { spec, runtime, cached: Boolean(cachedFiles[modelFileKey(spec.id, spec.dtype)]) };
}

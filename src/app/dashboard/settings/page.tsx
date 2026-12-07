"use client";

import { toast } from "sonner";
import { Check, X, Cpu, Database, GitBranch, Boxes, DollarSign, ShieldCheck, RotateCcw, HardDriveDownload } from "lucide-react";
import { useAppStore } from "@/store/app-store";
import { EMBEDDING_MODELS, GENERATION_MODELS } from "@/config/models";
import { useBackend } from "@/hooks/use-models";
import { formatMB, cn } from "@/lib/utils";
import type { BackendPreference, ModelTier, TierPricing } from "@/types";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/common/confirm-dialog";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-2 border-b border-white/[0.04] py-4 last:border-0 md:grid-cols-[minmax(0,1fr)_minmax(0,320px)] md:items-center md:gap-6">
      <div>
        <p className="text-sm font-medium">{label}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div>{children}</div>
    </div>
  );
}

function Section({ icon: Icon, title, description, children }: { icon: typeof Cpu; title: string; description: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-primary" /> {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="pt-0">{children}</CardContent>
    </Card>
  );
}

function SliderField({ value, min, max, step, format, onChange, label }: { value: number; min: number; max: number; step: number; format: (v: number) => string; onChange: (v: number) => void; label: string }) {
  return (
    <div className="flex items-center gap-4">
      <Slider min={min} max={max} step={step} value={[value]} onValueChange={(v) => onChange(v[0] ?? value)} aria-label={label} />
      <span className="w-14 text-right font-mono text-xs text-primary">{format(value)}</span>
    </div>
  );
}

function Check2({ ok, label, detail }: { ok: boolean | null; label: string; detail: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-white/[0.05] bg-white/[0.015] p-3">
      <span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md", ok ? "bg-success/15 text-success" : ok === false ? "bg-warning/15 text-warning" : "bg-white/5 text-muted-foreground")}>
        {ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
      </span>
      <div className="min-w-0">
        <p className="text-[13px] font-medium">{label}</p>
        <p className="break-words font-mono text-[11px] text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const settings = useAppStore((s) => s.settings);
  const update = useAppStore((s) => s.updateSettings);
  const resetSettings = useAppStore((s) => s.resetSettings);
  const resetDemo = useAppStore((s) => s.resetDemo);
  const refreshModelCache = useAppStore((s) => s.refreshModelCache);
  const hw = useAppStore((s) => s.hardware);
  const session = useAppStore((s) => s.session);
  const backend = useBackend();

  const setPricing = (tier: ModelTier, field: keyof TierPricing, raw: string) => {
    const v = Number(raw);
    if (!Number.isFinite(v) || v < 0) return;
    update({ pricing: { ...settings.pricing, [tier]: { ...settings.pricing[tier], [field]: v } } });
  };

  const clearModelFiles = async () => {
    await caches.delete("transformers-cache");
    await refreshModelCache();
    toast.success("Downloaded model files removed from browser storage");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="settings"
        title="Configuration"
        description="Saved to your user profile automatically."
        actions={
          <Button size="sm" variant="secondary" onClick={() => { resetSettings(); toast.success("Settings reset to defaults"); }}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset to defaults
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="space-y-5">
          <Section icon={Database} title="Semantic cache" description="How strictly questions must match to reuse an answer.">
            <Field label="Similarity threshold" hint="Cosine similarity required for a semantic hit. Default 0.88.">
              <SliderField label="Similarity threshold" value={settings.similarityThreshold} min={0.5} max={0.99} step={0.01} format={(v) => v.toFixed(2)} onChange={(v) => update({ similarityThreshold: v })} />
            </Field>
            <Field label="Cache TTL (minutes)" hint="New entries expire after this long. Applies to entries created from now on.">
              <Input type="number" min={1} max={43200} value={settings.cacheTtlMinutes} onChange={(e) => update({ cacheTtlMinutes: Number(e.target.value) || 1 })} />
            </Field>
          </Section>

          <Section icon={GitBranch} title="Routing" description="Complexity-based model selection.">
            <Field label="Automatic routing" hint="When off, every prompt goes to the small model unless you pick Large in the Playground.">
              <Switch checked={settings.autoRouting} onCheckedChange={(v) => update({ autoRouting: v })} aria-label="Automatic routing" />
            </Field>
            <Field label="Complexity threshold" hint="Scores above this go to the large model. Default 35.">
              <SliderField label="Complexity threshold" value={settings.complexityThreshold} min={0} max={100} step={1} format={(v) => String(v)} onChange={(v) => update({ complexityThreshold: v })} />
            </Field>
          </Section>

          <Section icon={Boxes} title="Models" description="All models are public Hugging Face repos. No token required.">
            <Field label="Embedding model">
              <NativeSelect value={settings.embeddingModelKey} onChange={(e) => update({ embeddingModelKey: e.target.value })}>
                {EMBEDDING_MODELS.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label} · {formatMB(m.sizeMB)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            {(["small", "large"] as ModelTier[]).map((tier) => (
              <Field key={tier} label={`${tier === "small" ? "Small" : "Large"} model`} hint={tier === "large" ? "Large downloads need ~1–1.5 GB of browser storage." : undefined}>
                <NativeSelect
                  value={tier === "small" ? settings.smallModelKey : settings.largeModelKey}
                  onChange={(e) => update(tier === "small" ? { smallModelKey: e.target.value } : { largeModelKey: e.target.value })}
                >
                  {GENERATION_MODELS.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label} · {formatMB(m.sizeMB[backend])}
                      {m.recommendedTier !== tier ? " (not recommended)" : ""}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            ))}
            <Field label="Max new tokens" hint="Upper bound on answer length per tier.">
              <div className="grid grid-cols-2 gap-2">
                {(["small", "large"] as ModelTier[]).map((tier) => (
                  <label key={tier} className="space-y-1">
                    <span className="eyebrow">{tier}</span>
                    <Input type="number" min={32} max={2048} value={settings.maxNewTokens[tier]} onChange={(e) => update({ maxNewTokens: { ...settings.maxNewTokens, [tier]: Number(e.target.value) || 32 } })} />
                  </label>
                ))}
              </div>
            </Field>
          </Section>

          <Section icon={DollarSign} title="Illustrative pricing" description="USD per 1M tokens, used only to estimate the equivalent hosted-API cost. Not real charges.">
            {(["small", "large"] as ModelTier[]).map((tier) => (
              <Field key={tier} label={`${tier === "small" ? "Small" : "Large"}-tier hosted price`}>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="eyebrow">input / 1M</span>
                    <Input type="number" min={0} step={0.01} value={settings.pricing[tier].inputPer1M} onChange={(e) => setPricing(tier, "inputPer1M", e.target.value)} />
                  </label>
                  <label className="space-y-1">
                    <span className="eyebrow">output / 1M</span>
                    <Input type="number" min={0} step={0.01} value={settings.pricing[tier].outputPer1M} onChange={(e) => setPricing(tier, "outputPer1M", e.target.value)} />
                  </label>
                </div>
              </Field>
            ))}
          </Section>
        </div>

        <div className="space-y-5">
          <Section icon={Cpu} title="Inference runtime" description="Where and when models run.">
            <Field label="Preferred backend" hint="Auto picks WebGPU when available, otherwise WASM on the CPU.">
              <NativeSelect value={settings.preferredBackend} onChange={(e) => update({ preferredBackend: e.target.value as BackendPreference })}>
                <option value="auto">Auto (recommended)</option>
                <option value="webgpu" disabled={hw ? !hw.webgpu : false}>WebGPU{hw && !hw.webgpu ? " (unavailable)" : ""}</option>
                <option value="wasm">WASM (CPU)</option>
              </NativeSelect>
            </Field>
            <Field label="Load embedding model on startup" hint="23 MB, cached after the first download.">
              <Switch checked={settings.autoLoadEmbedder} onCheckedChange={(v) => update({ autoLoadEmbedder: v })} aria-label="Auto-load embedder" />
            </Field>
            <Field label="Download generation models automatically" hint="Off by default: you approve each download. When on, a routed model downloads on first use.">
              <Switch checked={settings.autoDownloadModels} onCheckedChange={(v) => update({ autoDownloadModels: v })} aria-label="Auto-download models" />
            </Field>
            <Field label="Downloaded model files" hint="Stored in the browser Cache Storage. Removing them frees space; they re-download on next use.">
              <ConfirmDialog
                title="Remove downloaded models?"
                description="Model weights cached by this browser will be deleted. Loaded models stay in memory until you reload."
                confirmLabel="Remove files"
                onConfirm={clearModelFiles}
                trigger={
                  <Button size="sm" variant="secondary">
                    <HardDriveDownload className="h-3.5 w-3.5" /> Remove model files
                  </Button>
                }
              />
            </Field>
          </Section>

          <Section icon={Cpu} title="Hardware compatibility" description="Detected capabilities of this browser and device.">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Check2 ok={hw ? hw.webgpu : null} label="WebGPU" detail={hw ? (hw.webgpu ? hw.adapterDescription ?? "adapter available" : "not available: models run on WASM (slower)") : "detecting…"} />
              <Check2 ok={hw ? hw.shaderF16 : null} label="shader-f16" detail={hw ? (hw.shaderF16 ? "q4f16 weights (smaller, faster)" : "using q4 weights instead") : "—"} />
              <Check2 ok={hw ? hw.crossOriginIsolated : null} label="Cross-origin isolation" detail={hw ? (hw.crossOriginIsolated ? "multi-threaded WASM enabled" : "single-threaded WASM") : "—"} />
              <Check2 ok={hw ? (hw.deviceMemoryGB ?? 8) >= 8 : null} label="Device memory" detail={hw?.deviceMemoryGB ? `≈${hw.deviceMemoryGB} GB reported${hw.deviceMemoryGB < 8 ? ": prefer small models" : ""}` : "not reported by browser"} />
              <Check2 ok={hw ? (hw.hardwareConcurrency ?? 0) >= 4 : null} label="CPU threads" detail={hw?.hardwareConcurrency ? `${hw.hardwareConcurrency} logical cores` : "unknown"} />
              <Check2
                ok={hw ? (hw.storageQuotaMB ?? 0) >= 2000 : null}
                label="Storage quota"
                detail={hw?.storageQuotaMB ? `${formatMB(hw.storageUsageMB ?? 0)} used of ${formatMB(hw.storageQuotaMB)}` : "unknown"}
              />
            </div>
          </Section>

          <Section icon={ShieldCheck} title="Data & privacy" description="Your cache and logs are private to your anonymous user.">
            <Field label="Storage" hint={session.mode === "firestore" ? "Firestore, protected by owner-only security rules." : "Browser IndexedDB (Firebase not configured)."}>
              <p className="truncate font-mono text-xs text-muted-foreground">{session.mode ?? "…"} · uid {session.uid ?? "…"}</p>
            </Field>
            <Field label="Delete my data" hint="Removes all cache entries and request logs for this user.">
              <ConfirmDialog
                title="Delete all your data?"
                description="Cache entries and request logs will be permanently deleted. Settings are kept."
                confirmLabel="Delete data"
                onConfirm={async () => {
                  await resetDemo();
                  toast.success("All cache entries and logs deleted");
                }}
                trigger={
                  <Button size="sm" variant="destructive">
                    Delete cache & logs
                  </Button>
                }
              />
            </Field>
          </Section>
        </div>
      </div>
    </div>
  );
}

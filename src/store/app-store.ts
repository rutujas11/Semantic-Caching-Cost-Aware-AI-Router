"use client";

import { create } from "zustand";
import { toast } from "sonner";
import type {
  Backend,
  CacheEntry,
  HardwareInfo,
  ModelRuntimeState,
  ModelTier,
  RequestLog,
  UserSettings,
} from "@/types";
import { DEFAULT_SETTINGS, MAX_CACHE_ENTRIES_LOADED, MAX_LOGS_LOADED, RATE_LIMIT, SYSTEM_PROMPT } from "@/config/defaults";
import { getEmbeddingModel, getGenerationModel, resolveDType, GENERATION_MODELS, EMBEDDING_MODELS } from "@/config/models";
import { detectHardware, resolveBackend } from "@/lib/ai/hardware";
import * as ai from "@/lib/ai/ai-client";
import { AIError } from "@/lib/ai/ai-client";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import type { DataRepository, StorageMode } from "@/lib/firebase/repository";
import { QuotaExceededError } from "@/lib/firebase/repository";
import { sanitizeSettings } from "@/lib/firebase/validators";
import { runQuery, type PipelinePhase, type PipelineResult } from "@/lib/pipeline/run-query";
import { selectEvictions } from "@/lib/cache/semantic-cache";
import { TokenBucket } from "@/lib/security/rate-limiter";
import { cosineSimilarity } from "@/lib/similarity";

export class NeedsDownloadError extends Error {
  constructor(readonly tier: ModelTier, readonly modelKey: string) {
    super(`${getGenerationModel(modelKey).label} has not been downloaded yet.`);
    this.name = "NeedsDownloadError";
  }
}

export interface ChatTurn {
  id: string;
  query: string;
  manualTier: ModelTier | null;
  status: "running" | "done" | "error" | "cancelled";
  phase: PipelinePhase;
  streamText: string;
  result: PipelineResult | null;
  error: string | null;
  needsDownload: { tier: ModelTier; modelKey: string } | null;
  createdAt: number;
}

type GeneratorState = ModelRuntimeState & { modelKey: string | null };

interface SessionState {
  status: "idle" | "connecting" | "ready" | "error";
  mode: StorageMode | null;
  uid: string | null;
  error: string | null;
  writesPaused: boolean;
}

interface AppState {
  session: SessionState;
  hardware: HardwareInfo | null;
  settings: UserSettings;
  embedder: ModelRuntimeState;
  generators: Record<ModelTier, GeneratorState>;
  cachedFiles: Record<string, boolean>;
  entries: CacheEntry[];
  logs: RequestLog[];
  logsVersion: number;
  chat: ChatTurn[];
  busy: boolean;

  init: () => Promise<void>;
  loadEmbedder: () => Promise<void>;
  loadGenerator: (tier: ModelTier) => Promise<void>;
  unloadGenerator: (tier: ModelTier) => Promise<void>;
  refreshModelCache: () => Promise<void>;
  ask: (query: string, opts?: { manualTier?: ModelTier | null; bypassCache?: boolean }) => Promise<PipelineResult | null>;
  regenerate: (turnId: string) => Promise<void>;
  cancel: () => void;
  clearChat: () => void;
  dismissTurn: (id: string) => void;
  deleteEntry: (id: string) => Promise<void>;
  clearCache: () => Promise<void>;
  purgeExpired: () => Promise<number>;
  updateSettings: (patch: Partial<UserSettings>) => void;
  resetSettings: () => void;
  resetDemo: () => Promise<void>;
  compareSimilarity: (a: string, b: string) => Promise<{ score: number; latencyMs: number }>;
  embedQuery: (text: string) => Promise<number[] | null>;
  repository: () => DataRepository | null;
}

const idleModel = (): ModelRuntimeState => ({
  status: "idle",
  progress: 0,
  loadedBytes: 0,
  totalBytes: 0,
  device: null,
  dtype: null,
  error: null,
  cached: false,
});

const DTYPE_FILE: Record<string, string> = {
  fp32: "model.onnx",
  fp16: "model_fp16.onnx",
  q8: "model_quantized.onnx",
  q4: "model_q4.onnx",
  q4f16: "model_q4f16.onnx",
};

export function modelFileKey(modelId: string, dtype: string) {
  return `${modelId}/onnx/${DTYPE_FILE[dtype] ?? "model.onnx"}`;
}

let repo: DataRepository | null = null;
let settingsSaveTimer: ReturnType<typeof setTimeout> | null = null;
const limiter = new TokenBucket(RATE_LIMIT.capacity, RATE_LIMIT.refillPerMinute);
const newId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 20);
const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err));

export const useAppStore = create<AppState>((set, get) => {
  async function persist(op: () => Promise<void>) {
    if (!repo || get().session.writesPaused) return;
    try {
      await op();
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        set((s) => ({ session: { ...s.session, writesPaused: true } }));
        toast.error(err.message);
      } else {
        toast.error(`Database error: ${errorMessage(err)}`);
      }
    }
  }

  function backendFor(): Backend {
    return resolveBackend(get().settings.preferredBackend, get().hardware);
  }

  function generatorSpec(tier: ModelTier) {
    const { settings } = get();
    return getGenerationModel(tier === "small" ? settings.smallModelKey : settings.largeModelKey);
  }

  function isCached(tier: ModelTier, backend: Backend) {
    const spec = generatorSpec(tier);
    const dtype = resolveDType(spec, backend, get().hardware?.shaderF16 ?? false);
    return Boolean(get().cachedFiles[modelFileKey(spec.id, dtype)]);
  }

  function setGenerator(tier: ModelTier, patch: Partial<GeneratorState>) {
    set((s) => ({ generators: { ...s.generators, [tier]: { ...s.generators[tier], ...patch } } }));
  }

  async function loadGeneratorOn(tier: ModelTier, backend: Backend) {
    const spec = generatorSpec(tier);
    const dtype = resolveDType(spec, backend, get().hardware?.shaderF16 ?? false);
    setGenerator(tier, { ...idleModel(), modelKey: spec.key, status: "downloading", device: backend, dtype });
    const res = await ai.loadModel(tier, "text-generation", spec.id, dtype, backend);
    setGenerator(tier, { status: "ready", progress: 100, device: res.device, dtype: res.dtype, error: null, cached: true });
    set((s) => ({ cachedFiles: { ...s.cachedFiles, [modelFileKey(spec.id, dtype)]: true } }));
  }

  return {
    session: { status: "idle", mode: null, uid: null, error: null, writesPaused: false },
    hardware: null,
    settings: DEFAULT_SETTINGS,
    embedder: idleModel(),
    generators: { small: { ...idleModel(), modelKey: null }, large: { ...idleModel(), modelKey: null } },
    cachedFiles: {},
    entries: [],
    logs: [],
    logsVersion: 0,
    chat: [],
    busy: false,

    repository: () => repo,

    init: async () => {
      if (get().session.status !== "idle") return;
      set((s) => ({ session: { ...s.session, status: "connecting" } }));

      ai.onProgress((msg) => {
        const patch = {
          progress: msg.progress,
          loadedBytes: msg.loaded,
          totalBytes: msg.total,
          status: msg.phase === "loading" ? ("loading" as const) : ("downloading" as const),
        };
        if (msg.target === "embedder") {
          set((s) => (s.embedder.status === "ready" ? s : { embedder: { ...s.embedder, ...patch } }));
        } else if (msg.target === "small" || msg.target === "large") {
          const tier = msg.target;
          set((s) =>
            s.generators[tier].status === "ready" ? s : { generators: { ...s.generators, [tier]: { ...s.generators[tier], ...patch } } }
          );
        }
      });

      const hardware = await detectHardware().catch(() => null);
      set({ hardware });

      let connectError: string | null = null;
      try {
        if (isFirebaseConfigured()) {
          const { FirestoreRepository } = await import("@/lib/firebase/firestore-repository");
          repo = await FirestoreRepository.connect();
        }
      } catch (err) {
        connectError = `Firebase unavailable, using local browser storage instead. ${errorMessage(err)}`;
        repo = null;
      }
      try {
        if (!repo) {
          const { LocalRepository } = await import("@/lib/firebase/local-repository");
          repo = await LocalRepository.connect();
        }
        const [stored, entries, logs] = await Promise.all([
          repo.loadSettings(),
          repo.loadCacheEntries(MAX_CACHE_ENTRIES_LOADED),
          repo.loadRecentLogs(MAX_LOGS_LOADED),
        ]);
        set({
          settings: sanitizeSettings(stored ?? {}, DEFAULT_SETTINGS),
          entries,
          logs,
          session: { status: "ready", mode: repo.mode, uid: repo.uid, error: connectError, writesPaused: false },
        });
        if (connectError) toast.warning(connectError);
      } catch (err) {
        set({ session: { status: "error", mode: null, uid: null, error: errorMessage(err), writesPaused: false } });
        return;
      }

      await get().refreshModelCache();
      if (get().settings.autoLoadEmbedder) void get().loadEmbedder();
    },

    refreshModelCache: async () => {
      const shaderF16 = get().hardware?.shaderF16 ?? false;
      const keys = new Set<string>();
      for (const m of GENERATION_MODELS) {
        for (const b of ["webgpu", "wasm"] as Backend[]) keys.add(modelFileKey(m.id, resolveDType(m, b, shaderF16)));
      }
      for (const e of EMBEDDING_MODELS) keys.add(modelFileKey(e.id, e.dtype));
      try {
        const cached = await ai.checkModelCache([...keys]);
        set({ cachedFiles: cached });
      } catch {
        /* cache inspection is best-effort */
      }
    },

    loadEmbedder: async () => {
      const state = get().embedder.status;
      if (state === "ready" || state === "downloading" || state === "loading") return;
      const spec = getEmbeddingModel(get().settings.embeddingModelKey);
      set({ embedder: { ...idleModel(), status: "downloading", device: "wasm", dtype: spec.dtype } });
      try {
        // Embeddings run on WASM: the model is tiny and this keeps the GPU free for generation.
        const res = await ai.loadModel("embedder", "feature-extraction", spec.id, spec.dtype, "wasm");
        set((s) => ({
          embedder: { ...s.embedder, status: "ready", progress: 100, device: res.device, error: null, cached: true },
          cachedFiles: { ...s.cachedFiles, [modelFileKey(spec.id, spec.dtype)]: true },
        }));
      } catch (err) {
        set((s) => ({ embedder: { ...s.embedder, status: "error", error: errorMessage(err) } }));
        toast.error(`Embedding model failed to load: ${errorMessage(err)}`);
      }
    },

    loadGenerator: async (tier) => {
      const current = get().generators[tier];
      const spec = generatorSpec(tier);
      if (current.status === "ready" && current.modelKey === spec.key) return;
      if (current.status === "downloading" || current.status === "loading") return;
      const backend = backendFor();
      try {
        await loadGeneratorOn(tier, backend);
      } catch (err) {
        const kind = err instanceof AIError ? err.kind : "unknown";
        if (kind === "oom") {
          const other: ModelTier = tier === "small" ? "large" : "small";
          if (get().generators[other].status === "ready") {
            toast.warning(`Out of memory. Unloading the ${other} model and retrying.`);
            await get().unloadGenerator(other);
            try {
              await loadGeneratorOn(tier, backend);
              return;
            } catch (retryErr) {
              setGenerator(tier, { status: "error", error: errorMessage(retryErr) });
              throw retryErr;
            }
          }
        }
        if (backend === "webgpu" && kind !== "network") {
          toast.warning("WebGPU failed for this model. Retrying on WASM (CPU), which is slower.");
          try {
            await loadGeneratorOn(tier, "wasm");
            return;
          } catch (wasmErr) {
            setGenerator(tier, { status: "error", error: errorMessage(wasmErr) });
            throw wasmErr;
          }
        }
        setGenerator(tier, { status: "error", error: errorMessage(err) });
        throw err;
      }
    },

    unloadGenerator: async (tier) => {
      try {
        await ai.unloadModel(tier);
      } finally {
        setGenerator(tier, { ...idleModel(), modelKey: null });
      }
    },

    ask: async (rawQuery, opts = {}) => {
      const query = rawQuery.trim();
      if (!query || get().busy) return null;
      const { session } = get();
      if (session.status !== "ready" || !session.uid) {
        toast.error("Still connecting to storage. Try again in a moment.");
        return null;
      }
      if (!limiter.tryConsume()) {
        toast.error(`Rate limit reached. Try again in ${Math.ceil(limiter.msUntilNextToken() / 1000)}s.`);
        return null;
      }

      const turnId = newId();
      const manualTier = opts.manualTier ?? (get().settings.autoRouting ? null : "small");
      const turn: ChatTurn = {
        id: turnId,
        query,
        manualTier,
        status: "running",
        phase: "lookup",
        streamText: "",
        result: null,
        error: null,
        needsDownload: null,
        createdAt: Date.now(),
      };
      const patchTurn = (patch: Partial<ChatTurn>) =>
        set((s) => ({ chat: s.chat.map((t) => (t.id === turnId ? { ...t, ...patch } : t)) }));
      set((s) => ({ chat: [...s.chat, turn], busy: true }));

      if (get().embedder.status === "idle") void get().loadEmbedder();

      const settings = get().settings;
      const embeddingSpec = getEmbeddingModel(settings.embeddingModelKey);

      const waitForEmbedder = async () => {
        while (get().embedder.status === "downloading" || get().embedder.status === "loading") {
          await new Promise((r) => setTimeout(r, 150));
        }
        return get().embedder.status === "ready";
      };

      try {
        const embedderReady = await waitForEmbedder();
        const result = await runQuery(
          {
            query,
            uid: session.uid,
            settings,
            entries: get().entries,
            embeddingModelId: embeddingSpec.id,
            manualTier,
            bypassCache: Boolean(opts.bypassCache),
            onPhase: (phase) => patchTurn({ phase }),
            onToken: (t) => set((s) => ({ chat: s.chat.map((c) => (c.id === turnId ? { ...c, streamText: c.streamText + t } : c)) })),
          },
          {
            now: () => Date.now(),
            clock: () => performance.now(),
            newId,
            embed: embedderReady
              ? async (text) => {
                  const res = await ai.embedTexts([text]);
                  return { vector: res.vectors[0] ?? [], latencyMs: res.latencyMs };
                }
              : null,
            prepareModel: async (tier) => {
              const backend = backendFor();
              const ready = (t: ModelTier) => get().generators[t].status === "ready" && get().generators[t].modelKey === generatorSpec(t).key;
              const available = (t: ModelTier) => ready(t) || isCached(t, backend) || get().settings.autoDownloadModels;
              if (ready(tier)) return { tier, fallbackReason: null };
              if (available(tier)) {
                await get().loadGenerator(tier);
                return { tier, fallbackReason: null };
              }
              if (tier === "large" && !manualTier && available("small")) {
                await get().loadGenerator("small");
                const large = generatorSpec("large");
                return {
                  tier: "small",
                  fallbackReason: `Router chose the large model, but ${large.label} (${large.sizeMB[backend]} MB) is not downloaded. Answered with the small model instead.`,
                };
              }
              throw new NeedsDownloadError(tier, generatorSpec(tier).key);
            },
            generate: async (tier, text, onToken) => {
              const messages = [
                { role: "system" as const, content: SYSTEM_PROMPT },
                { role: "user" as const, content: text },
              ];
              return ai.generateText(tier, messages, get().settings.maxNewTokens[tier], onToken);
            },
          }
        );

        patchTurn({
          status: result.generation?.interrupted ? "cancelled" : "done",
          result,
          phase: "done",
          streamText: result.response,
        });

        set((s) => {
          let entries = s.entries;
          if (result.hitEntry) entries = entries.map((e) => (e.id === result.hitEntry!.id ? result.hitEntry! : e));
          if (result.newEntry) {
            const dup = entries.filter((e) => e.normalizedQuery === result.newEntry!.normalizedQuery).map((e) => e.id);
            entries = [result.newEntry, ...entries.filter((e) => !dup.includes(e.id))];
          }
          return { entries, logs: [result.log, ...s.logs].slice(0, MAX_LOGS_LOADED), logsVersion: s.logsVersion + 1 };
        });

        void persist(async () => {
          const r = repo!;
          await r.addRequestLog(result.log);
          if (result.hitEntry) await r.recordCacheHit(result.hitEntry.id, result.hitEntry.hitCount, result.hitEntry.lastAccessedAt);
          if (result.newEntry) await r.putCacheEntry(result.newEntry);
          const evict = selectEvictions(get().entries, MAX_CACHE_ENTRIES_LOADED, Date.now());
          if (evict.length) {
            await r.deleteCacheEntries(evict);
            set((s) => ({ entries: s.entries.filter((e) => !evict.includes(e.id)) }));
          }
        });
        return result;
      } catch (err) {
        if (err instanceof NeedsDownloadError) {
          patchTurn({ status: "error", error: err.message, needsDownload: { tier: err.tier, modelKey: err.modelKey } });
        } else {
          patchTurn({ status: "error", error: errorMessage(err) });
        }
        return null;
      } finally {
        set({ busy: false });
      }
    },

    regenerate: async (turnId) => {
      const turn = get().chat.find((t) => t.id === turnId);
      if (!turn) return;
      const old = turn.result?.hitEntry ?? turn.result?.newEntry ?? null;
      const result = await get().ask(turn.query, { manualTier: turn.manualTier, bypassCache: true });
      if (result?.newEntry && old && old.id !== result.newEntry.id) {
        set((s) => ({ entries: s.entries.filter((e) => e.id !== old.id) }));
        void persist(() => repo!.deleteCacheEntries([old.id]));
      }
    },

    cancel: () => ai.interruptGeneration(),

    clearChat: () => set({ chat: [] }),

    dismissTurn: (id) => set((s) => ({ chat: s.chat.filter((t) => t.id !== id) })),

    deleteEntry: async (id) => {
      set((s) => ({ entries: s.entries.filter((e) => e.id !== id) }));
      await persist(() => repo!.deleteCacheEntries([id]));
    },

    clearCache: async () => {
      set({ entries: [] });
      await persist(() => repo!.clearCache());
    },

    purgeExpired: async () => {
      const now = Date.now();
      const expired = get().entries.filter((e) => e.expiresAt <= now).map((e) => e.id);
      if (!expired.length) return 0;
      set((s) => ({ entries: s.entries.filter((e) => !expired.includes(e.id)) }));
      await persist(() => repo!.deleteCacheEntries(expired));
      return expired.length;
    },

    updateSettings: (patch) => {
      const prev = get().settings;
      const next = sanitizeSettings({ ...prev, ...patch }, DEFAULT_SETTINGS);
      set({ settings: next });
      if (patch.embeddingModelKey && patch.embeddingModelKey !== prev.embeddingModelKey) {
        set({ embedder: idleModel() });
        void get().loadEmbedder();
      }
      for (const tier of ["small", "large"] as ModelTier[]) {
        const key = tier === "small" ? "smallModelKey" : "largeModelKey";
        const changedModel = patch[key] && patch[key] !== prev[key];
        const changedBackend = patch.preferredBackend && patch.preferredBackend !== prev.preferredBackend;
        if ((changedModel || changedBackend) && get().generators[tier].status === "ready") void get().unloadGenerator(tier);
      }
      if (settingsSaveTimer) clearTimeout(settingsSaveTimer);
      settingsSaveTimer = setTimeout(() => void persist(() => repo!.saveSettings(get().settings)), 700);
    },

    resetSettings: () => get().updateSettings(DEFAULT_SETTINGS),

    resetDemo: async () => {
      set({ entries: [], logs: [], chat: [], logsVersion: get().logsVersion + 1 });
      await persist(async () => {
        await repo!.clearCache();
        await repo!.clearLogs();
      });
    },

    embedQuery: async (text) => {
      if (get().embedder.status !== "ready") return null;
      const res = await ai.embedTexts([text.trim()]);
      return res.vectors[0] ?? null;
    },

    compareSimilarity: async (a, b) => {
      if (get().embedder.status !== "ready") await get().loadEmbedder();
      if (get().embedder.status !== "ready") throw new Error("Embedding model is not available.");
      const res = await ai.embedTexts([a.trim(), b.trim()]);
      const [va, vb] = res.vectors;
      if (!va || !vb) throw new Error("Embedding failed.");
      return { score: cosineSimilarity(va, vb), latencyMs: res.latencyMs };
    },
  };
});

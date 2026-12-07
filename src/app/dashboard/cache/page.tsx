"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { Database, Search, Trash2, Timer, Sparkles, ChevronDown, Eraser, Layers, Flame, HardDrive } from "lucide-react";
import { useAppStore } from "@/store/app-store";
import { useDebounced } from "@/hooks/use-debounced";
import { cosineSimilarity } from "@/lib/similarity";
import { isExpired } from "@/lib/cache/semantic-cache";
import { cn, formatBytes, formatPercent, formatRelative, formatTime } from "@/lib/utils";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { NativeSelect } from "@/components/ui/native-select";
import { EmptyState } from "@/components/empty-state";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { SplitBar } from "@/components/charts/distribution-bars";
import { OUTCOME_COLORS, CHART } from "@/components/charts/chart-theme";
import { SimilarityInspector } from "@/components/cache/similarity-inspector";
import type { CacheEntry } from "@/types";

type Sort = "recent" | "hits" | "similarity" | "expiring";

function EntryRow({ entry, score, threshold, now }: { entry: CacheEntry; score: number | null; threshold: number; now: number }) {
  const [open, setOpen] = useState(false);
  const deleteEntry = useAppStore((s) => s.deleteEntry);
  const expired = isExpired(entry, now);
  const ttlTotal = entry.expiresAt - entry.createdAt;
  const ttlLeft = Math.max(0, entry.expiresAt - now);

  return (
    <motion.div layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }} className={cn("rounded-xl border border-white/[0.05] bg-white/[0.015] transition-colors hover:border-white/[0.09]", expired && "opacity-60")}>
      <div className="flex items-start gap-3 p-3.5">
        <button onClick={() => setOpen((o) => !o)} className="min-w-0 flex-1 text-left" aria-expanded={open}>
          <div className="flex items-start gap-2">
            <ChevronDown className={cn("mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-medium">{entry.originalQuery}</p>
              <p className={cn("mt-1 text-xs text-muted-foreground", !open && "line-clamp-1")}>{entry.response.slice(0, open ? undefined : 200)}</p>
            </div>
          </div>
        </button>
        <div className="hidden shrink-0 flex-col items-end gap-1.5 sm:flex">
          {score !== null && (
            <span
              className={cn(
                "rounded-md border px-1.5 py-0.5 font-mono text-[10px]",
                score >= threshold ? "border-primary/30 bg-primary/10 text-primary" : "border-white/10 text-muted-foreground"
              )}
            >
              sim {formatPercent(score * 100)}
            </span>
          )}
          <span className="font-mono text-[10px] text-muted-foreground">
            {entry.hitCount} hit{entry.hitCount === 1 ? "" : "s"}
          </span>
        </div>
        <Button size="icon-sm" variant="ghost" onClick={() => void deleteEntry(entry.id).then(() => toast.success("Entry invalidated"))} aria-label="Delete entry">
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/[0.04] px-3.5 py-2 font-mono text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: entry.modelTier === "large" ? OUTCOME_COLORS.large : OUTCOME_COLORS.small }} />
          {entry.modelId.split("/").at(-1)} · {entry.backend}
        </span>
        <span>embedding {entry.embedding.length}-d ✓</span>
        <span>created {formatTime(entry.createdAt)}</span>
        <span className="flex items-center gap-1.5">
          {expired ? "expired" : `expires ${formatRelative(entry.expiresAt, now)}`}
          <span className="inline-block h-1 w-12 overflow-hidden rounded-full bg-white/[0.06]">
            <span className="block h-full bg-primary/60" style={{ width: `${ttlTotal ? (ttlLeft / ttlTotal) * 100 : 0}%` }} />
          </span>
        </span>
        {entry.hitCount > 0 && <span>last hit {formatRelative(entry.lastAccessedAt, now)}</span>}
      </div>
    </motion.div>
  );
}

export default function CachePage() {
  const entries = useAppStore((s) => s.entries);
  const threshold = useAppStore((s) => s.settings.similarityThreshold);
  const ttl = useAppStore((s) => s.settings.cacheTtlMinutes);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const clearCache = useAppStore((s) => s.clearCache);
  const purgeExpired = useAppStore((s) => s.purgeExpired);
  const embedQuery = useAppStore((s) => s.embedQuery);
  const embedderReady = useAppStore((s) => s.embedder.status === "ready");

  const [search, setSearch] = useState("");
  const [semantic, setSemantic] = useState(true);
  const [tier, setTier] = useState<"all" | "small" | "large">("all");
  const [status, setStatus] = useState<"all" | "live" | "expired">("all");
  const [sort, setSort] = useState<Sort>("recent");
  const [queryVec, setQueryVec] = useState<number[] | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const debounced = useDebounced(search, 350);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!semantic || !debounced.trim() || !embedderReady) {
      setQueryVec(null);
      return;
    }
    embedQuery(debounced).then((v) => !cancelled && setQueryVec(v)).catch(() => !cancelled && setQueryVec(null));
    return () => {
      cancelled = true;
    };
  }, [debounced, semantic, embedderReady, embedQuery]);

  useEffect(() => {
    if (queryVec) setSort("similarity");
  }, [queryVec]);

  const health = useMemo(() => {
    const live = entries.filter((e) => !isExpired(e, now));
    const bytes = new Blob([JSON.stringify(entries)]).size;
    return {
      live: live.length,
      expired: entries.length - live.length,
      hot: live.filter((e) => e.hitCount > 0).length,
      cold: live.filter((e) => e.hitCount === 0).length,
      hits: entries.reduce((s, e) => s + e.hitCount, 0),
      bytes,
    };
  }, [entries, now]);

  const rows = useMemo(() => {
    const text = debounced.trim().toLowerCase();
    let list = entries.map((e) => ({
      entry: e,
      score: queryVec && e.embedding.length === queryVec.length ? cosineSimilarity(queryVec, e.embedding) : null,
    }));
    if (text && !queryVec) list = list.filter((r) => r.entry.originalQuery.toLowerCase().includes(text) || r.entry.response.toLowerCase().includes(text));
    if (tier !== "all") list = list.filter((r) => r.entry.modelTier === tier);
    if (status !== "all") list = list.filter((r) => (status === "expired") === isExpired(r.entry, now));
    const sorters: Record<Sort, (a: (typeof list)[0], b: (typeof list)[0]) => number> = {
      recent: (a, b) => b.entry.createdAt - a.entry.createdAt,
      hits: (a, b) => b.entry.hitCount - a.entry.hitCount,
      similarity: (a, b) => (b.score ?? -1) - (a.score ?? -1),
      expiring: (a, b) => a.entry.expiresAt - b.entry.expiresAt,
    };
    return list.sort(sorters[sort]);
  }, [entries, debounced, queryVec, tier, status, sort, now]);

  return (
    <div>
      <PageHeader
        eyebrow="semantic cache"
        title="Cache explorer"
        description="Every entry stores the original query, its 384-dimensional embedding and the generated answer. Lookups compare embeddings, not strings."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                const n = await purgeExpired();
                toast.success(n ? `Purged ${n} expired entr${n === 1 ? "y" : "ies"}` : "No expired entries");
              }}
            >
              <Eraser className="h-3.5 w-3.5" /> Purge expired
            </Button>
            <ConfirmDialog
              title="Clear the entire cache?"
              description="All cached answers and embeddings for your user will be deleted. Request history is kept."
              confirmLabel="Clear cache"
              onConfirm={async () => {
                await clearCache();
                toast.success("Cache cleared");
              }}
              trigger={
                <Button variant="destructive" size="sm" disabled={!entries.length}>
                  <Trash2 className="h-3.5 w-3.5" /> Clear all
                </Button>
              }
            />
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              { icon: Layers, label: "Live entries", value: health.live },
              { icon: Timer, label: "Expired", value: health.expired },
              { icon: Flame, label: "Total hits served", value: health.hits },
              { icon: HardDrive, label: "Cache size", value: formatBytes(health.bytes) },
            ].map((s) => (
              <div key={s.label} className="surface p-4">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <s.icon className="h-3.5 w-3.5 text-primary" /> {s.label}
                </p>
                <p className="mt-2 font-mono text-2xl tabular-nums">{s.value}</p>
              </div>
            ))}
          </div>

          <Card>
            <CardContent className="space-y-4 p-4">
              <div className="flex flex-col gap-3 2xl:flex-row">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={semantic ? "Semantic search: type a question to rank entries by similarity…" : "Filter by text…"}
                    className="pl-9"
                    maxLength={500}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setSemantic((s) => !s)}
                    className={cn(
                      "flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs transition-colors",
                      semantic ? "border-primary/30 bg-primary/10 text-primary" : "border-white/10 text-muted-foreground"
                    )}
                    title={embedderReady ? "" : "Embedding model not loaded"}
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Semantic
                  </button>
                  <NativeSelect value={tier} onChange={(e) => setTier(e.target.value as typeof tier)} className="w-[120px]" aria-label="Model filter">
                    <option value="all">All models</option>
                    <option value="small">Small</option>
                    <option value="large">Large</option>
                  </NativeSelect>
                  <NativeSelect value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="w-[110px]" aria-label="Status filter">
                    <option value="all">All status</option>
                    <option value="live">Live</option>
                    <option value="expired">Expired</option>
                  </NativeSelect>
                  <NativeSelect value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="w-[130px]" aria-label="Sort">
                    <option value="recent">Newest</option>
                    <option value="hits">Most hits</option>
                    <option value="similarity">Similarity</option>
                    <option value="expiring">Expiring soon</option>
                  </NativeSelect>
                </div>
              </div>
              {semantic && search && !embedderReady && (
                <p className="text-xs text-warning">Embedding model not loaded yet, so semantic ranking is unavailable. Falling back to text filter.</p>
              )}

              {entries.length === 0 ? (
                <EmptyState
                  icon={Database}
                  title="The cache is empty"
                  description="The first time you ask a question it's a cache miss: the model generates an answer, which is stored here with its embedding. Ask it again (or something similar) to get a hit."
                />
              ) : rows.length === 0 ? (
                <EmptyState icon={Search} title="No entries match" description="Try a different search or clear the filters." />
              ) : (
                <div className="space-y-2">
                  <AnimatePresence initial={false}>
                    {rows.map((r) => (
                      <EntryRow key={r.entry.id} entry={r.entry} score={r.score} threshold={threshold} now={now} />
                    ))}
                  </AnimatePresence>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Cache health</CardTitle>
              <CardDescription>Hot entries have served at least one hit.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <SplitBar
                items={[
                  { key: "hot", label: "Hot", value: health.hot, color: OUTCOME_COLORS.cache },
                  { key: "cold", label: "Cold", value: health.cold, color: CHART.neutral },
                  { key: "expired", label: "Expired", value: health.expired, color: "#3a4253" },
                ]}
              />
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="eyebrow">Similarity threshold</p>
                  <span className="font-mono text-xs text-primary">{threshold.toFixed(2)}</span>
                </div>
                <Slider min={0.5} max={0.99} step={0.01} value={[threshold]} onValueChange={(v) => updateSettings({ similarityThreshold: v[0] ?? threshold })} aria-label="Similarity threshold" />
              </div>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="eyebrow">TTL for new entries</p>
                  <span className="font-mono text-xs text-primary">{ttl >= 60 ? `${(ttl / 60).toFixed(ttl % 60 ? 1 : 0)}h` : `${ttl}m`}</span>
                </div>
                <Slider min={1} max={7 * 24 * 60} step={ttl < 120 ? 1 : 30} value={[ttl]} onValueChange={(v) => updateSettings({ cacheTtlMinutes: v[0] ?? ttl })} aria-label="Cache TTL" />
              </div>
            </CardContent>
          </Card>
          <SimilarityInspector />
        </div>
      </div>
    </div>
  );
}

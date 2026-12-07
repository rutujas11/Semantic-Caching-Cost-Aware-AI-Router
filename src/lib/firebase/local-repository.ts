import type { CacheEntry, RequestLog, UserSettings } from "@/types";
import type { DataRepository, LogPage } from "./repository";
import { validateCacheEntry, validateRequestLog } from "./validators";

const DB_NAME = "cachewise-local";
const STORES = ["cacheEntries", "requestLogs", "settings"] as const;
type StoreName = (typeof STORES)[number];
const LOCAL_UID_KEY = "cachewise:local-uid";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      for (const name of STORES) {
        if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB unavailable"));
  });
}

function tx<T>(db: IDBDatabase, store: StoreName, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void) {
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = run(t.objectStore(store));
    t.oncomplete = () => resolve(req ? req.result : (undefined as T));
    t.onerror = () => reject(t.error);
  });
}

/** Browser-only fallback used when Firebase env vars are not configured. Data never leaves the device. */
export class LocalRepository implements DataRepository {
  readonly mode = "local" as const;

  private constructor(readonly uid: string, private readonly db: IDBDatabase) {}

  static async connect(): Promise<LocalRepository> {
    let uid = localStorage.getItem(LOCAL_UID_KEY);
    if (!uid) {
      uid = `local-${crypto.randomUUID()}`;
      localStorage.setItem(LOCAL_UID_KEY, uid);
    }
    return new LocalRepository(uid, await openDb());
  }

  private all<T>(store: StoreName) {
    return tx<T[]>(this.db, store, "readonly", (s) => s.getAll() as IDBRequest<T[]>);
  }

  async loadSettings(): Promise<Partial<UserSettings> | null> {
    const row = await tx<{ id: string; value: UserSettings } | undefined>(this.db, "settings", "readonly", (s) => s.get("default"));
    return row?.value ?? null;
  }

  async saveSettings(settings: UserSettings): Promise<void> {
    await tx(this.db, "settings", "readwrite", (s) => void s.put({ id: "default", value: settings }));
  }

  async loadCacheEntries(max: number): Promise<CacheEntry[]> {
    const rows = await this.all<CacheEntry>("cacheEntries");
    return rows.filter((r) => r.ownerUid === this.uid).sort((a, b) => b.lastAccessedAt - a.lastAccessedAt).slice(0, max);
  }

  async putCacheEntry(entry: CacheEntry): Promise<void> {
    validateCacheEntry(entry, this.uid);
    await tx(this.db, "cacheEntries", "readwrite", (s) => void s.put(entry));
  }

  async recordCacheHit(id: string, hitCount: number, lastAccessedAt: number): Promise<void> {
    const row = await tx<CacheEntry | undefined>(this.db, "cacheEntries", "readonly", (s) => s.get(id));
    if (!row) return;
    await tx(this.db, "cacheEntries", "readwrite", (s) => void s.put({ ...row, hitCount, lastAccessedAt }));
  }

  async deleteCacheEntries(ids: string[]): Promise<void> {
    await tx(this.db, "cacheEntries", "readwrite", (s) => ids.forEach((id) => s.delete(id)));
  }

  async clearCache(): Promise<void> {
    await tx(this.db, "cacheEntries", "readwrite", (s) => void s.clear());
  }

  async clearLogs(): Promise<void> {
    await tx(this.db, "requestLogs", "readwrite", (s) => void s.clear());
  }

  async addRequestLog(log: RequestLog): Promise<void> {
    validateRequestLog(log, this.uid);
    await tx(this.db, "requestLogs", "readwrite", (s) => void s.put(log));
  }

  private async sortedLogs() {
    const rows = await this.all<RequestLog>("requestLogs");
    return rows.filter((r) => r.ownerUid === this.uid).sort((a, b) => b.createdAt - a.createdAt);
  }

  async loadRecentLogs(max: number): Promise<RequestLog[]> {
    return (await this.sortedLogs()).slice(0, max);
  }

  async listRequestLogs(pageSize: number, cursor: unknown | null): Promise<LogPage> {
    const offset = typeof cursor === "number" ? cursor : 0;
    const all = await this.sortedLogs();
    const logs = all.slice(offset, offset + pageSize);
    const next = offset + pageSize;
    return { logs, cursor: next < all.length ? next : null };
  }
}

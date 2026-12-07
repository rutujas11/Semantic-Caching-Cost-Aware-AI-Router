import type { CacheEntry, RequestLog, UserSettings } from "@/types";

export type StorageMode = "firestore" | "local";

export interface LogPage {
  logs: RequestLog[];
  cursor: unknown | null;
}

export interface DataRepository {
  readonly mode: StorageMode;
  readonly uid: string;
  loadSettings(): Promise<Partial<UserSettings> | null>;
  saveSettings(settings: UserSettings): Promise<void>;
  loadCacheEntries(max: number): Promise<CacheEntry[]>;
  putCacheEntry(entry: CacheEntry): Promise<void>;
  recordCacheHit(id: string, hitCount: number, lastAccessedAt: number): Promise<void>;
  deleteCacheEntries(ids: string[]): Promise<void>;
  clearCache(): Promise<void>;
  addRequestLog(log: RequestLog): Promise<void>;
  loadRecentLogs(max: number): Promise<RequestLog[]>;
  listRequestLogs(pageSize: number, cursor: unknown | null): Promise<LogPage>;
  clearLogs(): Promise<void>;
}

export class QuotaExceededError extends Error {
  constructor() {
    super("Firestore quota exceeded for today. Writes are paused; results still work in this session.");
    this.name = "QuotaExceededError";
  }
}

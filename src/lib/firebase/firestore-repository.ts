import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { getAuth, onAuthStateChanged, signInAnonymously, type User } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  limit,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  setDoc,
  startAfter,
  updateDoc,
  writeBatch,
  type Firestore,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import type { CacheEntry, RequestLog, UserSettings } from "@/types";
import { firebaseConfig } from "./config";
import { QuotaExceededError, type DataRepository, type LogPage } from "./repository";
import { validateCacheEntry, validateRequestLog } from "./validators";

let app: FirebaseApp | null = null;
let db: Firestore | null = null;

function getFirebase() {
  if (!app) {
    app = getApps()[0] ?? initializeApp(firebaseConfig);
    try {
      // IndexedDB-backed offline cache reduces repeated reads across reloads.
      db = initializeFirestore(app, {
        ignoreUndefinedProperties: true,
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      });
    } catch {
      db = initializeFirestore(app, { ignoreUndefinedProperties: true });
    }
  }
  return { app, db: db as Firestore };
}

async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "resource-exhausted") throw new QuotaExceededError();
    if (code === "permission-denied") {
      throw new Error("Firestore denied the request. Check that firestore.rules are deployed for this project.");
    }
    throw err;
  }
}

export async function signInAnonymouslyOnce(): Promise<User> {
  const { app } = getFirebase();
  const auth = getAuth(app);
  const existing = await new Promise<User | null>((resolve) => {
    const unsub = onAuthStateChanged(auth, (user) => {
      unsub();
      resolve(user);
    });
  });
  if (existing) return existing;
  try {
    const cred = await signInAnonymously(auth);
    return cred.user;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "auth/operation-not-allowed" || code === "auth/admin-restricted-operation") {
      throw new Error("Anonymous sign-in is disabled. Enable it in Firebase Console → Authentication → Sign-in method.");
    }
    throw err;
  }
}

const BATCH_LIMIT = 450;

export class FirestoreRepository implements DataRepository {
  readonly mode = "firestore" as const;
  private readonly db: Firestore;

  private constructor(readonly uid: string) {
    this.db = getFirebase().db;
  }

  static async connect(): Promise<FirestoreRepository> {
    const user = await signInAnonymouslyOnce();
    const repo = new FirestoreRepository(user.uid);
    await guard(() =>
      setDoc(doc(repo.db, "users", user.uid), { uid: user.uid, lastSeenAt: Date.now() }, { merge: true })
    );
    const snap = await guard(() => getDoc(doc(repo.db, "users", user.uid)));
    if (!snap.data()?.createdAt) {
      await guard(() =>
        setDoc(doc(repo.db, "users", user.uid), { createdAt: Date.now(), preferences: {} }, { merge: true })
      );
    }
    return repo;
  }

  private col(name: "cacheEntries" | "requestLogs") {
    return collection(this.db, "users", this.uid, name);
  }

  async loadSettings(): Promise<Partial<UserSettings> | null> {
    const snap = await guard(() => getDoc(doc(this.db, "users", this.uid, "userSettings", "default")));
    if (!snap.exists()) return null;
    const { ownerUid: _owner, updatedAt: _updated, ...settings } = snap.data();
    return settings as Partial<UserSettings>;
  }

  async saveSettings(settings: UserSettings): Promise<void> {
    await guard(() =>
      setDoc(doc(this.db, "users", this.uid, "userSettings", "default"), {
        ...settings,
        ownerUid: this.uid,
        updatedAt: Date.now(),
      })
    );
  }

  async loadCacheEntries(max: number): Promise<CacheEntry[]> {
    const snap = await guard(() => getDocs(query(this.col("cacheEntries"), orderBy("lastAccessedAt", "desc"), limit(max))));
    return snap.docs.map((d) => ({ ...(d.data() as CacheEntry), id: d.id }));
  }

  async putCacheEntry(entry: CacheEntry): Promise<void> {
    validateCacheEntry(entry, this.uid);
    const { id, ...data } = entry;
    await guard(() => setDoc(doc(this.col("cacheEntries"), id), data));
  }

  async recordCacheHit(id: string, hitCount: number, lastAccessedAt: number): Promise<void> {
    await guard(() => updateDoc(doc(this.col("cacheEntries"), id), { hitCount, lastAccessedAt }));
  }

  async deleteCacheEntries(ids: string[]): Promise<void> {
    for (let i = 0; i < ids.length; i += BATCH_LIMIT) {
      const batch = writeBatch(this.db);
      ids.slice(i, i + BATCH_LIMIT).forEach((id) => batch.delete(doc(this.col("cacheEntries"), id)));
      await guard(() => batch.commit());
    }
  }

  private async deleteAll(name: "cacheEntries" | "requestLogs") {
    for (;;) {
      const snap = await guard(() => getDocs(query(this.col(name), limit(BATCH_LIMIT))));
      if (snap.empty) return;
      const batch = writeBatch(this.db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await guard(() => batch.commit());
    }
  }

  clearCache(): Promise<void> {
    return this.deleteAll("cacheEntries");
  }

  clearLogs(): Promise<void> {
    return this.deleteAll("requestLogs");
  }

  async addRequestLog(log: RequestLog): Promise<void> {
    validateRequestLog(log, this.uid);
    const { id, ...data } = log;
    await guard(() => setDoc(doc(this.col("requestLogs"), id), data));
  }

  async loadRecentLogs(max: number): Promise<RequestLog[]> {
    const snap = await guard(() => getDocs(query(this.col("requestLogs"), orderBy("createdAt", "desc"), limit(max))));
    return snap.docs.map((d) => ({ ...(d.data() as RequestLog), id: d.id }));
  }

  async listRequestLogs(pageSize: number, cursor: unknown | null): Promise<LogPage> {
    const base = [orderBy("createdAt", "desc"), limit(pageSize)] as const;
    const q = cursor
      ? query(this.col("requestLogs"), orderBy("createdAt", "desc"), startAfter(cursor as QueryDocumentSnapshot), limit(pageSize))
      : query(this.col("requestLogs"), ...base);
    const snap = await guard(() => getDocs(q));
    const logs = snap.docs.map((d) => ({ ...(d.data() as RequestLog), id: d.id }));
    return { logs, cursor: snap.docs.length === pageSize ? snap.docs[snap.docs.length - 1] : null };
  }
}

// Keep the existing database key and value field readable by earlier versions.
export type Draft = { value: string; palette: string; size: number; spacing: number };
export type StoredDraft = Draft & { updatedAt: number };
const STORE = "drafts";
const KEY = "current";
const RECOVERY = "qiuqiu-wechat-editor:recovery";
let lastStamp = 0;
let writes = Promise.resolve();

function normalize(raw: unknown): StoredDraft | undefined {
  if (!raw || typeof raw !== "object" || !("value" in raw) || typeof raw.value !== "string") return;
  const record = raw as Record<string, unknown>;
  return {
    value: raw.value,
    palette: ["sky", "qiuqiu", "style2", "siji"].includes(String(record.palette)) ? String(record.palette) : "qiuqiu",
    size: [15, 16, 17, 18].includes(Number(record.size)) ? Number(record.size) : 17,
    spacing: [1.6, 1.8, 2].includes(Number(record.spacing)) ? Number(record.spacing) : 1.8,
    updatedAt: typeof record.updatedAt === "number" && Number.isFinite(record.updatedAt) ? record.updatedAt : 0,
  };
}

function recovery(): StoredDraft | undefined {
  try { return normalize(JSON.parse(localStorage.getItem(RECOVERY) || "null")); }
  catch { return; }
}

/** Synchronous recovery copy, including the edits still inside the save delay. */
export function rememberDraft(draft: Draft): StoredDraft {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  const snapshot = { ...draft, updatedAt: lastStamp };
  try { localStorage.setItem(RECOVERY, JSON.stringify(snapshot)); }
  catch { /* IndexedDB may still be available when localStorage is full or blocked. */ }
  return snapshot;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("qiuqiu-wechat-editor", 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadDraft(): Promise<Draft | undefined> {
  const backup = recovery();
  try {
    const db = await openDb();
    try {
      const raw = await new Promise<unknown>((resolve, reject) => {
        const req = db.transaction(STORE).objectStore(STORE).get(KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const stored = normalize(raw);
      const latest = backup && (!stored || backup.updatedAt >= stored.updatedAt) ? backup : stored;
      if (!latest && raw !== undefined) throw new Error("草稿记录无法读取，请导出保留当前内容");
      if (latest) lastStamp = Math.max(lastStamp, latest.updatedAt);
      return latest;
    } finally { db.close(); }
  } catch (error) {
    if (backup) { lastStamp = Math.max(lastStamp, backup.updatedAt); return backup; }
    throw error;
  }
}

export function saveDraft(draft: Draft & { updatedAt?: number }): Promise<void> {
  const snapshot = { ...draft, updatedAt: draft.updatedAt ?? Date.now() };
  // Preserve the call order even if database connections open at different speeds.
  const write = writes.then(async () => {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        tx.onerror = () => reject(tx.error);
        tx.objectStore(STORE).put({ id: KEY, ...snapshot }, KEY);
      });
    } finally { db.close(); }
  });
  writes = write.catch(() => {});
  return write;
}

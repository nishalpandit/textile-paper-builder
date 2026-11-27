export type WorkspaceSnapshot = { version: 1; values: Record<string, string> };
export type SyncState = {
  enabled: boolean; revision: number; fingerprint: string;
  baseSnapshot?: WorkspaceSnapshot;
  recoveries: { createdAt: string; snapshot: WorkspaceSnapshot; protected?: boolean }[];
};
const dbName = "textile-team-sync-state-v1";
async function openDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("states");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new Error("Could not open local sync storage. Check your browser storage."));
    req.onblocked = () => reject(new Error("Close other windows of the app and try syncing again."));
  });
}
export async function readSyncState(key: string): Promise<SyncState | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("states", "readonly");
    const req = tx.objectStore("states").get(key);
    let value: SyncState | undefined;
    req.onsuccess = () => { value = req.result as SyncState | undefined; };
    tx.oncomplete = () => { db.close(); resolve(value); };
    tx.onerror = () => { db.close(); reject(new Error("Could not read the local sync state.")); };
  });
}
export async function writeSyncState(key: string, state: SyncState) {
  const db = await openDb();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("states", "readwrite");
    tx.objectStore("states").put(state, key);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = tx.onabort = () => { db.close(); reject(new Error("Could not save the local recovery copy. Free up storage space. No online copy was changed.")); };
  });
}

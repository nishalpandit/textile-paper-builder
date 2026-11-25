export type LoomRecovery = { id: string; createdAt: string; content: string; label: string };
export type LoomSyncState = {
  version: 1; baseRevision: number | null; baseContent: string | null;
  paused: boolean; recoveries: LoomRecovery[];
};
export const emptyLoomSyncState = (): LoomSyncState => ({ version: 1, baseRevision: null, baseContent: null, paused: false, recoveries: [] });
export function loomSyncStore(key: string) {
  async function open() {
    return new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("textile-company-loom-sync-v1", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("states");
      request.onsuccess = () => resolve(request.result);
      request.onerror = request.onblocked = () => reject(new Error("Cannot open local Loom Shed recovery storage. Local editing still works; online sync is stopped."));
    });
  }
  return {
    async read(): Promise<LoomSyncState | null> {
      const db = await open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction("states", "readonly"), request = tx.objectStore("states").get(key);
        tx.oncomplete = () => { db.close(); resolve(request.result ?? null); };
        tx.onerror = tx.onabort = () => { db.close(); reject(new Error("Could not read Loom Shed recovery storage.")); };
      });
    },
    async write(state: LoomSyncState) {
      const db = await open();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction("states", "readwrite");
        tx.objectStore("states").put(state, key);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = tx.onabort = () => { db.close(); reject(new Error("Could not save a recovery copy. Free up disk space. No copy has been replaced.")); };
      });
    },
  };
}

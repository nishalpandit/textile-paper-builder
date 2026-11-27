import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { getYarnCatalogue, saveYarnCatalogue, type TeamIdentity } from "@workspace/api-client-react";
import { OfflineDocumentSyncEngine } from "../loom-shed/loom-sync-engine";
import { loomSyncStore } from "../loom-shed/loom-sync-store";
import type { LoomSyncView } from "../loom-shed/loom-sync-context";
import { parseYarnLibrary, normalizeYarnAttributes, type LibraryYarn } from "../yarn-library-store";
import { setCompanyYarns } from "../team-runtime";
import { canReceiveModule } from "../sync-drafts";

const canonical = (raw: string) => JSON.stringify(parseYarnLibrary(raw).map(yarn => ({
  id: yarn.id, name: yarn.name, denier: yarn.denier, rate: yarn.rate, gstPercent: yarn.gstPercent,
  transportation: yarn.transportation ?? null, ...normalizeYarnAttributes(yarn),
})));
type YarnSync = {
  yarns: LibraryYarn[] | null; view: LoomSyncView | null; engine: OfflineDocumentSyncEngine | null;
  hasDocument: boolean;
  change: (yarns: LibraryYarn[]) => string | null;
};
const Context = createContext<YarnSync | null>(null);
export const useYarnSync = () => useContext(Context);

export default function YarnSyncProvider({ identity, children }: { identity: TeamIdentity; children: ReactNode }) {
  const [yarns, setYarns] = useState<LibraryYarn[] | null>(null);
  const [view, setView] = useState<LoomSyncView | null>(null);
  const [ready, setReady] = useState(false);
  const [hasDocument, setHasDocument] = useState(false);
  const engineRef = useRef<OfflineDocumentSyncEngine | null>(null);
  const storageKey = `textile-company-yarn-document:${identity.ownerId}:${identity.id}`;
  const alive = useRef(false);
  const read = () => {
    const raw = localStorage.getItem(storageKey);
    return raw === null ? [] : parseYarnLibrary(raw);
  };
  useEffect(() => {
    let disposed = false;
    alive.current = true;
    const options = () => ({ headers: { "X-Textile-Team": identity.ownerId }, signal: AbortSignal.timeout(15000), cache: "no-store" as const });
    const refresh = () => {
      const current = read(); setYarns(current);
      const exists = localStorage.getItem(storageKey) !== null;
      setHasDocument(exists);
      if (exists) setCompanyYarns(identity.ownerId, current);
    };
    const storage = {
      getItem: () => localStorage.getItem(storageKey),
      setItem: (_key: string, raw: string) => localStorage.setItem(storageKey, canonical(raw)),
    };
    const get = async () => {
      if (!navigator.onLine) throw Object.assign(new Error("Offline. The saved Yarn Library is available on this PC."), { status: 0 });
      const catalogue = await getYarnCatalogue(options());
      return { revision: catalogue.revision, content: catalogue.revision ? canonical(JSON.stringify(catalogue.yarns)) : null, updatedAt: null };
    };
    const engine = identity.role !== "admin" && identity.role !== "yarn_manager" ? null : new OfflineDocumentSyncEngine({
      document: { key: "yarn-library", empty: "[]", label: "Yarn Library", canonical, count: raw => parseYarnLibrary(raw).length },
      storage, store: loomSyncStore(`yarn-library:${identity.ownerId}:${identity.id}`),
      get,
      put: async (content, expectedRevision) => {
        if (!navigator.onLine) throw Object.assign(new Error("Offline. Yarn changes are saved on this PC and will upload when you reconnect."), { status: 0 });
        const saved = await saveYarnCatalogue({ expectedRevision, yarns: JSON.parse(content) }, options());
        return { revision: saved.revision, content: canonical(JSON.stringify(saved.yarns)), updatedAt: null };
      },
      isCurrent: () => !disposed,
      canApply: () => canReceiveModule("yarn-library"),
      onApply: refresh,
      onView: state => { if (!disposed) { setView(state); try { refresh(); } catch { /* The engine exposes the malformed-document error. */ } } },
    });
    engineRef.current = engine;
    const readonlyView = (status: LoomSyncView["status"], message: string, revision?: number) => {
      let count = 0;
      try { count = read().length; } catch { /* Report the unavailable cache in the status, never replace it. */ }
      setView(previous => ({
        status, message, busy: false, revision: revision ?? previous?.revision ?? 0,
        updatedAt: null, localMachines: count, onlineMachines: status === "synced" ? count : null,
        paused: false, recoveries: [],
      }));
    };
    const run = async () => {
      if (engine) { await engine.run(); return; }
      // Designers receive a complete, read-only company catalogue for paper
      // entry; they never obtain Yarn Library write or stock-management rights.
      try {
        const head = await get();
        if (disposed) return;
        if (head.content === null && localStorage.getItem(storageKey) !== null && read().length) {
          throw new Error("The company library history changed. The last saved library on this PC was kept.");
        }
        if (head.content !== null) storage.setItem("yarn-library", head.content);
        refresh();
        readonlyView("synced", head.content === null
          ? "Your admin has not saved a company Yarn Library yet."
          : "The complete company Yarn Library is available read-only on this PC.", head.revision);
      } catch (error) {
        if (!disposed) {
          let cached = false;
          try { refresh(); cached = localStorage.getItem(storageKey) !== null; } catch { setYarns(null); }
          readonlyView(navigator.onLine ? "error" : "offline",
            `Yarn Library could not be refreshed. ${error instanceof Error ? error.message : "Try again when connected."} ${cached
              ? "The last saved copy is still available." : "No company library has been cached on this PC yet."}`);
        }
      }
    };
    try { refresh(); } catch { setYarns(null); }
    void run().finally(() => { if (!disposed) setReady(true); });
    const live = new EventSource("/api/team/updates/yarn-library/events");
    live.onmessage = () => { if (!disposed) void run(); };
    const otherWindow = (event: StorageEvent) => {
      if (event.key !== storageKey && event.key !== null) return;
      engine?.notifyLocal(); void run();
    };
    const online = () => { void run(); };
    const timer = setInterval(online, 15000);
    window.addEventListener("online", online);
    window.addEventListener("focus", online);
    window.addEventListener("storage", otherWindow);
    return () => {
      disposed = true; alive.current = false; engine?.stop(); clearInterval(timer);
      live.close();
      window.removeEventListener("online", online);
      window.removeEventListener("focus", online);
      window.removeEventListener("storage", otherWindow);
    };
    // Account/workspace wrappers are keyed by the verified identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity.id, identity.ownerId, identity.role]);
  const change = (next: LibraryYarn[]) => {
    if (!alive.current || (identity.role !== "admin" && identity.role !== "yarn_manager")) return "Only the company admin or Yarn Manager can change this library.";
    try {
      const raw = canonical(JSON.stringify(next));
      localStorage.setItem(storageKey, raw);
      const library = parseYarnLibrary(raw);
      setHasDocument(true);
      setYarns(library); setCompanyYarns(identity.ownerId, library);
      engineRef.current?.notifyLocal();
      void engineRef.current?.run();
      return null;
    } catch (error) { return error instanceof Error ? error.message : "Yarn changes could not be saved on this PC."; }
  };
  return <Context.Provider value={{ yarns, view, hasDocument, engine: engineRef.current, change }}>{ready ? children : <p role="status">Opening your company Yarn Library…</p>}</Context.Provider>;
}

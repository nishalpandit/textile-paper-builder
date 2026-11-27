import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { getCompanyModule, saveCompanyModule } from "@workspace/api-client-react";
import { bindAccountStorage } from "../account-storage";
import { OfflineDocumentSyncEngine } from "../loom-shed/loom-sync-engine";
import { loomSyncStore } from "../loom-shed/loom-sync-store";
import type { LoomSyncView } from "../loom-shed/loom-sync-context";
import { getTeamContext } from "../team-runtime";
import { canReceiveModule } from "../sync-drafts";
import { canonicalModule, emptyModule, moduleCount, moduleKey, moduleLabel, moduleStorage, type CompanyModule } from "./module-document";

type ModuleControl = { view: LoomSyncView; engine: OfflineDocumentSyncEngine };
const Context = createContext<Partial<Record<CompanyModule, ModuleControl>>>({});
export const useCompanySync = () => useContext(Context);
export default function CompanySyncProvider({ ownerId, children, onApply }: { ownerId: string; children: ReactNode; onApply: (moduleId: CompanyModule) => void }) {
  const [controls, setControls] = useState<Partial<Record<CompanyModule, ModuleControl>>>({});
  const [ready, setReady] = useState(false);
  const applyRef = useRef(onApply); applyRef.current = onApply;
  useEffect(() => {
    const bound = bindAccountStorage(), context = getTeamContext();
    let disposed = false;
    const engines = new Map<CompanyModule, OfflineDocumentSyncEngine>();
    const timers = new Map<CompanyModule, ReturnType<typeof setTimeout>>();
    const live = new Map<CompanyModule, EventSource>();
    for (const moduleId of ["matching", "costing"] as const) {
      if (context && context.role !== "admin" && !(context.role === "matching_manager" && moduleId === "matching")) continue;
      const request = async (method: "GET" | "PUT", content?: string, expectedRevision?: number) => {
        if (!navigator.onLine) throw Object.assign(new Error("Offline. Changes stay on this PC until you reconnect."), { status: 0 });
        if (window.textileAccount) {
          if (!window.textileAccount.companyModuleSync) throw new Error("This installed version needs an update before company module sync is available. Local work is safe.");
          const result = await window.textileAccount.companyModuleSync(moduleId, method, method === "PUT" ? { content: content!, expectedRevision: expectedRevision! } : undefined);
          if (!result.copy) throw Object.assign(new Error(result.error ?? "Desktop module sync failed."), { status: result.status, code: result.code });
          return result.copy;
        }
        const options = { headers: { "X-Textile-Team": ownerId }, signal: AbortSignal.timeout(15000), cache: "no-store" as const };
        return method === "GET" ? getCompanyModule(moduleId, options) : saveCompanyModule(moduleId, { content: content!, expectedRevision: expectedRevision! }, options);
      };
      const engine = new OfflineDocumentSyncEngine({
        document: { key: moduleId, empty: emptyModule, label: moduleLabel[moduleId], canonical: raw => canonicalModule(moduleId, raw), count: moduleCount },
        storage: moduleStorage(moduleId, bound), store: loomSyncStore(`module:${ownerId}:${moduleId}:${bound.scope}`),
        get: () => request("GET"), put: (content, revision) => request("PUT", content, revision),
        isCurrent: () => !disposed && bound.isCurrent() && getTeamContext() === context,
        canApply: () => canReceiveModule(moduleId),
        onApply: () => applyRef.current(moduleId),
        onView: view => { if (!disposed) setControls(previous => ({ ...previous, [moduleId]: { view, engine } })); },
      });
      engines.set(moduleId, engine);
      if (!window.textileAccount) {
        const events = new EventSource(`/api/team/updates/${moduleId}/events`);
        events.onmessage = () => { if (!disposed) void engine.run(); };
        live.set(moduleId, events);
      }
    }
    const run = () => { for (const engine of engines.values()) void engine.run(); };
    const changed = (event: Event) => {
      const detail = (event as CustomEvent<{ key: string; scope: string }>).detail;
      if (detail && detail.scope !== bound.scope) return;
      for (const [moduleId, engine] of engines) {
        const key = event instanceof StorageEvent ? event.key : detail?.key;
        if (key && !moduleKey(moduleId, key)) continue;
        engine.notifyLocal(); clearTimeout(timers.get(moduleId));
        timers.set(moduleId, setTimeout(() => void engine.run(), 900));
      }
    };
    // Receive a new PC's online copies before mounting editors that create
    // default layout keys. Those defaults must not masquerade as old user work.
    void Promise.all([...engines.values()].map(engine => engine.run())).finally(() => { if (!disposed) setReady(true); });
    const poll = setInterval(run, 15000);
    window.addEventListener("textile-workspace-saved", changed);
    window.addEventListener("storage", changed);
    window.addEventListener("online", run);
    window.addEventListener("focus", run);
    return () => {
      disposed = true; for (const engine of engines.values()) engine.stop();
      for (const source of live.values()) source.close();
      clearInterval(poll); for (const timer of timers.values()) clearTimeout(timer);
      window.removeEventListener("textile-workspace-saved", changed);
      window.removeEventListener("storage", changed);
      window.removeEventListener("online", run);
      window.removeEventListener("focus", run);
    };
  }, [ownerId]);
  return <Context.Provider value={controls}>{ready ? children : <p role="status">Opening your saved company work…</p>}</Context.Provider>;
}

export function CompanySyncPanel() {
  const controls = useCompanySync();
  return <div aria-label="Company module sync">{(["matching", "costing"] as const).map(moduleId => {
    const control = controls[moduleId];
    if (!control) return null;
    const { view, engine } = control;
    const download = async (id?: string) => {
      const raw = await engine.download(id);
      const url = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url; a.download = `${moduleId}-${id ? "recovery-" : ""}${Date.now()}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    return <section key={moduleId} style={{ borderTop: "1px solid #dce1ef", paddingTop: 10, marginTop: 10 }} data-testid={`sync-module-${moduleId}`}>
      <strong>{moduleLabel[moduleId]} · {view.status}</strong>
      <p role="status">{view.message}</p>
      <div className="team-actions">
        <button disabled={view.busy} onClick={() => void engine.run()}>Sync now</button>
        <button disabled={view.busy} onClick={() => void engine.pause(!view.paused)}>{view.paused ? "Resume auto sync" : "Pause auto sync"}</button>
        <button disabled={view.busy} onClick={() => void download().catch(error => window.alert(error instanceof Error ? error.message : "Could not download the backup."))}>Download backup</button>
      </div>
      {view.status === "conflict" && <div className="team-conflict-actions">
        <p>Both copies are safe. A recovery copy is saved before changing this PC.</p>
        <button disabled={view.busy} onClick={() => {
          if (window.confirm(`Use the online ${moduleLabel[moduleId]} copy? Your current PC copy will stay in recovery.`)) void engine.resolve("online");
        }}>Use online copy</button>
        <button disabled={view.busy} onClick={() => {
          if (window.confirm(`Upload this PC's ${moduleLabel[moduleId]} copy? The online copy will stay in recovery.`)) void engine.resolve("local");
        }}>Use this PC copy</button>
      </div>}
      {!!view.recoveries.length && <details><summary>Recovery copies ({view.recoveries.length})</summary>
        {view.recoveries.map(copy => <div key={copy.id}>
          <span>{new Date(copy.createdAt).toLocaleString("en-IN")}</span>{" "}
          <button disabled={view.busy} onClick={() => void download(copy.id).catch(() => window.alert("Could not download the recovery copy."))}>Download</button>{" "}
          <button disabled={view.busy} onClick={() => {
            if (window.confirm("Restore this copy on this PC? Auto sync will pause until you review it.")) void engine.recover(copy.id);
          }}>Restore</button>
        </div>)}
      </details>}
    </section>;
  })}</div>;
}

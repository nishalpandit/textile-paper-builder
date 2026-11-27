import { useEffect, useRef, useState, type ReactNode } from "react";
import { getCompanyLoomShed, saveCompanyLoomShed } from "@workspace/api-client-react";
import { bindAccountStorage } from "../account-storage";
import { getTeamContext } from "../team-runtime";
import { LoomSyncEngine, type LoomCloudCopy } from "./loom-sync-engine";
import { loomSyncStore } from "./loom-sync-store";
import { LoomSyncContext, isLoomDraftOpen, type LoomSyncView } from "./loom-sync-context";
import { loomShedKey } from "./loom-shed-model";

const initial: LoomSyncView = {
  status: "local", message: "Opening local Loom Shed sync history…", busy: false,
  revision: 0, updatedAt: null, localMachines: 0, onlineMachines: null, paused: false, recoveries: [],
};
export default function LoomSyncProvider({ ownerId, children }: { ownerId: string; children: ReactNode }) {
  const [view, setView] = useState(initial);
  const controller = useRef<LoomSyncEngine | null>(null);
  useEffect(() => {
    const storage = bindAccountStorage(), context = getTeamContext();
    let disposed = false, pending: ReturnType<typeof setTimeout> | undefined;
    const request = async (method: "GET" | "PUT", content?: string, revision?: number): Promise<LoomCloudCopy> => {
      if (!navigator.onLine) throw Object.assign(new Error("Offline. Machines are saved on this PC and will sync when you reconnect."), { status: 0 });
      if (window.textileAccount) {
        const result = await window.textileAccount.loomShedSync(method, method === "PUT" ? { content: content!, expectedRevision: revision! } : undefined);
        if (!result.copy) throw Object.assign(new Error(result.error ?? "Desktop Loom Shed sync failed."), { status: result.status, code: result.code });
        return result.copy;
      }
      const options = { headers: { "X-Textile-Team": ownerId }, cache: "no-store" as const, signal: AbortSignal.timeout(15000) };
      return method === "GET" ? getCompanyLoomShed(options) : saveCompanyLoomShed({ content: content!, expectedRevision: revision! }, options);
    };
    const engine = new LoomSyncEngine({
      storage, store: loomSyncStore(`${ownerId}:${storage.scope}`),
      get: () => request("GET"), put: (content, revision) => request("PUT", content, revision),
      isCurrent: () => !disposed && storage.isCurrent() && getTeamContext() === context,
      canApply: () => !isLoomDraftOpen(),
      onApply: () => window.dispatchEvent(new Event("loom-shed-cloud-applied")),
      onView: setView,
    });
    controller.current = engine;
    const live = !window.textileAccount && context
      ? new EventSource("/api/team/updates/loom-shed/events")
      : null;
    if (live) live.onmessage = () => { if (!disposed) void engine.run(); };
    const sync = () => { void engine.run(); };
    const changed = () => {
      engine.notifyLocal();
      clearTimeout(pending); pending = setTimeout(sync, 700);
    };
    const otherWindow = (event: StorageEvent) => { if (event.key === loomShedKey || event.key === null) changed(); };
    window.addEventListener("loom-shed-local-saved", changed);
    window.addEventListener("storage", otherWindow);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    window.addEventListener("focus", sync);
    const interval = setInterval(sync, 15000);
    sync();
    return () => {
      disposed = true; engine.stop(); clearInterval(interval); clearTimeout(pending);
      live?.close();
      window.removeEventListener("loom-shed-local-saved", changed);
      window.removeEventListener("storage", otherWindow);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      window.removeEventListener("focus", sync);
    };
  }, [ownerId]);
  const download = async (id?: string) => {
    try {
      const content = await controller.current!.download(id);
      const url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url;
      a.download = `loom-shed-${id ? "recovery-" : ""}${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setView(previous => ({ ...previous, status: "error", message: error instanceof Error ? error.message : "Could not download the local backup." }));
    }
  };
  return <LoomSyncContext.Provider value={{
    view, run: async () => { await controller.current?.run(); },
    pause: async paused => { await controller.current?.pause(paused); },
    resolve: async choice => { await controller.current?.resolve(choice); },
    recover: async id => { await controller.current?.recover(id); },
    download,
  }}>{children}</LoomSyncContext.Provider>;
}

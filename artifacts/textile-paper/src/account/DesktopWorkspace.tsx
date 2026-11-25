import { lazy, Suspense, useEffect, useState } from "react";
import { useNativeWorkspace } from "../account-storage";
import LoomSyncProvider from "../loom-shed/LoomSyncProvider";
import CompanySyncProvider, { CompanySyncPanel } from "../company-sync/CompanySyncProvider";
import { WorkspaceDockContext } from "../workspace-dock";
import { WorkspaceConnectionButton, useWorkspaceConnection } from "./WorkspaceConnection";
import { notifyWorkspaceHydrated } from "../sync-hydration";

type DesktopAccountState = {
  user: { id: string; name: string; email: string } | null;
  offlineUntil: number | null;
};
declare global {
  interface Window {
    textileAccount?: {
      getState: () => Promise<DesktopAccountState>;
      loomShedSync: (method: "GET" | "PUT", data?: { content: string; expectedRevision: number }) => Promise<{
        copy?: { revision: number; content: string | null; updatedAt: string | null };
        error?: string; status?: number; code?: string;
      }>;
      companyModuleSync?: (moduleId: "matching" | "costing", method: "GET" | "PUT", data?: { content: string; expectedRevision: number }) => Promise<{
        copy?: { revision: number; content: string | null; updatedAt: string | null };
        error?: string; status?: number; code?: string;
      }>;
      signOut: () => Promise<void>;
      signIn: (mode: "signup" | "login") => Promise<{ error?: string }>;
      onChange: (callback: () => void) => () => void;
    };
  }
}
const Editor = lazy(() => import("../App"));

export default function DesktopWorkspace() {
  const [state, setState] = useState<DesktopAccountState | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!window.textileAccount) { setError("Open this page from the Windows app."); return; }
    useNativeWorkspace();
    void window.textileAccount.getState().then(setState).catch(() => setError("Could not read your account."));
  }, []);
  if (error) return <p role="alert">{error}</p>;
  if (!state?.user) return <p role="status">Checking your main account…</p>;
  return <>
    <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 18px", background: "#e9edf6", color: "#20345a", fontFamily: "system-ui", fontSize: 13 }}>
      <span>{state.user.name} · {state.user.email} · Papers are saved on this computer only</span>
      <button onClick={() => window.textileAccount?.signOut()}>Sign out</button>
    </div>
    <CompanySyncProvider ownerId={state.user.id} onApply={notifyWorkspaceHydrated}>
      <LoomSyncProvider ownerId={state.user.id}><WorkspaceDockContext.Provider value={<DesktopSyncDock />}>
        <Suspense fallback={<p role="status">Opening your papers…</p>}><Editor /></Suspense>
      </WorkspaceDockContext.Provider></LoomSyncProvider>
    </CompanySyncProvider>
  </>;
}
function DesktopSyncDock() {
  const connection = useWorkspaceConnection();
  return <WorkspaceConnectionButton connection={connection}><CompanySyncPanel /></WorkspaceConnectionButton>;
}

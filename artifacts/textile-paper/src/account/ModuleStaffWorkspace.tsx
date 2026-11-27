import { lazy, Suspense, useEffect, useState } from "react";
import type { TeamIdentity } from "@workspace/api-client-react";
import { activateAccountWorkspace, getAccountWorkspaceChoice, selectAccountWorkspace } from "../account-storage";
import { getTeamContext, setTeamContext } from "../team-runtime";
import YarnSyncProvider from "../company-sync/YarnSyncProvider";
import CompanySyncProvider, { CompanySyncPanel } from "../company-sync/CompanySyncProvider";
import LoomSyncProvider from "../loom-shed/LoomSyncProvider";
import { WorkspaceDockContext } from "../workspace-dock";
import { WorkspaceConnectionButton, useWorkspaceConnection } from "./WorkspaceConnection";
import { notifyWorkspaceHydrated } from "../sync-hydration";
import YarnSyncControls from "../company-sync/YarnSyncControls";
import "./team-workspace.css";

const Editor = lazy(() => import("../App"));

export default function ModuleStaffWorkspace({ identity }: { identity: TeamIdentity }) {
  const [boot] = useState(() => {
    try {
      // Never claim or overwrite the admin's or another worker's local papers.
      const scope = `module-staff:${identity.ownerId}:${identity.id}`;
      if (!getAccountWorkspaceChoice(scope)) selectAccountWorkspace(scope, "private");
      activateAccountWorkspace(scope);
      setTeamContext(identity);
      return "";
    } catch (error) { return error instanceof Error ? error.message : "Could not open your workspace."; }
  });
  const connection = useWorkspaceConnection();
  useEffect(() => () => {
    if (getTeamContext() === identity) setTeamContext(null);
  }, [identity]);
  if (boot) return <div role="alert">{boot} Your existing work was not changed.</div>;
  const status = <WorkspaceConnectionButton connection={connection}>
    <CompanySyncPanel /><YarnSyncControls />
  </WorkspaceConnectionButton>;
  const editor = <WorkspaceDockContext.Provider value={status}>
    <Suspense fallback={<p role="status">Opening your workspace…</p>}><Editor /></Suspense>
  </WorkspaceDockContext.Provider>;
  return <div className="team-workbench"><div className="team-editor">
    <YarnSyncProvider identity={identity}>
      {identity.role === "loom_manager" ? <LoomSyncProvider ownerId={identity.ownerId}>{editor}</LoomSyncProvider> :
        <CompanySyncProvider ownerId={identity.ownerId} onApply={notifyWorkspaceHydrated}>{editor}</CompanySyncProvider>}
    </YarnSyncProvider>
  </div></div>;
}

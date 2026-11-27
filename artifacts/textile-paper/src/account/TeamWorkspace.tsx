import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import type { CloudWorkspace, TeamIdentity } from "@workspace/api-client-react";
import { activateAccountWorkspace, accountStorage, bindAccountStorage, canClaimLegacyWorkspace, getAccountWorkspaceChoice, readAccountWorkspaceValue, selectAccountWorkspace } from "../account-storage";
import { getSharedYarnNames, getTeamContext, setSharedYarnNames, setTeamContext, setCompanyYarns } from "../team-runtime";
import { captureWorkspace, replaceWorkspace, sharedPaperKey, TeamSync, teamError, type SyncView } from "../team-sync";
import TeamSettings from "./TeamSettings";
import YarnManagerSettings from "./YarnManagerSettings";
import TeamYarnSharing from "./TeamYarnSharing";
import AdminProfilePage from "./AdminProfilePage";
import DailyBackupPage from "./DailyBackupPage";
import { AdminSettingsContext } from "../admin-settings-context";
import { WorkspaceDockContext } from "../workspace-dock";
import { useWorkspaceConnection, WorkspaceConnectionButton } from "./WorkspaceConnection";
import "./team-workspace.css";
import LoomSyncProvider from "../loom-shed/LoomSyncProvider";
import CompanySyncProvider, { CompanySyncPanel } from "../company-sync/CompanySyncProvider";
import { canReceiveModule } from "../sync-drafts";
import YarnSyncProvider from "../company-sync/YarnSyncProvider";
import { notifyWorkspaceHydrated } from "../sync-hydration";
import YarnSyncControls from "../company-sync/YarnSyncControls";

const Editor = lazy(() => import("../App"));
const initialView: SyncView = { enabled: false, message: "Opening your workspace…", busy: false, conflict: false, revision: 0, recoveries: 0 };

export default function TeamWorkspace({ identity }: { identity: TeamIdentity }) {
  return <YarnSyncProvider identity={identity}><TeamWorkspaceContent identity={identity} /></YarnSyncProvider>;
}
function TeamWorkspaceContent({ identity }: { identity: TeamIdentity }) {
  const [selected, setSelected] = useState({ id: identity.workspaceId, name: identity.role === "admin" ? "My workspace" : identity.name });
  const connection = useWorkspaceConnection();
  const getYarnNames = () => {
    const raw = readAccountWorkspaceValue(identity.ownerId, "loom-yarn-library-v1");
    if (!raw) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value) || value.some(item => !item || typeof item.name !== "string")) throw new Error("Could not read the admin yarn library. Shared names were not changed.");
    return [...new Set(value.map((item: { name: string }) => item.name.trim()).filter(Boolean))];
  };
  const context = { ...identity, workspaceId: selected.id };
  return <AdminSettingsContext.Provider value={identity.role === "admin" ? {
    renderProfile: () => <AdminProfilePage />,
    renderDesignerPage: () => <TeamSettings ownerId={identity.ownerId} onOpenWorkspace={(id, name) => setSelected({ id, name })} />,
    renderYarnManagerPage: () => <YarnManagerSettings ownerId={identity.ownerId} />,
    renderMatchingManagerPage: () => <YarnManagerSettings key="matching" ownerId={identity.ownerId} role="matching_manager" />,
    renderLoomManagerPage: () => <YarnManagerSettings key="loom" ownerId={identity.ownerId} role="loom_manager" />,
    renderBackup: () => <DailyBackupPage workspaceName={selected.name} />,
    renderYarnSharing: () => selected.id === "main" ? <TeamYarnSharing ownerId={identity.ownerId} getYarnNames={getYarnNames} /> : null,
  } : null}><div className="team-workbench">
    <WorkspaceChoice key={`${identity.ownerId}:${selected.id}`} context={context} getYarnNames={getYarnNames}
      connection={connection} workspaceName={selected.name}
      onReturn={identity.role === "admin" && selected.id !== "main" ? () => setSelected({ id: "main", name: "My workspace" }) : undefined} />
  </div></AdminSettingsContext.Provider>;
}
type WorkspaceProps = {
  context: TeamIdentity;
  getYarnNames: () => string[];
  connection: ReturnType<typeof useWorkspaceConnection>;
  workspaceName: string;
  onReturn?: () => void;
};
function StatusDock({ children }: { children: ReactNode }) {
  return <div className="workspace-zoom-dock team-status-dock no-print"><div className="workspace-dock-status">{children}</div></div>;
}
function WorkspaceChoice({ context, getYarnNames, connection, workspaceName, onReturn }: WorkspaceProps) {
  const storageId = context.workspaceId === "main" ? context.ownerId : `team-workspace:${context.ownerId}:${context.workspaceId}`;
  const [choice, setChoice] = useState(() => {
    try {
      if (context.workspaceId !== "main" && !getAccountWorkspaceChoice(storageId)) selectAccountWorkspace(storageId, "private");
      return { selected: getAccountWorkspaceChoice(storageId), error: "" };
    } catch (error) { return { selected: null, error: teamError(error) }; }
  });
  if (!choice.error && choice.selected) return <ConnectedWorkspace context={context} storageId={storageId} getYarnNames={getYarnNames} connection={connection} workspaceName={workspaceName} onReturn={onReturn} />;
  const choose = (mode: "legacy" | "private") => {
    try { selectAccountWorkspace(storageId, mode); setChoice({ selected: mode, error: "" }); }
    catch (error) { setChoice({ selected: null, error: teamError(error) }); }
  };
  return <>{choice.error ? <div className="team-empty" role="alert">{choice.error}<p>Your existing papers were not changed.</p></div> : <section className="team-empty">
    <h1>Open your work on this computer</h1>
    <p>Choose which local workspace belongs to this account. Online sync will then start automatically. Existing work is never linked to another account without your choice.</p>
    {canClaimLegacyWorkspace() && <button onClick={() => choose("legacy")}>Link my existing papers to this account</button>}
    <button onClick={() => choose("private")}>Create a separate workspace</button>
    <p>Neither option deletes your existing papers.</p>
  </section>}<StatusDock><WorkspaceConnectionButton connection={connection}>
    {onReturn && <button type="button" onClick={onReturn}>Back to my workspace</button>}
  </WorkspaceConnectionButton></StatusDock></>;
}
function ConnectedWorkspace({ context, storageId, getYarnNames, connection, workspaceName, onReturn }: WorkspaceProps & { storageId: string }) {
  const [boot] = useState(() => {
    try {
      activateAccountWorkspace(storageId);
      setTeamContext(context);
      const savedNames: unknown = JSON.parse(accountStorage.getItem("loom-team-yarn-names-v1") ?? "[]");
      if (Array.isArray(savedNames) && savedNames.every(name => typeof name === "string")) setSharedYarnNames(savedNames, false);
      return "";
    } catch (error) { return teamError(error); }
  });
  const [view, setView] = useState(initialView);
  const [ready, setReady] = useState(false);
  const [versions, setVersions] = useState<CloudWorkspace[] | null>(null);
  const [localCopies, setLocalCopies] = useState<ReturnType<TeamSync["localCopies"]> | null>(null);
  const [actionError, setActionError] = useState("");
  const controller = useRef<TeamSync | null>(null);
  useEffect(() => {
    if (boot) return;
    let disposed = false;
    const bound = bindAccountStorage();
    const sync = new TeamSync({
      context, onView: value => { if (!disposed) setView(value); },
      isCurrent: () => !disposed && bound.isCurrent() && getTeamContext() === context,
      canApply: () => canReceiveModule("papers"),
      getAdminYarnNames: () => readAccountWorkspaceValue(context.ownerId, "loom-yarn-library-v1") ? getYarnNames() : null,
      onApply: (snapshot, stillCurrent) => {
        if (disposed || !stillCurrent()) return;
        const before = JSON.stringify(captureWorkspace());
        if (before !== JSON.stringify(captureWorkspace())) throw new Error("The paper just changed. Try syncing again. Your local copy was not changed.");
        replaceWorkspace(snapshot);
        notifyWorkspaceHydrated("papers");
      },
    });
    controller.current = sync;
    void sync.start().finally(() => { if (!disposed) setReady(true); });
    const live = new EventSource(`/api/team/workspaces/${encodeURIComponent(context.workspaceId)}/events`);
    live.onmessage = () => { if (!disposed) void sync.run(); };
    let pending: ReturnType<typeof setTimeout> | undefined;
    const reconnect = () => { void sync.run(); };
    const paperSaved = (event: Event) => {
      const detail = (event as CustomEvent<{ key: string; scope: string }>).detail;
      if (!detail || detail.scope !== bound.scope || !sharedPaperKey.test(detail.key)) return;
      clearTimeout(pending); pending = setTimeout(reconnect, 1000);
    };
    window.addEventListener("online", reconnect);
    window.addEventListener("textile-workspace-saved", paperSaved);
    const cacheNames = () => {
      // This cache contains names only; it never receives administrator prices.
      if (!disposed) {
        try { accountStorage.setItem("loom-team-yarn-names-v1", JSON.stringify(getSharedYarnNames())); }
        catch { setActionError("Could not save the yarn names on this computer."); }
      }
    };
    window.addEventListener("team-yarns-updated", cacheNames);
    return () => {
      disposed = true;
      sync.stop();
      live.close();
      clearTimeout(pending);
      window.removeEventListener("online", reconnect);
      window.removeEventListener("textile-workspace-saved", paperSaved);
      window.removeEventListener("team-yarns-updated", cacheNames);
      if (getTeamContext() === context) setTeamContext(null);
    };
    // The parent remounts this entire component for an account/workspace switch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const act = async (action: () => Promise<unknown>) => {
    setActionError("");
    try { await action(); } catch (error) { setActionError(teamError(error)); }
  };
  const status = <WorkspaceConnectionButton connection={connection} needsAttention={view.conflict || !!actionError}>
    <section className="team-sync-details" aria-label="Account sync">
      <strong>{workspaceName}</strong>
      {onReturn && <div><button type="button" onClick={onReturn}>Back to my workspace</button></div>}
      {boot ? <p role="alert">{boot}</p> : <>
      <div role="status" aria-live="polite">{view.message}</div>
      {context.role === "admin" && context.workspaceId === "main" && <p>Profile, staff accounts, Yarn Library and purchase history use your company's online records.</p>}
      <div className="team-actions">
        {!view.enabled && <button disabled={view.busy || !ready || connection !== "online"} onClick={() => void act(() => controller.current!.enable())}>Enable workspace sync</button>}
        {view.enabled && !view.conflict && <button disabled={view.busy} onClick={() => void act(() => controller.current!.run())}>{view.busy ? "Syncing…" : "Sync now"}</button>}
        {view.enabled && <button disabled={view.busy} onClick={() => void act(async () => setVersions(await controller.current!.versions()))}>Version history</button>}
        {view.recoveries > 0 && <button disabled={view.busy} onClick={() => setLocalCopies(controller.current!.localCopies())}>Local recovery copies</button>}
      </div>
      {view.conflict && <div className="team-conflict-actions">
        <p>Previous online versions stay in version history. Before switching copies, the app saves your local copy on this computer.</p>
        <button disabled={view.busy} onClick={() => void act(() => controller.current!.resolve("server"))}>Open online copy</button>
        <button disabled={view.busy} onClick={() => {
          if (window.confirm("Upload this local copy as the new online version? The other copy will stay in version history.")) void act(() => controller.current!.resolve("local"));
        }}>Upload my changes</button>
      </div>}
      {actionError && <p role="alert">{actionError}</p>}
      {versions !== null && <div className="team-versions">
        <strong>Saved paper versions</strong><button onClick={() => setVersions(null)}>Close</button>
        {!versions.length && <p>No online versions yet.</p>}
        {versions.map(version => <button key={version.revision} disabled={view.busy} onClick={() => {
          if (window.confirm(`Restore version ${version.revision}? The app will save your current local copy first.`)) void act(async () => { await controller.current!.restore(version); setVersions(null); });
        }}>Version {version.revision} · {version.updatedAt ? new Date(version.updatedAt).toLocaleString("en-IN") : ""}</button>)}
      </div>}
      {localCopies !== null && <div className="team-versions">
        <strong>Recovery copies on this computer</strong><button onClick={() => setLocalCopies(null)}>Close</button>
        {localCopies.map(copy => <button key={`${copy.index}:${copy.createdAt}`} disabled={view.busy} onClick={() => {
          const count = `${copy.papers} saved ${copy.papers === 1 ? "paper" : "papers"}`;
          if (window.confirm(`Restore this local copy with ${count}?${copy.papers === 0 ? " It may be the original empty workspace." : ""} The app will save your current copy first.`)) void act(async () => { await controller.current!.recoverLocal(copy.index, copy.createdAt); setLocalCopies(null); });
        }}>{new Date(copy.createdAt).toLocaleString("en-IN")} · {copy.papers} {copy.papers === 1 ? "paper" : "papers"}{copy.protected ? " · Protected" : ""}</button>)}
      </div>}
      <CompanySyncPanel />
      <YarnSyncControls />
      </>}
    </section>
  </WorkspaceConnectionButton>;
  const loading = (text: string) => <><p role="status">{text}</p><StatusDock>{status}</StatusDock></>;
  if (boot) return <><div className="team-empty" role="alert">{boot}</div><StatusDock>{status}</StatusDock></>;
  const editor = <Suspense fallback={loading("Opening your papers…")}><Editor /></Suspense>;
  return <div className="team-editor">{ready ? <WorkspaceDockContext.Provider value={status}>
    {context.role === "admin" && context.workspaceId === "main" ? <CompanySyncProvider ownerId={context.ownerId} onApply={notifyWorkspaceHydrated}>
      <LoomSyncProvider ownerId={context.ownerId}>{editor}</LoomSyncProvider>
    </CompanySyncProvider> : editor}
  </WorkspaceDockContext.Provider> : loading("Checking local and online copies…")}</div>;
}

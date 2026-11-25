import { useEffect, useState } from "react";
import type { TeamIdentity } from "@workspace/api-client-react";
import CompanyYarnLibrary from "./CompanyYarnLibrary";
import { getTeamContext, setTeamContext } from "../team-runtime";
import { WorkspaceConnectionButton, useWorkspaceConnection } from "./WorkspaceConnection";
import "./team-workspace.css";
import YarnSyncProvider from "../company-sync/YarnSyncProvider";

export default function YarnManagerWorkspace({ identity }: { identity: TeamIdentity }) {
  return <YarnSyncProvider identity={identity}><YarnManagerWorkspaceContent identity={identity} /></YarnSyncProvider>;
}
function YarnManagerWorkspaceContent({ identity }: { identity: TeamIdentity }) {
  const [ready, setReady] = useState(false);
  const connection = useWorkspaceConnection();
  useEffect(() => {
    setTeamContext(identity);
    setReady(true);
    return () => { if (getTeamContext() === identity) setTeamContext(null); };
  }, [identity]);
  if (!ready) return <p role="status">Opening your Yarn Library…</p>;
  return <div className="team-workbench">
    <div className="workspace-app is-sales yarn-manager-layout">
      <aside className="app-sidebar no-print">
        <nav aria-label="Main navigation">
          <button type="button" className="sidebar-option" aria-current="page" data-testid="nav-yarn-library">Yarn Library</button>
        </nav>
      </aside>
      <main className="sales-section yarn-manager-main">
        <h1>Yarn Library</h1>
        <CompanyYarnLibrary ownerId={identity.ownerId} />
      </main>
      <div className="workspace-zoom-dock no-print">
        <WorkspaceConnectionButton connection={connection}><p>Company Yarn Library · {connection}</p></WorkspaceConnectionButton>
      </div>
    </div>
  </div>;
}

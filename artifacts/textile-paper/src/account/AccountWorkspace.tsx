import { useEffect } from "react";
import { useGetTeamIdentity } from "@workspace/api-client-react";
import TeamWorkspace from "./TeamWorkspace";
import YarnManagerWorkspace from "./YarnManagerWorkspace";
import ModuleStaffWorkspace from "./ModuleStaffWorkspace";
import { readOfflineTeamIdentity, saveOfflineTeamIdentity } from "./offline-identity";

export default function AccountWorkspace() {
  const account = useGetTeamIdentity({ query: { retry: false, staleTime: 30_000 } });
  useEffect(() => { if (account.data) saveOfflineTeamIdentity(account.data); }, [account.data]);
  const identity = account.data ?? (!navigator.onLine ? readOfflineTeamIdentity() : null);
  if (account.isLoading && navigator.onLine) return <p role="status">Opening your team workspace…</p>;
  if (!identity) return <div className="team-empty" role="alert">
    <h1>Could not verify your account</h1>
    <p>{navigator.onLine ? "Check your connection and try again." : "Connect to the internet and sign in once to open this workspace offline."} Your existing papers were not deleted.</p>
    <button onClick={() => void account.refetch()}>Try again</button>
  </div>;
  return identity.role === "matching_manager" || identity.role === "loom_manager" ?
    <ModuleStaffWorkspace key={identity.id} identity={identity} /> :
    identity.role === "yarn_manager" ? <YarnManagerWorkspace key={identity.id} identity={identity} /> :
    <TeamWorkspace key={`${identity.role}:${identity.id}`} identity={identity} />;
}

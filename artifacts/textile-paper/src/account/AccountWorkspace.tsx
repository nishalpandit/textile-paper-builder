import { useGetTeamIdentity } from "@workspace/api-client-react";
import TeamWorkspace from "./TeamWorkspace";
import YarnManagerWorkspace from "./YarnManagerWorkspace";
import ModuleStaffWorkspace from "./ModuleStaffWorkspace";

export default function AccountWorkspace() {
  const account = useGetTeamIdentity({ query: { retry: false, staleTime: 30_000 } });
  if (account.isLoading) return <p role="status">Opening your team workspace…</p>;
  if (!account.data) return <div className="team-empty" role="alert">
    <h1>Could not verify your account</h1>
    <p>Check your connection and try again. Your existing papers were not deleted.</p>
    <button onClick={() => void account.refetch()}>Try again</button>
  </div>;
  return account.data.role === "matching_manager" || account.data.role === "loom_manager" ?
    <ModuleStaffWorkspace key={account.data.id} identity={account.data} /> :
    account.data.role === "yarn_manager" ? <YarnManagerWorkspace key={account.data.id} identity={account.data} /> :
    <TeamWorkspace key={`${account.data.role}:${account.data.id}`} identity={account.data} />;
}

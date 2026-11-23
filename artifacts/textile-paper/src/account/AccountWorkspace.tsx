import { useGetTeamIdentity } from "@workspace/api-client-react";
import TeamWorkspace from "./TeamWorkspace";

export default function AccountWorkspace() {
  const account = useGetTeamIdentity({ query: { retry: false, staleTime: 30_000 } });
  if (account.isLoading) return <p role="status">आपकी टीम का वर्कस्पेस खोला जा रहा है…</p>;
  if (!account.data) return <div className="team-empty" role="alert">
    <h1>अकाउंट की जाँच नहीं हो सकी</h1>
    <p>इंटरनेट जाँचें और फिर कोशिश करें। पुराने पेपर नहीं मिटाए गए हैं।</p>
    <button onClick={() => void account.refetch()}>फिर कोशिश करें</button>
  </div>;
  return <TeamWorkspace key={`${account.data.role}:${account.data.id}`} identity={account.data} />;
}

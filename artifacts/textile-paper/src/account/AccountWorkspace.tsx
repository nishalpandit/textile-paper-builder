import { lazy, Suspense, useState } from "react";
import { useUser } from "@clerk/react";
import {
  activateAccountWorkspace, canClaimLegacyWorkspace, getAccountWorkspaceChoice,
  selectAccountWorkspace,
} from "../account-storage";

const Editor = lazy(() => import("../App"));

function LocalWorkspace({ userId }: { userId: string }) {
  const [choice, setChoice] = useState(() => getAccountWorkspaceChoice(userId));
  const [error, setError] = useState("");
  if (choice) {
    activateAccountWorkspace(userId);
    return <Suspense fallback={<p role="status">आपके पेपर खोले जा रहे हैं…</p>}><Editor /></Suspense>;
  }
  const choose = (mode: "legacy" | "private") => {
    try {
      selectAccountWorkspace(userId, mode);
      setChoice(mode);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Workspace could not be opened."); }
  };
  return <section style={{ maxWidth: 650, margin: "70px auto", padding: 28 }}>
    <h1>इस कंप्यूटर पर अपना काम खोलें</h1>
    <p>आपका ऑनलाइन अकाउंट बन गया है। पेपर अभी कंप्यूटर पर ही सेव होते हैं—दूसरे कंप्यूटर पर अपने-आप नहीं आएँगे।</p>
    {canClaimLegacyWorkspace() && <div style={{ padding: 20, border: "1px solid #b7c8e8", borderRadius: 12, marginBottom: 20 }}>
      <h2>पहले से मौजूद पेपर सुरक्षित हैं</h2>
      <p>अगर इसी कंप्यूटर के पुराने पेपर आपके हैं, तो उन्हें इस अकाउंट से जोड़ें। पेपर न मिटेंगे, न उनकी कॉपी बनेगी।</p>
      <button className="btn btn-primary" onClick={() => choose("legacy")}>मेरे पुराने पेपर खोलें</button>
    </div>}
    <button className="btn" onClick={() => choose("private")}>इस अकाउंट के लिए नया अलग workspace</button>
    <p>पुराने workspace का डेटा इस विकल्प से भी नहीं मिटेगा।</p>
    {error && <p role="alert">{error}</p>}
  </section>;
}

export default function AccountWorkspace() {
  const { user } = useUser();
  if (!user) return null;
  return <LocalWorkspace key={user.id} userId={user.id} />;
}

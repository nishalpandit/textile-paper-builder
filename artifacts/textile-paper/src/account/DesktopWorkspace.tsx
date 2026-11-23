import { lazy, Suspense, useEffect, useState } from "react";
import { useNativeWorkspace } from "../account-storage";

type DesktopAccountState = {
  user: { id: string; name: string; email: string } | null;
  offlineUntil: number | null;
};
declare global {
  interface Window {
    textileAccount?: {
      getState: () => Promise<DesktopAccountState>;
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
    if (!window.textileAccount) { setError("यह पेज सुरक्षित Windows ऐप से खोलें।"); return; }
    useNativeWorkspace();
    void window.textileAccount.getState().then(setState).catch(() => setError("अकाउंट नहीं पढ़ा जा सका।"));
  }, []);
  if (error) return <p role="alert">{error}</p>;
  if (!state?.user) return <p role="status">मुख्य अकाउंट की जाँच हो रही है…</p>;
  return <>
    <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 18px", background: "#e9edf6", color: "#20345a", fontFamily: "system-ui", fontSize: 13 }}>
      <span>{state.user.name} · {state.user.email} · पेपर केवल इस कंप्यूटर पर सेव हैं</span>
      <button onClick={() => window.textileAccount?.signOut()}>लॉग आउट</button>
    </div>
    <Suspense fallback={<p role="status">आपके पेपर खोले जा रहे हैं…</p>}><Editor /></Suspense>
  </>;
}

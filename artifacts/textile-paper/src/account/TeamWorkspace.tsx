import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { CloudWorkspace, TeamIdentity } from "@workspace/api-client-react";
import { activateAccountWorkspace, accountStorage, canClaimLegacyWorkspace, getAccountWorkspaceChoice, readAccountWorkspaceValue, selectAccountWorkspace } from "../account-storage";
import { getSharedYarnNames, getTeamContext, setSharedYarnNames, setTeamContext } from "../team-runtime";
import { captureWorkspace, replaceWorkspace, TeamSync, teamError, type SyncView } from "../team-sync";
import TeamSettings from "./TeamSettings";
import "./team-workspace.css";

const Editor = lazy(() => import("../App"));
const initialView: SyncView = { enabled: false, message: "सुरक्षित वर्कस्पेस खोला जा रहा है…", busy: false, conflict: false, revision: 0, recoveries: 0 };

export default function TeamWorkspace({ identity }: { identity: TeamIdentity }) {
  const [selected, setSelected] = useState({ id: identity.workspaceId, name: identity.role === "admin" ? "मेरा वर्कस्पेस" : identity.name });
  const [settings, setSettings] = useState(false);
  const getYarnNames = () => {
    const raw = readAccountWorkspaceValue(identity.ownerId, "loom-yarn-library-v1");
    if (!raw) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value) || value.some(item => !item || typeof item.name !== "string")) throw new Error("एडमिन की यार्न लाइब्रेरी नहीं पढ़ी गई। नाम नहीं बदले गए।");
    return [...new Set(value.map((item: { name: string }) => item.name.trim()).filter(Boolean))];
  };
  const context = { ...identity, workspaceId: selected.id };
  return <div className="team-workbench">
    <div className="team-toolbar">
      <div><strong>{selected.name}</strong><span>{identity.role === "admin" ? "एडमिन" : "डिज़ाइनर"} · पेपर और उनसे जुड़े अपलोड ही साझा होते हैं</span></div>
      <div className="team-actions">
        {identity.role === "admin" && selected.id !== "main" && <button onClick={() => setSelected({ id: "main", name: "मेरा वर्कस्पेस" })}>मेरा वर्कस्पेस</button>}
        {identity.role === "admin" && <button onClick={() => setSettings(true)} data-testid="button-team-settings">Account Settings · Designers</button>}
      </div>
    </div>
    <WorkspaceChoice key={`${identity.ownerId}:${selected.id}`} context={context} getYarnNames={getYarnNames} />
    {settings && identity.role === "admin" && <div className="team-settings-overlay">
      <TeamSettings ownerId={identity.ownerId} onClose={() => setSettings(false)} getYarnNames={getYarnNames} onOpenWorkspace={(id, name) => { setSelected({ id, name }); setSettings(false); }} />
    </div>}
  </div>;
}
function WorkspaceChoice({ context, getYarnNames }: { context: TeamIdentity; getYarnNames: () => string[] }) {
  const storageId = context.workspaceId === "main" ? context.ownerId : `team-workspace:${context.ownerId}:${context.workspaceId}`;
  const [choice, setChoice] = useState(() => {
    try {
      if (context.workspaceId !== "main" && !getAccountWorkspaceChoice(storageId)) selectAccountWorkspace(storageId, "private");
      return { selected: getAccountWorkspaceChoice(storageId), error: "" };
    } catch (error) { return { selected: null, error: teamError(error) }; }
  });
  if (choice.error) return <div className="team-empty" role="alert">{choice.error}<p>पुराने पेपर नहीं बदले गए।</p></div>;
  if (choice.selected) return <ConnectedWorkspace context={context} storageId={storageId} getYarnNames={getYarnNames} />;
  const choose = (mode: "legacy" | "private") => {
    try { selectAccountWorkspace(storageId, mode); setChoice({ selected: mode, error: "" }); }
    catch (error) { setChoice({ selected: null, error: teamError(error) }); }
  };
  return <section className="team-empty">
    <h1>इस कंप्यूटर पर अपना काम खोलें</h1>
    <p>पुराने पेपर अपने-आप किसी अकाउंट में नहीं जोड़े जाएँगे। पहले अपना वर्कस्पेस चुनें, फिर चाहें तो उसका ऑनलाइन सिंक चालू करें।</p>
    {canClaimLegacyWorkspace() && <button onClick={() => choose("legacy")}>पुराने पेपर मेरे हैं · इस अकाउंट से जोड़ें</button>}
    <button onClick={() => choose("private")}>इस अकाउंट का नया अलग वर्कस्पेस</button>
    <p>किसी विकल्प से पुराने पेपर मिटेंगे नहीं।</p>
  </section>;
}
function ConnectedWorkspace({ context, storageId, getYarnNames }: { context: TeamIdentity; storageId: string; getYarnNames: () => string[] }) {
  const [boot] = useState(() => {
    try {
      activateAccountWorkspace(storageId);
      setTeamContext(context);
      const savedNames: unknown = JSON.parse(accountStorage.getItem("loom-team-yarn-names-v1") ?? "[]");
      if (Array.isArray(savedNames) && savedNames.every(name => typeof name === "string")) setSharedYarnNames(savedNames);
      return "";
    } catch (error) { return teamError(error); }
  });
  const [view, setView] = useState(initialView);
  const [ready, setReady] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [versions, setVersions] = useState<CloudWorkspace[] | null>(null);
  const [localCopies, setLocalCopies] = useState<ReturnType<TeamSync["localCopies"]> | null>(null);
  const [actionError, setActionError] = useState("");
  const controller = useRef<TeamSync | null>(null);
  useEffect(() => {
    if (boot) return;
    let disposed = false;
    const sync = new TeamSync({
      context, onView: value => { if (!disposed) setView(value); },
      getAdminYarnNames: () => readAccountWorkspaceValue(context.ownerId, "loom-yarn-library-v1") ? getYarnNames() : null,
      onApply: (snapshot, stillCurrent) => {
        if (disposed || !stillCurrent()) return;
        const before = JSON.stringify(captureWorkspace());
        flushSync(() => setReady(false));
        try {
          if (before !== JSON.stringify(captureWorkspace())) throw new Error("पेपर अभी बदला है। फिर सिंक करें; लोकल कॉपी नहीं बदली गई।");
          replaceWorkspace(snapshot);
          setEditorKey(key => key + 1);
        } finally { if (!disposed) setReady(true); }
      },
    });
    controller.current = sync;
    void sync.start().finally(() => { if (!disposed) setReady(true); });
    const cacheNames = () => {
      // This cache contains names only; it never receives administrator prices.
      if (!disposed) {
        try { accountStorage.setItem("loom-team-yarn-names-v1", JSON.stringify(getSharedYarnNames())); }
        catch { setActionError("यार्न नाम लोकल कैश में सेव नहीं हुए।"); }
      }
    };
    window.addEventListener("team-yarns-updated", cacheNames);
    return () => {
      disposed = true;
      sync.stop();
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
  if (boot) return <div className="team-empty" role="alert">{boot}</div>;
  return <>
    <section className={`team-sync-strip ${view.conflict ? "team-sync-conflict" : ""}`} aria-label="सिंक की स्थिति">
      <div role="status" aria-live="polite">{view.message}</div>
      <div className="team-actions">
        {!view.enabled && <button disabled={view.busy} onClick={() => void act(() => controller.current!.enable())}>इस वर्कस्पेस का सिंक चालू करें</button>}
        {view.enabled && !view.conflict && <button disabled={view.busy} onClick={() => void act(() => controller.current!.run())}>{view.busy ? "सिंक हो रहा है…" : "अभी सिंक करें"}</button>}
        {view.enabled && <button disabled={view.busy} onClick={() => void act(async () => setVersions(await controller.current!.versions()))}>पुराने वर्जन</button>}
        {view.recoveries > 0 && <button disabled={view.busy} onClick={() => setLocalCopies(controller.current!.localCopies())}>लोकल रिकवरी कॉपी</button>}
      </div>
      {view.conflict && <div className="team-conflict-actions">
        <p>सर्वर वाले पुराने वर्जन हिस्ट्री में रहते हैं। बदलने से पहले लोकल कॉपी भी इस कंप्यूटर पर सुरक्षित होगी।</p>
        <button disabled={view.busy} onClick={() => void act(() => controller.current!.resolve("server"))}>सर्वर वाली कॉपी खोलें</button>
        <button disabled={view.busy} onClick={() => {
          if (window.confirm("लोकल कॉपी को नया सर्वर वर्जन बनाएँ? दूसरी कॉपी वर्जन हिस्ट्री में रहेगी।")) void act(() => controller.current!.resolve("local"));
        }}>मेरे बदलाव अपलोड करें</button>
      </div>}
      {actionError && <p role="alert">{actionError}</p>}
      {versions !== null && <div className="team-versions">
        <strong>सुरक्षित पेपर वर्जन</strong><button onClick={() => setVersions(null)}>बंद करें</button>
        {!versions.length && <p>अभी कोई ऑनलाइन वर्जन नहीं है।</p>}
        {versions.map(version => <button key={version.revision} disabled={view.busy} onClick={() => {
          if (window.confirm(`वर्जन ${version.revision} खोलें? मौजूदा लोकल कॉपी पहले सुरक्षित रखी जाएगी।`)) void act(async () => { await controller.current!.restore(version); setVersions(null); });
        }}>वर्जन {version.revision} · {version.updatedAt ? new Date(version.updatedAt).toLocaleString() : ""}</button>)}
      </div>}
      {localCopies !== null && <div className="team-versions">
        <strong>इस कंप्यूटर की रिकवरी कॉपियाँ</strong><button onClick={() => setLocalCopies(null)}>बंद करें</button>
        {localCopies.map(copy => <button key={`${copy.index}:${copy.createdAt}`} disabled={view.busy} onClick={() => {
          if (window.confirm(`${copy.papers} सेव पेपर वाली यह लोकल कॉपी खोलें?${copy.papers === 0 ? " इसमें कोई सेव पेपर नहीं है; यह शुरुआती खाली कॉपी भी हो सकती है।" : ""} मौजूदा कॉपी भी पहले सुरक्षित रखी जाएगी।`)) void act(async () => { await controller.current!.recoverLocal(copy.index, copy.createdAt); setLocalCopies(null); });
        }}>{new Date(copy.createdAt).toLocaleString()} · {copy.papers} पेपर{copy.protected ? " · सुरक्षित रखी हुई" : ""}</button>)}
      </div>}
    </section>
    <div className="team-editor">{ready ? <Suspense fallback={<p role="status">पेपर खोले जा रहे हैं…</p>}><Editor key={editorKey} /></Suspense> : <p role="status">लोकल कॉपी और सर्वर की जाँच हो रही है…</p>}</div>
  </>;
}

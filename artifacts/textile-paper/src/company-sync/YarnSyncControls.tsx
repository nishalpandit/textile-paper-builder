import { useYarnSync } from "./YarnSyncProvider";

export default function YarnSyncControls() {
  const sync = useYarnSync();
  if (!sync?.view) return null;
  if (!sync.engine) return <p role="status">{sync.view.message}</p>;
  const { view, engine } = sync;
  const backup = async (id?: string) => {
    try {
      const raw = await engine.download(id), url = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url; a.download = `yarn-library-${id ? "recovery-" : ""}${Date.now()}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { window.alert("The yarn backup could not be downloaded. Your saved library was not changed."); }
  };
  return <details className="cyl-note" data-testid="yarn-library-sync">
    <summary>Yarn Library sync · {view.status}</summary>
    <p role="status">{view.message}</p>
    <div className="cyl-bar">
      <button className="acct-btn acct-btn-ghost cyl-btn" disabled={view.busy} onClick={() => void engine.run()}>Sync now</button>
      <button className="acct-btn acct-btn-ghost cyl-btn" disabled={view.busy} onClick={() => void engine.pause(!view.paused)}>{view.paused ? "Resume auto sync" : "Pause auto sync"}</button>
      <button className="acct-btn acct-btn-ghost cyl-btn" disabled={view.busy} onClick={() => void backup()}>Download backup</button>
    </div>
    {view.status === "conflict" && <div role="alert">
      <p>Another copy exists. Neither library was discarded.</p>
      <button disabled={view.busy} onClick={() => {
        if (window.confirm("Use the online library? Your current PC library will be kept in recovery.")) void engine.resolve("online");
      }}>Use online copy</button>{" "}
      <button disabled={view.busy} onClick={() => {
        if (window.confirm("Upload this PC library? The other copy will stay in recovery. Purchased yarns cannot be removed.")) void engine.resolve("local");
      }}>Use this PC copy</button>
    </div>}
    {!!view.recoveries.length && <details><summary>Recovery copies ({view.recoveries.length})</summary>
      {view.recoveries.map(copy => <div key={copy.id}>
        {new Date(copy.createdAt).toLocaleString("en-IN")} · {copy.machines} yarns{" "}
        <button onClick={() => void backup(copy.id)}>Download</button>{" "}
        <button disabled={view.busy} onClick={() => {
          if (window.confirm("Restore this yarn copy on this PC? Auto sync will pause until you review it.")) void engine.recover(copy.id);
        }}>Restore</button>
      </div>)}
    </details>}
  </details>;
}

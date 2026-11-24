import { useEffect, useRef, useState } from "react";
import { downloadExport } from "../paper-export";

export default function DailyBackupPage({ workspaceName }: { workspaceName: string }) {
  const pending = useRef<AbortController | null>(null);
  const [status, setStatus] = useState({ busy: false, error: false, text: "" });
  useEffect(() => () => pending.current?.abort(), []);
  async function download() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setStatus({ busy: true, error: false, text: "Preparing your backup…" });
    try {
      const { prepareWorkspaceBackup } = await import("../workspace-backup");
      controller.signal.throwIfAborted();
      const { archive, filename } = await prepareWorkspaceBackup(controller.signal);
      controller.signal.throwIfAborted();
      downloadExport(archive, filename);
      setStatus({ busy: false, error: false, text: `Download started: ${filename}` });
    } catch (error) {
      if (!controller.signal.aborted) setStatus({ busy: false, error: true, text: error instanceof Error ? error.message : "The backup could not be prepared." });
    } finally { pending.current = null; }
  }
  return <div className="admin-settings-panel">
    <h2>{workspaceName}</h2>
    <p>Make a dated ZIP of the papers and attached files in this workspace. Download it each day you want to keep a copy.</p>
    <p>An internet connection is needed to include online attachments.</p>
    <button className="sales-settings-create" type="button" disabled={status.busy} onClick={() => void download()} data-testid="button-download-daily-backup">
      {status.busy ? "Preparing ZIP…" : "Download Backup"}
    </button>
    {status.text && <p className={status.error ? "admin-backup-error" : undefined} role={status.error ? "alert" : "status"} data-testid="status-daily-backup">{status.text}</p>}
  </div>;
}

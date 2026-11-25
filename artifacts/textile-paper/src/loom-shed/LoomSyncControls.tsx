import { useEffect, useRef, useState } from 'react';
import { ChevronDown, CloudOff, Download, Pause, Play, RefreshCw, RotateCcw } from 'lucide-react';
import { useLoomSync, type LoomSyncActions, type LoomSyncView } from './loom-sync-context';
import './loom-sync.css';

const STATUS_TEXT: Record<LoomSyncView['status'], string> = {
  local: 'Not synced yet',
  syncing: 'Syncing',
  synced: 'Synced online',
  offline: 'Offline',
  paused: 'Auto sync paused',
  conflict: 'Needs your choice',
  error: 'Sync problem',
};

const plural = (n: number) => `${n} ${n === 1 ? 'machine' : 'machines'}`;
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : 'never');

function safe(fn: () => Promise<void>) {
  // The engine reports failures through its view; swallow here so the UI never crashes.
  fn().catch(() => undefined);
}

function chooseOnline(sync: LoomSyncActions) {
  const v = sync.view;
  if (!window.confirm(`Use the online copy (${v.onlineMachines == null ? 'unknown count' : plural(v.onlineMachines)})?\n\nThis PC copy (${plural(v.localMachines)}) is saved as a recovery copy first, then replaced on this computer.`)) return;
  safe(() => sync.resolve('online'));
}
function chooseLocal(sync: LoomSyncActions) {
  const v = sync.view;
  if (!window.confirm(`Use this PC copy (${plural(v.localMachines)})?\n\nThe online copy (${v.onlineMachines == null ? 'unknown count' : plural(v.onlineMachines)}) is saved here as a recovery copy and kept as an earlier online version, then this PC copy is uploaded.`)) return;
  safe(() => sync.resolve('local'));
}

/** Attention strip shown only while a conflict needs a decision. Renders nothing without a sync provider. */
export function LoomSyncConflict() {
  const sync = useLoomSync();
  if (!sync || sync.view.status !== 'conflict') return null;
  const v = sync.view;
  return (
    <div className="lsy-conflict" role="alert" data-testid="loom-sync-conflict">
      <div>
        <strong>The online copy and this PC copy both changed.</strong>
        <span> Nothing is overwritten automatically. This PC: {plural(v.localMachines)} · Online: {v.onlineMachines == null ? 'unknown' : plural(v.onlineMachines)}.</span>
        {v.message && <span className="lsy-muted"> {v.message}</span>}
      </div>
      <div className="lsy-row">
        <button type="button" className="ls-btn" disabled={v.busy} onClick={() => chooseOnline(sync)} data-testid="button-loom-use-online">Use online copy</button>
        <button type="button" className="ls-btn ls-btn-primary" disabled={v.busy} onClick={() => chooseLocal(sync)} data-testid="button-loom-use-local">Use this PC copy</button>
      </div>
    </div>
  );
}

/** Compact sync status button with a details panel. Renders nothing in local-only mode. */
export default function LoomSyncControls() {
  const sync = useLoomSync();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey, true); };
  }, [open]);

  if (!sync) return null;
  const v = sync.view;
  const label = STATUS_TEXT[v.status] ?? 'Sync';

  const restore = (id: string, machines: number, createdAt: string) => {
    if (!window.confirm(`Restore the copy from ${when(createdAt)} (${plural(machines)}) on this PC?\n\nThe current PC copy is saved as a recovery copy first. Automatic sync is paused until you resume it.`)) return;
    safe(() => sync.recover(id));
  };

  return (
    <div className="lsy" ref={wrap}>
      <button ref={trigger} type="button" className="lsy-trigger" data-status={v.status} aria-expanded={open} aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)} data-testid="loom-sync-status">
        {v.status === 'offline' ? <CloudOff size={13} aria-hidden="true" /> : <span className="lsy-dot" aria-hidden="true" />}
        <span>{label}</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && (
        <div className="lsy-panel" role="dialog" aria-label="Loom shed sync details">
          <p className="lsy-title">{label}</p>
          {v.message && <p className="lsy-muted" role="status">{v.message}</p>}
          <dl className="lsy-facts">
            <dt>This PC</dt><dd>{plural(v.localMachines)}</dd>
            <dt>Online</dt><dd>{v.onlineMachines == null ? 'Not known yet' : plural(v.onlineMachines)}</dd>
            <dt>Last online update</dt><dd>{when(v.updatedAt)}</dd>
            {v.revision > 0 && <><dt>Online version</dt><dd>{v.revision}</dd></>}
          </dl>
          <div className="lsy-row">
            <button type="button" className="ls-btn ls-btn-primary" disabled={v.busy || v.paused || v.status === 'conflict'} onClick={() => safe(sync.run)} data-testid="button-loom-sync-now"><RefreshCw size={13} /> Sync now</button>
            <button type="button" className="ls-btn" disabled={v.busy && v.status !== 'offline'} onClick={() => safe(() => sync.pause(!v.paused))} data-testid="button-loom-sync-pause">
              {v.paused ? <><Play size={13} /> Resume auto sync</> : <><Pause size={13} /> Pause auto sync</>}
            </button>
            <button type="button" className="ls-btn" disabled={v.busy && v.status !== 'offline'} onClick={() => safe(() => sync.download())} data-testid="button-loom-download-backup"><Download size={13} /> Download this PC backup</button>
          </div>
          {v.status === 'conflict' && <p className="lsy-muted">Choose which copy to keep in the notice below the page header.</p>}
          <p className="lsy-sub">Recovery copies on this PC</p>
          {v.recoveries.length === 0 ? <p className="lsy-muted">None saved yet. A copy is saved here before any replacement.</p> : (
            <ul className="lsy-list">
              {v.recoveries.map((r) => (
                <li key={r.id}>
                  <span><strong>{r.label}</strong><span className="lsy-muted"> · {when(r.createdAt)} · {plural(r.machines)}</span></span>
                  <span className="lsy-row">
                    <button type="button" className="ls-btn" disabled={v.busy && v.status !== 'offline'} onClick={() => safe(() => sync.download(r.id))} aria-label={`Download recovery copy ${r.label}`} data-testid={`button-loom-recover-download-${r.id}`}><Download size={13} /> Download</button>
                    <button type="button" className="ls-btn" disabled={v.busy && v.status !== 'offline'} onClick={() => restore(r.id, r.machines, r.createdAt)} aria-label={`Restore recovery copy ${r.label} on this PC`} data-testid={`button-loom-recover-${r.id}`}><RotateCcw size={13} /> Restore this PC copy</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

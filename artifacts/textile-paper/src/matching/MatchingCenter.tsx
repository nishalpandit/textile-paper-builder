import './matching-center.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Plus, Save, Trash2 } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import type { LibraryYarn } from '../yarn-library-store';
import { createMatchingChart, useMatchingStore, type MatchingChart, type MatchingRow } from './matching-store';

type Props = { yarns: LibraryYarn[]; onDirtyChange?: (dirty: boolean) => void };
type Pending = { kind: 'leave'; action: () => void } | { kind: 'delete'; id: string } | null;

const COUNTS = Array.from({ length: 12 }, (_, i) => i + 1);
const yarnLabel = (y: { name: string; denier: number | string | null }) => `${y.name}${y.denier !== null && y.denier !== '' ? ` — ${y.denier}D` : ''}`;
const sameChart = (a: MatchingChart, b: MatchingChart) => JSON.stringify(a) === JSON.stringify(b);
const fmtDate = (s: string) => { const d = new Date(s); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };

export default function MatchingCenter({ yarns, onDirtyChange }: Props) {
  const { charts, error, save, remove } = useMatchingStore();
  const [weft, setWeft] = useState<number | null>(null);
  const [draft, setDraft] = useState<MatchingChart | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);

  const stored = draft ? charts.find(c => c.id === draft.id) ?? null : null;
  const dirty = !!draft && (!stored || !sameChart(stored, draft));

  const dirtyRef = useRef(onDirtyChange);
  dirtyRef.current = onDirtyChange;
  useEffect(() => { dirtyRef.current?.(dirty); }, [dirty]);
  useEffect(() => () => dirtyRef.current?.(false), []);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const totals = useMemo(() => charts.reduce<Record<number, number>>((t, c) => { t[c.weftCount] = (t[c.weftCount] ?? 0) + 1; return t; }, {}), [charts]);
  const history = useMemo(() => weft == null ? [] : charts.filter(c => c.weftCount === weft).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [charts, weft]);

  const guard = (action: () => void) => { if (dirty) setPending({ kind: 'leave', action }); else action(); };
  const openCount = (n: number) => guard(() => { setWeft(n); setDraft(null); setSaveError(null); });
  const newChart = () => guard(() => { if (weft == null) return; setDraft(createMatchingChart(weft, charts)); setSaveError(null); });
  const openChart = (c: MatchingChart) => guard(() => { setDraft(structuredClone(c)); setSaveError(null); });
  const back = () => guard(() => { setWeft(null); setDraft(null); setSaveError(null); });

  const setRowYarn = (index: number, yarnId: string) => setDraft(d => {
    if (!d) return d;
    const rows = d.rows.map((r, i): MatchingRow => {
      if (i !== index) return r;
      if (!yarnId) return { ...r, yarnId: '', yarnName: '', denier: '', color: '', shadeNo: '', lotNo: '' };
      if (yarnId === r.yarnId) return r;
      const y = yarns.find(x => x.id === yarnId);
      if (!y) return r;
      return { ...r, yarnId: y.id, yarnName: y.name, denier: y.denier == null ? '' : String(y.denier), color: y.color ?? '', shadeNo: y.shadeNo ?? '', lotNo: y.lotNo ?? '' };
    });
    return { ...d, rows };
  });

  const doSave = () => {
    if (!draft) return;
    const now = new Date().toISOString();
    const next = { ...draft, matchingNo: draft.matchingNo.trim(), name: draft.name.trim(), updatedAt: now };
    const err = save(next);
    setSaveError(err);
    if (!err) setDraft(next);
  };

  const confirm = () => {
    if (!pending) return;
    if (pending.kind === 'leave') { const a = pending.action; setPending(null); setDraft(null); a(); return; }
    const err = remove(pending.id);
    setSaveError(err);
    if (!err && draft?.id === pending.id) setDraft(null);
    setPending(null);
  };

  const errorBox = (error || saveError) && <div className="mc-error" role="alert" data-testid="status-matching-error">{saveError ?? error}</div>;
  const localLabel = <span className="mc-local" data-testid="text-matching-storage">Saved on this computer only</span>;

  const dialog = pending && (
    <Dialog.Root open onOpenChange={open => { if (!open) setPending(null); }}>
      <Dialog.Portal>
      <Dialog.Overlay className="mc-overlay" />
      <Dialog.Content className="mc-dialog-box">
        <Dialog.Title>{pending.kind === 'delete' ? 'Delete matching chart?' : 'Discard unsaved chart?'}</Dialog.Title>
        <Dialog.Description>{pending.kind === 'delete'
          ? `Matching ${charts.find(c => c.id === pending.id)?.matchingNo ?? ''} will be removed from this computer. This cannot be undone.`
          : 'This chart has changes that are not saved. Leaving now will discard them.'}</Dialog.Description>
        <div className="mc-dialog-actions">
          <button type="button" className="btn" data-testid="matching-dialog-cancel" onClick={() => setPending(null)} autoFocus>Cancel</button>
          <button type="button" className="btn mc-danger" data-testid="matching-dialog-confirm" onClick={confirm}>{pending.kind === 'delete' ? 'Delete' : 'Discard'}</button>
        </div>
      </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );

  if (weft == null) {
    return (
      <section className="mc" aria-label="Matching Center">
        <header className="mc-head">
          <div><h1>Matching Center</h1><p>Numbered yarn matching charts for 1–12 Weft. Designer papers are not changed.</p></div>
          {localLabel}
        </header>
        {errorBox}
        <div className="mc-grid" role="list" aria-label="Weft matching charts">
          {COUNTS.map(n => {
            const total = totals[n] ?? 0;
            return (
              <div role="listitem" key={n}>
                <button type="button" className="mc-card" data-testid={`matching-weft-${n}`} aria-label={`Open ${n} Weft matching charts, ${total} saved`} onClick={() => openCount(n)}>
                  <span className={`mc-count${total ? '' : ' is-empty'}`} data-testid={`matching-count-${n}`}>{total}</span>
                  <span className="mc-label">{n} Weft</span>
                  <span className="mc-mini" aria-hidden="true">
                    {Array.from({ length: n }, (_, i) => <span className="mc-mini-row" key={i}><b>{i + 1}</b><i /></span>)}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
        {dialog}
      </section>
    );
  }

  const libIds = new Set(yarns.map(y => y.id));
  return (
    <section className="mc" aria-label={`${weft} Weft matching charts`}>
      <div className="mc-bar">
        <button type="button" className="btn" data-testid="matching-back" onClick={back}><ArrowLeft size={14} aria-hidden="true" /> All Weft</button>
        <span className="mc-title">{weft} Weft matching</span>
        {localLabel}
      </div>
      {errorBox}
      <div className="mc-work">
        <div>
          {draft ? (
            <div className="mc-sheet">
              <div className="mc-bar">
                <span className="mc-title">{stored ? `Matching ${stored.matchingNo}` : 'New matching chart'}</span>
                <span className={`mc-badge${dirty ? '' : ' saved'}`} data-testid="matching-status">{!stored ? 'Draft — not saved' : dirty ? 'Unsaved changes' : `Saved ${fmtDate(stored.updatedAt)}`}</span>
                <button type="button" className="btn btn-primary" data-testid="matching-save" disabled={!dirty} onClick={doSave}><Save size={14} aria-hidden="true" /> Save chart</button>
              </div>
              <div className="mc-fields">
                <div><label htmlFor="mc-no">Matching No.</label>
                  <input id="mc-no" data-testid="matching-number" maxLength={40} autoComplete="off" value={draft.matchingNo} onChange={e => setDraft({ ...draft, matchingNo: e.target.value })} /></div>
                <div><label htmlFor="mc-name">Matching name (optional)</label>
                  <input id="mc-name" data-testid="matching-name" maxLength={100} autoComplete="off" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></div>
              </div>
              <table className="mc-table">
                <thead><tr><th>Weft</th><th>Yarn</th><th>Denier</th><th>Color</th><th>Shade No.</th><th>Lot No.</th></tr></thead>
                <tbody>
                  {draft.rows.map((r, i) => {
                    const missing = !!r.yarnId && !libIds.has(r.yarnId);
                    return (
                      <tr key={r.id} className={missing ? 'is-missing' : undefined}>
                        <td>{i + 1}</td>
                        <td>
                          <select aria-label={`Yarn for weft ${i + 1}`} data-testid={`matching-row-yarn-${i}`} value={r.yarnId} onChange={e => setRowYarn(i, e.target.value)}>
                            <option value="">Select yarn</option>
                            {missing && <option value={r.yarnId}>{yarnLabel({ name: r.yarnName, denier: r.denier })} (removed from library)</option>}
                            {yarns.map(y => <option key={y.id} value={y.id}>{yarnLabel(y)}</option>)}
                          </select>
                        </td>
                        <td data-testid={`matching-row-denier-${i}`}>{r.denier}</td>
                        <td data-testid={`matching-row-color-${i}`} title={r.color}>{r.color}</td>
                        <td data-testid={`matching-row-shade-${i}`}>{r.shadeNo}</td>
                        <td data-testid={`matching-row-lot-${i}`}>{r.lotNo}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="mc-note">Yarn details are copied from the Yarn Library when selected and stay with this chart.{yarns.length === 0 && ' The Yarn Library is empty — add yarns there first.'}</p>
            </div>
          ) : (
            <div className="mc-sheet"><p className="mc-note" data-testid="matching-empty-editor">{history.length ? 'Open a saved chart from the list, or start a new chart.' : `No ${weft} Weft matching charts yet. Start a new chart to begin.`}</p></div>
          )}
        </div>
        <aside className="mc-aside" aria-label="Saved matching charts">
          <button type="button" className="btn btn-primary" data-testid="matching-new" onClick={newChart}><Plus size={14} aria-hidden="true" /> New chart</button>
          {history.length === 0 ? <p className="mc-empty">No saved charts.</p> : (
            <ol className="mc-history">
              {history.map(c => (
                <li key={c.id}>
                  <button type="button" className="mc-item" data-testid={`matching-open-${c.id}`} aria-current={draft?.id === c.id ? 'true' : undefined} onClick={() => openChart(c)}>
                    <strong>{c.matchingNo}</strong>{c.name && <span>{c.name}</span>}<span>{fmtDate(c.updatedAt)}</span>
                  </button>
                  <button type="button" className="mc-del" data-testid={`matching-delete-${c.id}`} aria-label={`Delete matching ${c.matchingNo}`} title="Delete chart" onClick={() => setPending({ kind: 'delete', id: c.id })}><Trash2 size={13} aria-hidden="true" /></button>
                </li>
              ))}
            </ol>
          )}
        </aside>
      </div>
      {dialog}
    </section>
  );
}

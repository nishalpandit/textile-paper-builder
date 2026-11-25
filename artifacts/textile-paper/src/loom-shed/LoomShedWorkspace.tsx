import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  addLoomMachines, addLoomRow, estimateProduction, moveLoomMachine, moveLoomRow, readLoomShed,
  removeLoomMachine, removeLoomRow, renameLoomRow, saveLoomShed, updateLoomMachine,
  type LoomMachine, type LoomRow, type LoomShedState,
} from './loom-shed-model';
import './loom-shed.css';

type Dialog =
  | { kind: 'addRow' }
  | { kind: 'rename'; row: LoomRow }
  | { kind: 'addMachines'; row: LoomRow }
  | { kind: 'deleteRow'; row: LoomRow }
  | { kind: 'deleteMachine'; row: LoomRow; machine: LoomMachine }
  | { kind: 'machine'; row: LoomRow; machine: LoomMachine };

const STATUS_LABEL = { idle: 'Idle', running: 'Running', stopped: 'Stopped' } as const;

function Modal({ title, sub, small, onClose, children }: { title: string; sub?: string; small?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const returnTo = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input, select, textarea, button')?.focus();
    return () => { if (returnTo && document.contains(returnTo)) returnTo.focus(); };
  }, []);
  return createPortal(
    <div className="ls-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) closeRef.current(); }}>
      <div ref={ref} className={`ls-dialog${small ? ' is-small' : ''}`} role="dialog" aria-modal="true" aria-label={title}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); }
          if (e.key === 'Tab') {
            const controls = ref.current?.querySelectorAll<HTMLElement>('input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), [tabindex="0"]');
            const first = controls?.[0], last = controls?.[controls.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
          }
        }}>
        <h2>{title}</h2>
        {sub && <p className="ls-dialog-sub">{sub}</p>}
        {children}
      </div>
    </div>, document.body
  );
}

function Loom({ machine }: { machine: Pick<LoomMachine, 'beamColor' | 'beamYarn'> }) {
  const color = machine.beamColor || '';
  return (
    <div className="ls-loom" aria-hidden="true" style={{ ['--beam' as string]: color || '#cfd6e2' }}>
      <div className="ls-loom-side l" /><div className="ls-loom-side r" />
      {color && <div className="ls-loom-threads" />}
      <div className={`ls-beam${color ? '' : ' is-empty'}`} />
      <div className="ls-loom-bed" />
    </div>
  );
}

function fmtHours(h: number) {
  if (h < 24) return `${h.toFixed(1)} h`;
  return `${(h / 24).toFixed(1)} days (${h.toFixed(0)} h)`;
}

function MachineForm({ row, machine, yarnNames, readOnly, onSave, onDelete, onClose }: {
  row: LoomRow; machine: LoomMachine; yarnNames: string[]; readOnly: boolean;
  onSave: (draft: LoomMachine) => string | null; onDelete: () => void; onClose: () => void;
}) {
  const [draft, setDraft] = useState<LoomMachine>(() => ({ ...machine, stops: [...machine.stops] }));
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof LoomMachine>(key: K, value: LoomMachine[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const est = estimateProduction(machine);
  const text = (key: keyof LoomMachine, label: string, opts: { numeric?: boolean; full?: boolean; list?: string } = {}) => (
    <label className={`ls-field${opts.full ? ' full' : ''}`}>
      {label}
      <input value={String(draft[key] ?? '')} inputMode={opts.numeric ? 'decimal' : undefined} list={opts.list} disabled={readOnly}
        onChange={(e) => set(key, e.target.value as never)} data-testid={`input-loom-${String(key)}`} />
    </label>
  );
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (draft.status === 'stopped' && !draft.stopReason.trim()) { setError('Enter a stop reason for a stopped machine.'); return; }
    const err = onSave(draft);
    setError(err);
  };
  return (
    <Modal title={`Machine ${machine.number}`} sub={`${row.name}. Manual entries only, not connected to live machine data.`} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="ls-preview">
          <Loom machine={draft} />
          <div className="ls-yarn" style={{ ['--beam' as string]: draft.beamColor || 'transparent' }}>
            <span className="ls-chip" /><span><strong>{draft.beamYarn || 'No yarn set'}</strong>{draft.beamColor ? ` · ${draft.beamColor.toUpperCase()}` : ' · no beam color'}</span>
          </div>
        </div>
        <datalist id="ls-yarn-names">{yarnNames.map((n) => <option key={n} value={n} />)}</datalist>
        <div className="ls-grid">
          {text('beamYarn', 'Beam yarn', { list: 'ls-yarn-names' })}
          <label className="ls-field">Beam color
            <span className="ls-color-row">
              <input type="color" value={/^#[0-9a-f]{6}$/i.test(draft.beamColor) ? draft.beamColor : '#888888'} disabled={readOnly}
                onChange={(e) => set('beamColor', e.target.value)} aria-label="Beam color picker" data-testid="input-loom-beam-color" />
              <input value={draft.beamColor} disabled={readOnly} placeholder="#1f4e8c" aria-label="Beam color hex code" onChange={(e) => set('beamColor', e.target.value)} style={{ flex: 1, minWidth: 0 }} />
            </span>
          </label>
          {text('beamLength', 'Beam length (m)', { numeric: true })}
          {text('beamRemaining', 'Beam remaining (m)', { numeric: true })}
          {text('designNo', 'Design no.')}
          {text('party', 'Party')}
          {text('compatibleDesigns', 'Compatible designs', { full: true })}
          {text('rpm', 'RPM', { numeric: true })}
          {text('picksPerInch', 'Picks per inch', { numeric: true })}
          {text('efficiency', 'Efficiency (%)', { numeric: true })}
          {text('hoursPerDay', 'Run hours per day', { numeric: true })}
          {text('pendingMeters', 'Pending meters', { numeric: true })}
          <label className="ls-field">Status
            <select value={draft.status} disabled={readOnly} onChange={(e) => set('status', e.target.value as LoomMachine['status'])} data-testid="select-loom-status">
              <option value="idle">Idle</option><option value="running">Running</option><option value="stopped">Stopped</option>
            </select>
          </label>
          {draft.status === 'stopped' && (
            <label className="ls-field full" data-invalid={error && !draft.stopReason.trim() ? '' : undefined}>Stop reason (required)
              <input value={draft.stopReason} disabled={readOnly} onChange={(e) => set('stopReason', e.target.value)} data-testid="input-loom-stop-reason" />
            </label>
          )}
        </div>
        <div className="ls-estimate" data-testid="text-loom-estimate">
          <strong>Estimate from saved production entries</strong>
          <span>Average daily running hours; no shift calendar or live production readings.</span>
          <span>Output: {est.metersPerHour != null ? `${est.metersPerHour.toFixed(2)} m/hour` : 'not available'}</span>
          <span>Remaining run time: {est.remainingRunHours != null ? fmtHours(est.remainingRunHours) : 'not available'}</span>
          <span>Projected completion: {est.completionAt ? new Date(est.completionAt).toLocaleString() : 'no projected date'}</span>
          {est.downtimeMinutes > 0 && <span>Recorded downtime: {Math.round(est.downtimeMinutes)} min</span>}
          {est.warning && <span className="ls-warn">{est.warning}</span>}
          {machine.stops.length > 0 && <ul className="ls-stops">{machine.stops.slice(-5).reverse().map((s) => (
            <li key={s.id}>{s.reason}: {new Date(s.startedAt).toLocaleString()} to {s.endedAt ? new Date(s.endedAt).toLocaleString() : 'ongoing'}</li>
          ))}</ul>}
        </div>
        {error && <p className="ls-error" role="alert">{error}</p>}
        <div className="ls-actions">
          <button type="button" className="ls-btn ls-btn-danger" onClick={onDelete} disabled={readOnly} style={{ marginRight: 'auto' }}><Trash2 size={14} /> Delete machine</button>
          <button type="button" className="ls-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="ls-btn ls-btn-primary" disabled={readOnly} data-testid="button-save-loom-machine">Save machine</button>
        </div>
      </form>
    </Modal>
  );
}

export default function LoomShedWorkspace({ yarnNames }: { yarnNames: string[] }) {
  const [initial] = useState(() => readLoomShed());
  const [shed, setShed] = useState<LoomShedState>(initial.state);
  const blocked = initial.blocked;
  const [loadError] = useState(initial.error);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [flash, setFlash] = useState(false);
  const [rowName, setRowName] = useState('');
  const [count, setCount] = useState('8');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(false), 1200); return () => clearTimeout(t); }, [flash]);

  const commit = (fn: (s: LoomShedState) => LoomShedState): string | null => {
    if (blocked) return 'Loom shed is read-only because saved data could not be read.';
    let next: LoomShedState;
    try { next = fn(shed); } catch (e) { return e instanceof Error ? e.message : 'Could not apply change.'; }
    const err = saveLoomShed(next);
    if (err) return err;
    setShed(next); setSavedAt(new Date()); setFlash(true);
    return null;
  };
  const close = () => { setDialog(null); setFormError(null); };
  const open = (d: Dialog) => {
    setFormError(null);
    if (d.kind === 'addRow') { setRowName(''); setCount('8'); }
    if (d.kind === 'rename') setRowName(d.row.name);
    if (d.kind === 'addMachines') setCount('1');
    setDialog(d);
  };
  const run = (fn: (s: LoomShedState) => LoomShedState) => { const err = commit(fn); if (err) setFormError(err); else close(); };
  const quick = (fn: (s: LoomShedState) => LoomShedState) => { const err = commit(fn); setFormError(err); };
  const parseCount = () => { const n = Number(count); return Number.isInteger(n) && n >= 1 && n <= 200 ? n : null; };
  const total = shed.rows.reduce((n, r) => n + r.machines.length, 0);

  return (
    <section className="loom-shed" data-testid="loom-shed" aria-labelledby="loom-shed-title">
      <div className="ls-head">
        <div>
          <h1 id="loom-shed-title">Loom Shed</h1>
          <p>Arrange your machine rows and see each installed warp beam by its yarn color. All values are entered by hand; nothing here reads live machine data or links job cards automatically.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className={`ls-save${flash ? ' is-flash' : ''}`} role="status" data-testid="status-loom-save">
            <span className="ls-save-dot" />{blocked ? 'Read-only' : savedAt ? `Saved on this computer ${savedAt.toLocaleTimeString()}` : 'Saved on this computer'}
          </span>
          {shed.rows.length > 0 && <button type="button" className="ls-btn ls-btn-primary" disabled={blocked} onClick={() => open({ kind: 'addRow' })} data-testid="button-add-loom-row"><Plus size={14} /> Add row</button>}
        </div>
      </div>

      {blocked && <div className="ls-alert" role="alert">Saved loom shed data could not be read{loadError ? `: ${loadError}` : '.'} Nothing has been changed or overwritten. Editing is disabled until this is resolved.</div>}
      {!blocked && loadError && <div className="ls-alert" role="alert">{loadError}</div>}
      {formError && !dialog && <div className="ls-alert" role="alert">{formError}</div>}
      {total > 0 && <p className="ls-note">{shed.rows.length} {shed.rows.length === 1 ? 'row' : 'rows'}, {total} {total === 1 ? 'machine' : 'machines'}. Click a machine to edit its beam, design and production entries.</p>}

      {shed.rows.length === 0 && !blocked && (
        <div className="ls-empty">
          <h2>No machine rows yet</h2>
          <p>Create your first row, like "Row A - Rapier", and choose how many looms stand in it. Machines are numbered automatically.</p>
          <button type="button" className="ls-btn ls-btn-primary" onClick={() => open({ kind: 'addRow' })} data-testid="button-add-loom-row"><Plus size={14} /> Create first row</button>
        </div>
      )}

      {shed.rows.map((row, ri) => (
        <section className="ls-row" key={row.id} aria-label={row.name} data-testid={`loom-row-${row.id}`}>
          <div className="ls-row-head">
            <h2 className="ls-row-name">{row.name}<span className="ls-row-count">{row.machines.length} {row.machines.length === 1 ? 'machine' : 'machines'}</span></h2>
            <button type="button" className="ls-btn ls-icon" aria-label={`Move ${row.name} up`} disabled={blocked || ri === 0} onClick={() => quick((s) => moveLoomRow(s, row.id, -1))}><ArrowUp size={14} /></button>
            <button type="button" className="ls-btn ls-icon" aria-label={`Move ${row.name} down`} disabled={blocked || ri === shed.rows.length - 1} onClick={() => quick((s) => moveLoomRow(s, row.id, 1))}><ArrowDown size={14} /></button>
            <button type="button" className="ls-btn" disabled={blocked} onClick={() => open({ kind: 'rename', row })} data-testid={`button-rename-loom-row-${row.id}`}><Pencil size={13} /> Rename</button>
            <button type="button" className="ls-btn" disabled={blocked} onClick={() => open({ kind: 'addMachines', row })} data-testid={`button-add-loom-machines-${row.id}`}><Plus size={13} /> Machines</button>
            <button type="button" className="ls-btn ls-btn-danger" disabled={blocked} onClick={() => open({ kind: 'deleteRow', row })} data-testid={`button-delete-loom-row-${row.id}`}><Trash2 size={13} /> Delete row</button>
          </div>
          <div className="ls-floor">
            {row.machines.length === 0 && <p className="ls-meta">No machines in this row.</p>}
            {row.machines.map((m, mi) => (
              <div className="ls-cell" key={m.id}>
                <button type="button" className="ls-machine" data-testid={`loom-machine-${m.id}`} onClick={() => open({ kind: 'machine', row, machine: m })}
                  aria-label={`Machine ${m.number}, ${STATUS_LABEL[m.status]}, beam ${m.beamYarn || 'no yarn'}${m.beamColor ? ` color ${m.beamColor}` : ''}. Open details`}
                  style={{ ['--beam' as string]: m.beamColor || 'transparent' }}>
                  <span className="ls-machine-top">
                    <span className="ls-machine-no">M{m.number}</span>
                    <span className={`ls-status ls-status-${m.status}`}>{STATUS_LABEL[m.status]}</span>
                  </span>
                  <Loom machine={m} />
                  <span className="ls-yarn"><span className="ls-chip" style={m.beamColor ? undefined : { background: 'transparent', borderStyle: 'dashed' }} /><span>{m.beamYarn || 'No beam yarn'}</span></span>
                  <span className="ls-meta">{m.designNo ? `Design ${m.designNo}` : 'No design'}{m.beamRemaining ? ` · ${m.beamRemaining} m left` : ''}</span>
                  {m.status === 'stopped' && m.stopReason && <span className="ls-meta" style={{ color: '#a3322a' }}>{m.stopReason}</span>}
                </button>
                <div className="ls-move">
                  <button type="button" className="ls-btn" aria-label={`Move machine ${m.number} left`} disabled={blocked || mi === 0} onClick={() => quick((s) => moveLoomMachine(s, row.id, m.id, -1))}><ArrowLeft size={13} /></button>
                  <button type="button" className="ls-btn" aria-label={`Move machine ${m.number} right`} disabled={blocked || mi === row.machines.length - 1} onClick={() => quick((s) => moveLoomMachine(s, row.id, m.id, 1))}><ArrowRight size={13} /></button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      {dialog?.kind === 'addRow' && (
        <Modal title="New machine row" sub="Machines receive the next free numbers across the shed." small onClose={close}>
          <form onSubmit={(e) => { e.preventDefault(); const n = parseCount(); if (!rowName.trim()) return setFormError('Enter a row name.'); if (!n) return setFormError('Number of machines must be a whole number from 1 to 200.'); run((s) => addLoomRow(s, rowName.trim(), n)); }} noValidate>
            <div className="ls-grid">
              <label className="ls-field full">Row name<input value={rowName} onChange={(e) => setRowName(e.target.value)} data-testid="input-loom-row-name" /></label>
              <label className="ls-field full">Number of machines<input value={count} inputMode="numeric" onChange={(e) => setCount(e.target.value)} data-testid="input-loom-row-count" /></label>
            </div>
            {formError && <p className="ls-error" role="alert">{formError}</p>}
            <div className="ls-actions"><button type="button" className="ls-btn" onClick={close}>Cancel</button><button type="submit" className="ls-btn ls-btn-primary" data-testid="button-save-loom-row">Create row</button></div>
          </form>
        </Modal>
      )}
      {dialog?.kind === 'rename' && (
        <Modal title="Rename row" small onClose={close}>
          <form onSubmit={(e) => { e.preventDefault(); if (!rowName.trim()) return setFormError('Enter a row name.'); run((s) => renameLoomRow(s, dialog.row.id, rowName.trim())); }} noValidate>
            <label className="ls-field">Row name<input value={rowName} onChange={(e) => setRowName(e.target.value)} data-testid="input-loom-row-rename" /></label>
            {formError && <p className="ls-error" role="alert">{formError}</p>}
            <div className="ls-actions"><button type="button" className="ls-btn" onClick={close}>Cancel</button><button type="submit" className="ls-btn ls-btn-primary" data-testid="button-save-loom-row-rename">Save name</button></div>
          </form>
        </Modal>
      )}
      {dialog?.kind === 'addMachines' && (
        <Modal title={`Add machines to ${dialog.row.name}`} small onClose={close}>
          <form onSubmit={(e) => { e.preventDefault(); const n = parseCount(); if (!n) return setFormError('Number of machines must be a whole number from 1 to 200.'); run((s) => addLoomMachines(s, dialog.row.id, n)); }} noValidate>
            <label className="ls-field">Number of machines<input value={count} inputMode="numeric" onChange={(e) => setCount(e.target.value)} data-testid="input-loom-add-count" /></label>
            {formError && <p className="ls-error" role="alert">{formError}</p>}
            <div className="ls-actions"><button type="button" className="ls-btn" onClick={close}>Cancel</button><button type="submit" className="ls-btn ls-btn-primary" data-testid="button-save-loom-add-machines">Add machines</button></div>
          </form>
        </Modal>
      )}
      {dialog?.kind === 'deleteRow' && (
        <Modal title={`Delete ${dialog.row.name}?`} small onClose={close}>
          <p className="ls-dialog-sub">This permanently removes the row and {dialog.row.machines.length === 0 ? 'no machines' : `machines ${dialog.row.machines.map((m) => `M${m.number}`).join(', ')}`} with all their beam and stop records.</p>
          {formError && <p className="ls-error" role="alert">{formError}</p>}
          <div className="ls-actions"><button type="button" className="ls-btn" onClick={close}>Cancel</button><button type="button" className="ls-btn ls-btn-danger-solid" onClick={() => run((s) => removeLoomRow(s, dialog.row.id))} data-testid="button-confirm-delete-loom-row">Delete row</button></div>
        </Modal>
      )}
      {dialog?.kind === 'deleteMachine' && (
        <Modal title={`Delete machine ${dialog.machine.number}?`} small onClose={() => setDialog({ kind: 'machine', row: dialog.row, machine: dialog.machine })}>
          <p className="ls-dialog-sub">Machine M{dialog.machine.number} in {dialog.row.name}{dialog.machine.beamYarn ? ` (beam ${dialog.machine.beamYarn})` : ''} and its stop history will be removed permanently.</p>
          {formError && <p className="ls-error" role="alert">{formError}</p>}
          <div className="ls-actions"><button type="button" className="ls-btn" onClick={() => setDialog({ kind: 'machine', row: dialog.row, machine: dialog.machine })}>Cancel</button><button type="button" className="ls-btn ls-btn-danger-solid" onClick={() => run((s) => removeLoomMachine(s, dialog.row.id, dialog.machine.id))} data-testid="button-confirm-delete-loom-machine">Delete machine</button></div>
        </Modal>
      )}
      {dialog?.kind === 'machine' && (
        <MachineForm row={dialog.row} machine={dialog.machine} yarnNames={yarnNames} readOnly={blocked} onClose={close}
          onDelete={() => setDialog({ kind: 'deleteMachine', row: dialog.row, machine: dialog.machine })}
          onSave={(draft) => { const err = commit((s) => updateLoomMachine(s, dialog.row.id, dialog.machine.id, draft)); if (!err) close(); return err; }} />
      )}
    </section>
  );
}

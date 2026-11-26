import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, LayoutGrid, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  addLoomMachines, addLoomRow, estimateProduction, moveLoomRow, readLoomShed,
  removeLoomMachine, removeLoomRow, renameLoomRow, saveLoomShed, updateLoomMachine, updateLoomRowLayout,
  addLoomLine, getLoomLineMachines, getLoomLines, updateLoomLineLayout, type LoomLine,
  getLoomWarpBands, getLoomWarpColors, validateLoomWarpColors,
  type LoomMachine, type LoomWarpColor, type LoomOrientation, type LoomRow, type LoomShedState, type LoomSide,
} from './loom-shed-model';
import './loom-shed.css';
import LoomSyncControls, { LoomSyncConflict } from './LoomSyncControls';
import { setLoomDraftOpen } from './loom-sync-context';
import type { LibraryYarn } from '../yarn-library-store';
import { chooseWarpYarn, warpYarnSuggestions } from './loom-warp-library';
import YarnInput from '../YarnInput';

type Dialog =
  | { kind: 'addRow' }
  | { kind: 'rename'; row: LoomRow }
  | { kind: 'addMachines'; row: LoomRow; lineId?: string }
  | { kind: 'addLine'; row: LoomRow }
  | { kind: 'deleteRow'; row: LoomRow }
  | { kind: 'layout'; row: LoomRow; lineId?: string }
  | { kind: 'history'; row: LoomRow; machine: LoomMachine }
  | { kind: 'deleteMachine'; row: LoomRow; machine: LoomMachine }
  | { kind: 'machine'; row: LoomRow; machine: LoomMachine };

const STATUS_LABEL = { idle: 'Idle', running: 'Running', stopped: 'Stopped' } as const;
type Facing = 'down' | 'up' | 'left' | 'right';
const sideLabel = (o: LoomOrientation, side: LoomSide) =>
  o === 'horizontal' ? (side === 'A' ? 'Side A, top line' : 'Side B, bottom line') : (side === 'A' ? 'Side A, left line' : 'Side B, right line');
const facingFor = (o: LoomOrientation, side: LoomSide): Facing =>
  o === 'horizontal' ? (side === 'A' ? 'up' : 'down') : (side === 'A' ? 'left' : 'right');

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

type WarpSource = Pick<LoomMachine, 'id' | 'beamYarn' | 'beamColor' | 'warpColors'>;
const HEX = /^#[0-9a-f]{6}$/i;
type Band = { color: string; start: number; end: number };
/** Hard-stop gradient across the beam width; null when nothing has a usable color. */
function bandFill(bands: Band[]): string | null {
  if (!bands.some((b) => HEX.test(b.color))) return null;
  return `linear-gradient(90deg, ${bands.map((b) => { const c = HEX.test(b.color) ? b.color : '#cfd6e2'; return `${c} ${b.start}% ${b.end}%`; }).join(', ')})`;
}
function warpFill(m: WarpSource) { return bandFill(getLoomWarpBands(m)); }
const warpShare = (percentage: number) => percentage < 0.1 ? '<0.1%' : `${Number(percentage.toFixed(1))}%`;
const warpYarnLabel = (warp: LoomWarpColor) => {
  const specification = [warp.denier, warp.filament, warp.tpm];
  return `${specification.some(Boolean) ? `${specification.map(v => v?.trim() || '—').join('/')} — ` : ''}${warp.yarn || 'No beam yarn'}`;
};
function warpSummary(m: WarpSource) {
  const bands = getLoomWarpBands(m);
  return bands.map((b) => `${warpYarnLabel(b)} ${b.color || 'no color'}${bands.length > 1 ? ` ${warpShare(b.percentage)}` : ''}`).join(', ');
}

function Loom({ fill, facing = 'down', pannaCount = 1 }: { fill: string | null; facing?: Facing; pannaCount?: 1 | 2 | 3 }) {
  const beam = () => <>
    {fill && <div className="ls-loom-threads" />}
    <div className={`ls-beam${fill ? '' : ' is-empty'}`} />
  </>;
  return (
    <div className="ls-loom-wrap" data-facing={facing} data-pannas={pannaCount}
      style={{ ['--panna-count' as string]: pannaCount }} aria-hidden="true">
    <div className="ls-loom" style={{ ['--beam-fill' as string]: fill ?? 'linear-gradient(#cfd6e2, #cfd6e2)' }}>
      <div className="ls-loom-side l" /><div className="ls-loom-side r" />
      {pannaCount === 1 ? beam() : (
        <div className="ls-panna-bank">
          {Array.from({ length: pannaCount }, (_, index) => <div className="ls-panna-unit" key={index} data-panna={index + 1}>{beam()}</div>)}
        </div>
      )}
      <div className="ls-loom-bed" />
    </div>
    </div>
  );
}

function fmtHours(h: number) {
  if (h < 24) return `${h.toFixed(1)} h`;
  return `${(h / 24).toFixed(1)} days (${h.toFixed(0)} h)`;
}

function MachineForm({ row, machine, yarns, readOnly, onSave, onDelete, onClose }: {
  row: LoomRow; machine: LoomMachine; yarns: LibraryYarn[]; readOnly: boolean;
  onSave: (draft: LoomMachine) => string | null; onDelete: () => void; onClose: () => void;
}) {
  const [draft, setDraft] = useState<LoomMachine>(() => ({ ...machine, stops: [...machine.stops] }));
  const [machineNumber, setMachineNumber] = useState(String(machine.number));
  const [error, setError] = useState<string | null>(null);
  const [colors, setColors] = useState<LoomWarpColor[]>(() => getLoomWarpColors(machine).map((c) => ({ ...c })));
  const suggestions = warpYarnSuggestions(yarns);
  const [queries, setQueries] = useState<Record<string, string>>({});
  const setColor = (i: number, patch: Partial<LoomWarpColor>) => {
    setError(null);
    setColors((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  };
  const addColor = () => {
    setError(null);
    setColors((cs) => [...cs, { id: crypto.randomUUID(), yarn: '', color: '#6b7f99', ends: '' }]);
  };
  const previewSource: WarpSource = { id: machine.id, beamYarn: draft.beamYarn, beamColor: draft.beamColor, warpColors: colors };
  const bands = getLoomWarpBands(previewSource);
  const multi = colors.length > 1;
  const endsValid = colors.every((c) => /^\d+$/.test(c.ends.trim()) && Number(c.ends) > 0 && Number(c.ends) <= 1e9);
  const totalEnds = endsValid ? colors.reduce((n, c) => n + Number(c.ends), 0) : null;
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
    const number = Number(machineNumber.trim());
    if (!/^\d+$/.test(machineNumber.trim()) || !Number.isSafeInteger(number) || number < 1 || number > 1e9) {
      setError('Enter a whole machine number from 1 to 1000000000.');
      return;
    }
    if (draft.status === 'stopped' && !draft.stopReason.trim()) { setError('Enter a stop reason for a stopped machine.'); return; }
    const warpChanged = JSON.stringify(colors) !== JSON.stringify(getLoomWarpColors(machine));
    const originals = getLoomWarpColors(machine);
    const unselected = colors.findIndex(color => {
      const original = originals.find(item => item.id === color.id);
      return JSON.stringify(color) !== JSON.stringify(original)
        && !yarns.some(yarn => yarn.id === color.libraryYarnId);
    });
    if (unselected >= 0) { setError(`Choose a yarn from Yarn Library suggestions for warp color ${unselected + 1}.`); return; }
    const warpError = validateLoomWarpColors(colors);
    if (warpError) { setError(warpError); return; }
    const legacySingle = machine.warpColors === undefined && !warpChanged;
    const err = onSave(legacySingle
      ? { ...draft, number, beamYarn: colors[0].yarn, beamColor: colors[0].color }
      : { ...draft, number, warpColors: colors.map((c) => ({ ...c, yarn: c.yarn.trim(), ends: c.ends.trim() })) });
    setError(err);
  };
  return (
    <Modal title={`Machine ${machine.number}`} sub={`${row.name}. Manual entries only, not connected to live machine data.`} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="ls-preview">
          <Loom fill={bandFill(bands)} pannaCount={draft.pannaCount ?? 1} />
          <div className="ls-legend" data-testid="list-loom-warp-legend">
            {multi && !endsValid && <span className="ls-warn">Provisional preview: equal stripes until every Ends value is filled.</span>}
            {bands.map((b) => (
              <span key={b.id} className="ls-legend-item">
                <span className="ls-chip" style={{ background: HEX.test(b.color) ? b.color : 'transparent', borderStyle: HEX.test(b.color) ? undefined : 'dashed' }} />
                <span><strong>{warpYarnLabel(b)}</strong> · {b.color ? b.color.toUpperCase() : 'no color'} · {multi && !endsValid ? 'provisional' : warpShare(b.percentage)}{b.ends ? ` · ${b.ends} ends` : ''}</span>
              </span>
            ))}
            <span className="ls-meta" data-testid="text-loom-warp-total">{totalEnds != null ? `Total ends: ${totalEnds}` : multi ? 'Total ends: fill Ends for every color' : 'Ends not entered'}</span>
          </div>
        </div>
        <div className="ls-grid">
          <label className="ls-field full">Machine number
            <input value={machineNumber} inputMode="numeric" disabled={readOnly}
              onChange={(e) => setMachineNumber(e.target.value)} data-testid="input-loom-machine-number" />
            <span className="ls-meta">Use a unique number within this factory. Another factory can have the same machine number. Records stay with this machine.</span>
          </label>
          <label className="ls-field full">Panna / Beam count
            <select value={draft.pannaCount ?? 1} disabled={readOnly}
              onChange={(e) => set('pannaCount', Number(e.target.value) as 1 | 2 | 3)}
              data-testid="select-loom-panna-count">
              <option value="1">1 Panna — 1 beam</option>
              <option value="2">2 Pannas — 2 beams</option>
              <option value="3">3 Pannas — 3 beams</option>
            </select>
            <span className="ls-meta">One machine card expands to show all its beams. Fabric Width is the width of one panna; production calculations are unchanged.</span>
          </label>
          <fieldset className="ls-warp full">
            <legend>Warp colors on this beam</legend>
            <span className="ls-meta">Choose a yarn from Yarn Library. Suggestions show Denier / Filament / TPM — Yarn Name; details are copied automatically. Missing library details appear as —. {multi ? 'Each color needs whole Ends; stripes follow the Ends share.' : 'One color fills the whole beam. Ends may stay blank.'}</span>
            {yarns.length === 0 && <span className="ls-warn">No library yarns available. Add yarns in Yarn Library first.</span>}
            {colors.map((c, i) => (
              <div className="ls-warp-row" key={c.id}>
                <span className="ls-warp-index">{i + 1}</span>
                <label className="ls-field">Library Yarn *
                  <YarnInput plain libraryOnly label={`Warp ${i + 1} library yarn`}
                    value={queries[c.id] ?? (suggestions.find(s => s.yarn.id === c.libraryYarnId)?.label ?? (c.yarn ? warpYarnLabel(c) : ''))}
                    suggestions={suggestions.map(s => ({ ...s.yarn, value: s.label }))}
                    disabled={readOnly}
                    onChange={(value) => {
                      setQueries(q => ({ ...q, [c.id]: value }));
                      const selected = suggestions.find(s => s.label === value);
                      setColor(i, selected ? chooseWarpYarn(c, selected.yarn)
                        : { yarn: value, libraryYarnId: undefined, denier: undefined, filament: undefined, tpm: undefined });
                    }}
                    testId={i === 0 ? 'input-loom-beamYarn' : `input-loom-warp-yarn-${i}`} />
                </label>
                <label className="ls-field">Color
                  <span className="ls-color-row">
                    <input type="color" value={HEX.test(c.color) ? c.color : '#888888'} disabled={readOnly} aria-label={`Warp color ${i + 1} picker`}
                      onChange={(e) => setColor(i, { color: e.target.value })} data-testid={i === 0 ? 'input-loom-beam-color' : `input-loom-warp-color-${i}`} />
                    <input value={c.color} disabled={readOnly} placeholder="#1f4e8c" aria-label={`Warp color ${i + 1} hex code`}
                      onChange={(e) => setColor(i, { color: e.target.value })} data-testid={`input-loom-warp-hex-${i}`} style={{ flex: 1, minWidth: 0 }} />
                  </span>
                </label>
                <label className="ls-field">Ends
                  <input value={c.ends} inputMode="numeric" disabled={readOnly} onChange={(e) => setColor(i, { ends: e.target.value })} data-testid={`input-loom-warp-ends-${i}`} />
                </label>
                <button type="button" className="ls-btn ls-icon ls-btn-danger" disabled={readOnly || colors.length === 1} aria-label={`Remove warp color ${i + 1}`}
                  onClick={() => { setError(null); setColors((cs) => cs.filter((_, j) => j !== i)); }} data-testid={`button-remove-warp-color-${i}`}><Trash2 size={14} /></button>
              </div>
            ))}
            <button type="button" className="ls-btn" disabled={readOnly || colors.length >= 100} onClick={addColor} data-testid="button-add-warp-color" style={{ justifySelf: 'start' }}><Plus size={14} /> Add warp color</button>
          </fieldset>
          {text('beamLength', 'Beam length (m)', { numeric: true })}
          {text('beamRemaining', 'Beam remaining (m)', { numeric: true })}
          {text('designNo', 'Design no.')}
          {text('party', 'Party')}
          {text('compatibleDesigns', 'Compatible designs', { full: true })}
          {text('rpm', 'RPM', { numeric: true })}
          {text('fabricWidth', 'Fabric Width', { numeric: true })}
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

function WarpLabel({ machine }: { machine: WarpSource }) {
  const bands = getLoomWarpBands(machine);
  const multi = bands.length > 1;
  return (
    <span className="ls-warp-label" title={warpSummary(machine)}>
      {bands.slice(0, 4).map((b) => (
        <span className="ls-yarn" key={b.id}>
          <span className="ls-chip" style={{ background: HEX.test(b.color) ? b.color : 'transparent', borderStyle: HEX.test(b.color) ? undefined : 'dashed' }} />
          <span>{warpYarnLabel(b)}{multi ? ` ${warpShare(b.percentage)}` : ''}</span>
        </span>
      ))}
      {bands.length > 4 && <span className="ls-meta">+{bands.length - 4} more colors</span>}
    </span>
  );
}

type CardField = 'rpm' | 'fabricWidth';
function MachineCell({ row, machine: m, index, onOpen, onHistory, onValue, readOnly }: {
  row: LoomRow; machine: LoomMachine; index: number;
  onOpen: () => void; onHistory: () => void;
  onValue: (field: CardField, value: string) => void; readOnly: boolean;
}) {
  return (
    <div className="ls-cell" data-pannas={m.pannaCount ?? 1} style={{ ['--panna-count' as string]: m.pannaCount ?? 1 }}>
      <div className="ls-machine" data-testid={`loom-machine-${m.id}`} onClick={onOpen}>
        <button type="button" className="ls-machine-top"
          aria-label={`Machine ${m.number}, ${m.pannaCount ?? 1} panna${(m.pannaCount ?? 1) > 1 ? 's' : ''}, ${sideLabel(row.orientation, m.side)} position ${index + 1}, ${STATUS_LABEL[m.status]}, beam ${warpSummary(m)}. Open details`}>
          <span className="ls-machine-no">M{m.number}</span>
          <WarpLabel machine={m} />
        </button>
        <Loom fill={warpFill(m)} facing={facingFor(row.orientation, m.side)} pannaCount={m.pannaCount ?? 1} />
        <span className="ls-machine-beam">
          <span className="ls-machine-stat" title="Remaining warp in metres. Order-based calculation will be added later.">
            <strong>{m.beamRemaining.trim() || '—'}</strong>
            <span>Warp (m)</span>
          </span>
          <label className="ls-machine-stat" title="Enter RPM directly. Changes are saved automatically." onClick={(e) => e.stopPropagation()}>
            <input className="ls-rpm-input" value={m.rpm} inputMode="decimal" placeholder="—"
              aria-label={`RPM for machine ${m.number}`} disabled={readOnly}
              data-testid={`input-loom-card-rpm-${m.id}`}
              onChange={(e) => onValue('rpm', e.target.value)}
              onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); }} />
            <span>RPM</span>
          </label>
          <label className="ls-machine-stat" title="Enter Fabric Width directly. Changes are saved automatically." onClick={(e) => e.stopPropagation()}>
            <input className="ls-rpm-input" value={m.fabricWidth ?? ''} inputMode="decimal" placeholder="—"
              aria-label={`Fabric Width for machine ${m.number}`} disabled={readOnly}
              data-testid={`input-loom-card-width-${m.id}`}
              onChange={(e) => onValue('fabricWidth', e.target.value)}
              onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); }} />
            <span>Fabric Width</span>
          </label>
          <span className="ls-machine-stat" title="D.A. Pick will be connected when the order workflow is defined.">
            <strong>—</strong>
            <span>D.A. Pick</span>
          </span>
        </span>
        <span className="ls-meta">{m.designNo ? `Design ${m.designNo}` : 'No design'}</span>
        {m.status === 'stopped' && m.stopReason && <span className="ls-meta" style={{ color: '#a3322a' }}>{m.stopReason}</span>}
      </div>
      <div className="ls-machine-actions">
        <button type="button" className={`ls-btn ls-machine-status ls-status-${m.status}`} onClick={onOpen}
          aria-label={`Machine ${m.number}: ${STATUS_LABEL[m.status]}. Open status settings`}
          data-testid={`button-loom-status-${m.id}`}>{STATUS_LABEL[m.status]}</button>
        <button type="button" className="ls-btn" onClick={onHistory}
          aria-label={`Machine history for machine ${m.number}`}
          data-testid={`button-loom-history-${m.id}`}>Machine History</button>
      </div>
    </div>
  );
}

/** Display-only view of one line inside a factory; IDs for saving always come from the outer row. */
function lineView(row: LoomRow, line: LoomLine): LoomRow {
  return { ...row, name: line.name, orientation: line.orientation, machines: getLoomLineMachines(row, line.id) };
}

function FacingBlock({ row, sideKey, onOpen, onHistory, onValue, readOnly }: { row: LoomRow; sideKey: string; onOpen: (m: LoomMachine) => void; onHistory: (m: LoomMachine) => void; onValue: (m: LoomMachine, field: CardField, value: string) => void; readOnly: boolean }) {
  const sides: Record<LoomSide, LoomMachine[]> = { A: row.machines.filter((m) => m.side === 'A'), B: row.machines.filter((m) => m.side === 'B') };
  const slots = Math.max(1, sides.A.length, sides.B.length);
  const vertical = row.orientation === 'vertical';
  const line = (side: LoomSide) => (
    <div className="ls-side" data-side={side} data-testid={`loom-side-${sideKey}-${side}`} role="group" aria-label={`${sideLabel(row.orientation, side)}, ${sides[side].length} ${sides[side].length === 1 ? 'machine' : 'machines'}, facing the aisle`}>
      <span className="ls-side-label">{sideLabel(row.orientation, side)} · {sides[side].length}</span>
      {sides[side].length === 0 && <p className="ls-meta ls-side-empty">No machines on this side</p>}
      {sides[side].map((m, i) => <MachineCell key={m.id} row={row} machine={m} index={i} onOpen={() => onOpen(m)} onHistory={() => onHistory(m)} onValue={(field, value) => onValue(m, field, value)} readOnly={readOnly} />)}
    </div>
  );
  return (
    <div className="ls-floor">
      <div className="ls-facing" data-orientation={row.orientation} style={{ ['--slots' as string]: slots }}>
        {line('A')}
        <div className="ls-aisle" aria-hidden="true"><span>{vertical ? 'Aisle' : 'Aisle · machines face this walkway'}</span></div>
        {line('B')}
      </div>
    </div>
  );
}

function LayoutForm({ row, onSave, onClose }: { row: LoomRow; onSave: (o: LoomOrientation, a: Record<string, LoomSide>) => string | null; onClose: () => void }) {
  const [orientation, setOrientation] = useState<LoomOrientation>(row.orientation);
  const [assign, setAssign] = useState<Record<string, LoomSide>>(() => Object.fromEntries(row.machines.map((m) => [m.id, m.side])));
  const [error, setError] = useState<string | null>(null);
  const countA = row.machines.filter((m) => assign[m.id] === 'A').length;
  return (
    <Modal title={`Layout of ${row.name}`} sub="Choose the row direction and which line each machine stands on. Machines, numbers, beams and history are kept. To remove a machine, delete it separately." onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); setError(onSave(orientation, assign)); }} noValidate>
        <label className="ls-field">Direction
          <select value={orientation} onChange={(e) => setOrientation(e.target.value as LoomOrientation)} data-testid="select-loom-layout-direction">
            <option value="horizontal">Horizontal (lines above and below the aisle)</option>
            <option value="vertical">Vertical (lines left and right of the aisle)</option>
          </select>
        </label>
        <p className="ls-dialog-sub" style={{ marginTop: 10 }}>{sideLabel(orientation, 'A')}: {countA} · {sideLabel(orientation, 'B')}: {row.machines.length - countA}</p>
        <div className="ls-layout-list">
          {row.machines.map((m) => (
            <label key={m.id} className="ls-layout-item">
              <span className="ls-chip" style={{ background: warpFill(m) ?? 'transparent', borderStyle: warpFill(m) ? undefined : 'dashed' }} /><span className="ls-layout-no">M{m.number}</span><span className="ls-meta">{getLoomWarpColors(m).map((c) => c.yarn).filter(Boolean).join(' / ') || 'No beam yarn'}</span>
              <select value={assign[m.id]} aria-label={`Side for machine ${m.number}`} onChange={(e) => setAssign((a) => ({ ...a, [m.id]: e.target.value as LoomSide }))} data-testid={`select-loom-machine-side-${m.id}`}>
                <option value="A">{sideLabel(orientation, 'A')}</option><option value="B">{sideLabel(orientation, 'B')}</option>
              </select>
            </label>
          ))}
          {row.machines.length === 0 && <p className="ls-meta">No machines in this row.</p>}
        </div>
        {error && <p className="ls-error" role="alert">{error}</p>}
        <div className="ls-actions"><button type="button" className="ls-btn" onClick={onClose}>Cancel</button><button type="submit" className="ls-btn ls-btn-primary" data-testid="button-save-loom-layout">Save layout</button></div>
      </form>
    </Modal>
  );
}

export default function LoomShedWorkspace({ yarns = [] }: { yarns?: LibraryYarn[] }) {
  const [initial] = useState(() => readLoomShed());
  const [shed, setShed] = useState<LoomShedState>(initial.state);
  const blocked = initial.blocked;
  const [loadError] = useState(initial.error);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [flash, setFlash] = useState(false);
  const [rowName, setRowName] = useState('');
  const [count, setCount] = useState('8');
  const [countB, setCountB] = useState('4');
  const [direction, setDirection] = useState<LoomOrientation>('horizontal');
  const [addSide, setAddSide] = useState<LoomSide>('A');
  const [addLine, setAddLine] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Tell the sync engine while a form is open so remote updates never discard typed edits.
  const dialogOpen = dialog !== null;
  const dialogOpenRef = useRef(dialogOpen);
  dialogOpenRef.current = dialogOpen;
  useEffect(() => { setLoomDraftOpen(dialogOpen); return () => setLoomDraftOpen(false); }, [dialogOpen]);
  // Hydrate from storage after the engine applied an online copy. Read only; never re-save here.
  // Same refresh is used for cloud updates, other windows on this PC, and after a form closes.
  // Read only; never saves or emits dirty events. Never replaces state while a draft is open.
  useEffect(() => {
    if (blocked) return;
    const refresh = () => {
      if (dialogOpenRef.current) return;
      const next = readLoomShed();
      if (next.blocked || next.error) return;
      setShed((prev) => (JSON.stringify(prev) === JSON.stringify(next.state) ? prev : next.state));
    };
    const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === 'loom-shed-v1') refresh(); };
    if (!dialogOpen) refresh();
    window.addEventListener('loom-shed-cloud-applied', refresh);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener('loom-shed-cloud-applied', refresh); window.removeEventListener('storage', onStorage); };
  }, [blocked, dialogOpen]);
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(false), 1200); return () => clearTimeout(t); }, [flash]);

  const commit = (fn: (s: LoomShedState) => LoomShedState): string | null => {
    if (blocked) return 'Loom shed is read-only because saved data could not be read.';
    let next: LoomShedState;
    const current = readLoomShed();
    if (current.blocked || JSON.stringify(current.state) !== JSON.stringify(shed)) {
      return 'Loom Shed changed in another window. Close this editor and reopen the machine before saving. Your draft has not been saved.';
    }
    try { next = fn(shed); } catch (e) { return e instanceof Error ? e.message : 'Could not apply change.'; }
    const err = saveLoomShed(next);
    if (err) return err;
    setShed(next); setSavedAt(new Date()); setFlash(true);
    return null;
  };
  const close = () => { setDialog(null); setFormError(null); };
  const open = (d: Dialog) => {
    setFormError(null);
    if (d.kind === 'addRow') { setRowName(''); setCount('4'); setCountB('4'); setDirection('horizontal'); }
    if (d.kind === 'rename') setRowName(d.row.name);
    if (d.kind === 'addMachines') { setCount('1'); setAddSide('A'); setAddLine(d.lineId ?? getLoomLines(d.row)[0].id); }
    if (d.kind === 'addLine') {
      const lines = getLoomLines(d.row);
      let n = lines.length + 1;
      while (lines.some((l) => l.name.trim().toLowerCase() === `line ${n}`)) n += 1;
      setRowName(`Line ${n}`); setCount('4'); setCountB('4'); setDirection(lines[0].orientation);
    }
    setDialog(d);
  };
  const run = (fn: (s: LoomShedState) => LoomShedState) => { const err = commit(fn); if (err) setFormError(err); else close(); };
  const quick = (fn: (s: LoomShedState) => LoomShedState) => { const err = commit(fn); setFormError(err); };
  const parseSide = (v: string) => { const n = Number(v); return v.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= 200 ? n : null; };
  const parseCount = () => { const n = Number(count); return Number.isInteger(n) && n >= 1 && n <= 200 ? n : null; };
  const total = shed.rows.reduce((n, r) => n + r.machines.length, 0);

  return (
    <section className="loom-shed" data-testid="loom-shed" aria-labelledby="loom-shed-title">
      <div className="ls-head">
        <div>
          <h1 id="loom-shed-title">Loom Shed</h1>
          <p>Arrange your factories and machine lines and see each installed warp beam by its yarn color. All values are entered by hand; nothing here reads live machine data or links job cards automatically.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className={`ls-save${flash ? ' is-flash' : ''}`} role="status" data-testid="status-loom-save">
            <span className="ls-save-dot" />{blocked ? 'Read-only' : savedAt ? `Saved on this computer ${savedAt.toLocaleTimeString()}` : 'Saved on this computer'}
          </span>
          <LoomSyncControls />
          {shed.rows.length > 0 && <button type="button" className="ls-btn ls-btn-primary" disabled={blocked} onClick={() => open({ kind: 'addRow' })} data-testid="button-add-loom-row"><Plus size={14} /> Create Factory</button>}
        </div>
      </div>

      <LoomSyncConflict />
      {blocked && <div className="ls-alert" role="alert">Saved loom shed data could not be read{loadError ? `: ${loadError}` : '.'} Nothing has been changed or overwritten. Editing is disabled until this is resolved.</div>}
      {!blocked && loadError && <div className="ls-alert" role="alert">{loadError}</div>}
      {formError && !dialog && <div className="ls-alert" role="alert">{formError}</div>}
      {total > 0 && <p className="ls-note">{shed.rows.length} {shed.rows.length === 1 ? 'factory' : 'factories'}, {total} {total === 1 ? 'machine' : 'machines'}. Each factory has its own machine numbering. Click a machine to edit its beam, design and production entries.</p>}

      {shed.rows.length === 0 && !blocked && (
        <div className="ls-empty">
          <h2>No factories yet</h2>
          <p>Create your first factory and choose its initial Side A and Side B machine counts. Machine numbering starts at M1 in each new factory.</p>
          <button type="button" className="ls-btn ls-btn-primary" onClick={() => open({ kind: 'addRow' })} data-testid="button-add-loom-row"><Plus size={14} /> Create Factory</button>
        </div>
      )}

      {shed.rows.map((row, ri) => (
        <section className="ls-row" key={row.id} aria-label={row.name} data-testid={`loom-row-${row.id}`}>
          <div className="ls-row-head">
            <h2 className="ls-row-name">{row.name}<span className="ls-row-count">{getLoomLines(row).length > 1 ? `${getLoomLines(row).length} lines` : row.orientation === 'vertical' ? 'Vertical' : 'Horizontal'} · {row.machines.length} {row.machines.length === 1 ? 'machine' : 'machines'}</span></h2>
            <button type="button" className="ls-btn ls-icon" aria-label={`Move ${row.name} up`} disabled={blocked || ri === 0} onClick={() => quick((s) => moveLoomRow(s, row.id, -1))}><ArrowUp size={14} /></button>
            <button type="button" className="ls-btn ls-icon" aria-label={`Move ${row.name} down`} disabled={blocked || ri === shed.rows.length - 1} onClick={() => quick((s) => moveLoomRow(s, row.id, 1))}><ArrowDown size={14} /></button>
            <button type="button" className="ls-btn" disabled={blocked} onClick={() => open({ kind: 'rename', row })} data-testid={`button-rename-loom-row-${row.id}`}><Pencil size={13} /> Rename</button>
            <button type="button" className="ls-btn" disabled={blocked} onClick={() => open({ kind: 'layout', row })} data-testid={`button-loom-row-layout-${row.id}`}><LayoutGrid size={13} /> Layout</button>
            <button type="button" className="ls-btn" disabled={blocked} onClick={() => open({ kind: 'addMachines', row })} data-testid={`button-add-loom-machines-${row.id}`}><Plus size={13} /> Machines</button>
            <button type="button" className="ls-btn" disabled={blocked} onClick={() => open({ kind: 'addLine', row })} data-testid={`button-add-loom-line-${row.id}`}><Plus size={13} /> Add line</button>
            <button type="button" className="ls-btn ls-btn-danger" disabled={blocked} onClick={() => open({ kind: 'deleteRow', row })} data-testid={`button-delete-loom-row-${row.id}`}><Trash2 size={13} /> Delete factory</button>
          </div>
          <p className="ls-line-hint">+ Machines adds looms to an existing line. Add line places another facing line in this factory and continues its machine numbering. Create Factory starts a separate factory at M1.</p>
          <div className="ls-lines">
            {getLoomLines(row).map((line, li) => {
              const view = lineView(row, line);
              return (
                <section className="ls-line" key={line.id} data-testid={`loom-line-${line.id}`} aria-label={`${row.name}, ${line.name}`}>
                  <div className="ls-line-head">
                    <h3 className="ls-line-name">{line.name}<span className="ls-row-count">{line.orientation === 'vertical' ? 'Vertical' : 'Horizontal'} · {view.machines.length} {view.machines.length === 1 ? 'machine' : 'machines'}</span></h3>
                    <button type="button" className="ls-btn" disabled={blocked} onClick={() => open({ kind: 'layout', row, lineId: line.id })} aria-label={`Layout of ${line.name}`} data-testid={`button-loom-line-layout-${line.id}`}><LayoutGrid size={13} /> Layout</button>
                    <button type="button" className="ls-btn" disabled={blocked} onClick={() => open({ kind: 'addMachines', row, lineId: line.id })} aria-label={`Add machines to ${line.name}`} data-testid={`button-add-loom-line-machines-${line.id}`}><Plus size={13} /> Machines</button>
                  </div>
                  <FacingBlock row={view} sideKey={li === 0 ? row.id : `${row.id}-${line.id}`} onOpen={(machine) => open({ kind: 'machine', row, machine })}
                    readOnly={blocked} onValue={(machine, field, value) => {
                      if (value !== '' && (!/^\d+(\.\d*)?$/.test(value) || !Number.isFinite(Number(value)) || Number(value) <= 0)) {
                        setFormError(`${field === 'rpm' ? 'RPM' : 'Fabric Width'} must be a positive number, or leave it blank.`);
                        return;
                      }
                      const error = commit((s) => updateLoomMachine(s, row.id, machine.id, { ...machine, [field]: value }));
                      setFormError(error);
                    }}
                    onHistory={(machine) => open({ kind: 'history', row, machine })} />
                </section>
              );
            })}
          </div>
        </section>
      ))}

      {dialog?.kind === 'addRow' && (
        <Modal title="Create Factory" sub="Machine numbering starts at M1 in this new factory. Existing factories and their machines are unchanged." small onClose={close}>
          <form onSubmit={(e) => { e.preventDefault(); const a = parseSide(count), b = parseSide(countB); if (!rowName.trim()) return setFormError('Enter a factory name.'); if (a == null || b == null) return setFormError('Side A and Side B counts must be whole numbers from 0 to 200.'); if (a + b === 0) return setFormError('A factory needs at least one machine on Side A or Side B.'); run((s) => addLoomRow(s, rowName.trim(), a, b, direction)); }} noValidate>
            <div className="ls-grid">
              <label className="ls-field full">Factory name<input value={rowName} onChange={(e) => setRowName(e.target.value)} data-testid="input-loom-row-name" /></label>
              <label className="ls-field full">Direction
                <select value={direction} onChange={(e) => setDirection(e.target.value as LoomOrientation)} data-testid="select-loom-row-direction">
                  <option value="horizontal">Horizontal (lines above and below the aisle)</option>
                  <option value="vertical">Vertical (lines left and right of the aisle)</option>
                </select>
              </label>
              <label className="ls-field">{sideLabel(direction, 'A')} count<input value={count} inputMode="numeric" onChange={(e) => setCount(e.target.value)} data-testid="input-loom-row-count-a" /></label>
              <label className="ls-field">{sideLabel(direction, 'B')} count<input value={countB} inputMode="numeric" onChange={(e) => setCountB(e.target.value)} data-testid="input-loom-row-count-b" /></label>
            </div>
            <p className="ls-dialog-sub" style={{ marginTop: 8 }}>Both lines face the aisle between them. One side may be 0.</p>
            {formError && <p className="ls-error" role="alert">{formError}</p>}
            <div className="ls-actions"><button type="button" className="ls-btn" onClick={close}>Cancel</button><button type="submit" className="ls-btn ls-btn-primary" data-testid="button-save-loom-row">Create Factory</button></div>
          </form>
        </Modal>
      )}
      {dialog?.kind === 'rename' && (
        <Modal title="Rename factory" small onClose={close}>
          <form onSubmit={(e) => { e.preventDefault(); if (!rowName.trim()) return setFormError('Enter a factory name.'); run((s) => renameLoomRow(s, dialog.row.id, rowName.trim())); }} noValidate>
            <label className="ls-field">Factory name<input value={rowName} onChange={(e) => setRowName(e.target.value)} data-testid="input-loom-row-rename" /></label>
            {formError && <p className="ls-error" role="alert">{formError}</p>}
            <div className="ls-actions"><button type="button" className="ls-btn" onClick={close}>Cancel</button><button type="submit" className="ls-btn ls-btn-primary" data-testid="button-save-loom-row-rename">Save name</button></div>
          </form>
        </Modal>
      )}
      {dialog?.kind === 'addMachines' && (
        <Modal title={`Add machines to ${dialog.row.name}`} small onClose={close}>
          <form onSubmit={(e) => { e.preventDefault(); const n = parseCount(); if (!n) return setFormError('Number of machines must be a whole number from 1 to 200.'); const target = dialog.row.lines ? addLine : undefined; run((s) => addLoomMachines(s, dialog.row.id, n, addSide, target)); }} noValidate>
            <div className="ls-grid">
              {getLoomLines(dialog.row).length > 1 && (
                <label className="ls-field full">Line
                  <select value={addLine} onChange={(e) => setAddLine(e.target.value)} data-testid="select-loom-add-line">
                    {getLoomLines(dialog.row).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select>
                </label>
              )}
              <label className="ls-field">Number of machines<input value={count} inputMode="numeric" onChange={(e) => setCount(e.target.value)} data-testid="input-loom-add-count" /></label>
              <label className="ls-field">Side
                <select value={addSide} onChange={(e) => setAddSide(e.target.value as LoomSide)} data-testid="select-loom-add-side">
                  {(() => { const o = (getLoomLines(dialog.row).find((l) => l.id === addLine) ?? getLoomLines(dialog.row)[0]).orientation; return <><option value="A">{sideLabel(o, 'A')}</option><option value="B">{sideLabel(o, 'B')}</option></>; })()}
                </select>
              </label>
            </div>
            {formError && <p className="ls-error" role="alert">{formError}</p>}
            <div className="ls-actions"><button type="button" className="ls-btn" onClick={close}>Cancel</button><button type="submit" className="ls-btn ls-btn-primary" data-testid="button-save-loom-add-machines">Add machines</button></div>
          </form>
        </Modal>
      )}
      {dialog?.kind === 'layout' && (() => {
        const lines = getLoomLines(dialog.row);
        const line = lines.find((l) => l.id === dialog.lineId) ?? lines[0];
        const view = { ...lineView(dialog.row, line), name: lines.length > 1 ? `${dialog.row.name}, ${line.name}` : dialog.row.name };
        const lineId = dialog.lineId;
        return (
          <LayoutForm row={view} onClose={close}
            onSave={(o, a) => { const err = commit((s) => (lineId ? updateLoomLineLayout(s, dialog.row.id, lineId, o, a) : updateLoomRowLayout(s, dialog.row.id, o, a))); if (!err) close(); return err; }} />
        );
      })()}
      {dialog?.kind === 'addLine' && (
        <Modal title={`Add line to ${dialog.row.name}`} sub="The new line stands beside the existing ones in this factory, with its own aisle. Machine numbering continues within this factory." small onClose={close}>
          <form onSubmit={(e) => { e.preventDefault(); const name = rowName.trim(); const a = parseSide(count), b = parseSide(countB); if (!name || name.length > 48) return setFormError('Enter a line name of 1 to 48 characters.'); if (getLoomLines(dialog.row).some((l) => l.name.trim().toLowerCase() === name.toLowerCase())) return setFormError('Another line in this row already uses that name.'); if (a == null || b == null) return setFormError('Side A and Side B counts must be whole numbers from 0 to 200.'); if (a + b === 0) return setFormError('A line needs at least one machine on Side A or Side B.'); run((s) => addLoomLine(s, dialog.row.id, name, a, b, direction)); }} noValidate>
            <div className="ls-grid">
              <label className="ls-field full">Line name<input value={rowName} maxLength={48} onChange={(e) => setRowName(e.target.value)} data-testid="input-loom-line-name" /></label>
              <label className="ls-field full">Direction
                <select value={direction} onChange={(e) => setDirection(e.target.value as LoomOrientation)} data-testid="select-loom-line-direction">
                  <option value="horizontal">Horizontal (lines above and below the aisle)</option>
                  <option value="vertical">Vertical (lines left and right of the aisle)</option>
                </select>
              </label>
              <label className="ls-field">{sideLabel(direction, 'A')} count<input value={count} inputMode="numeric" onChange={(e) => setCount(e.target.value)} data-testid="input-loom-line-count-a" /></label>
              <label className="ls-field">{sideLabel(direction, 'B')} count<input value={countB} inputMode="numeric" onChange={(e) => setCountB(e.target.value)} data-testid="input-loom-line-count-b" /></label>
            </div>
            {formError && <p className="ls-error" role="alert">{formError}</p>}
            <div className="ls-actions"><button type="button" className="ls-btn" onClick={close}>Cancel</button><button type="submit" className="ls-btn ls-btn-primary" data-testid="button-save-loom-line">Add line</button></div>
          </form>
        </Modal>
      )}
      {dialog?.kind === 'deleteRow' && (
        <Modal title={`Delete ${dialog.row.name}?`} small onClose={close}>
          <p className="ls-dialog-sub">This permanently removes this factory and {dialog.row.machines.length === 0 ? 'no machines' : `machines ${dialog.row.machines.map((m) => `M${m.number}`).join(', ')}`} with all their beam and stop records.</p>
          {formError && <p className="ls-error" role="alert">{formError}</p>}
          <div className="ls-actions"><button type="button" className="ls-btn" onClick={close}>Cancel</button><button type="button" className="ls-btn ls-btn-danger-solid" onClick={() => run((s) => removeLoomRow(s, dialog.row.id))} data-testid="button-confirm-delete-loom-row">Delete factory</button></div>
        </Modal>
      )}
      {dialog?.kind === 'deleteMachine' && (
        <Modal title={`Delete machine ${dialog.machine.number}?`} small onClose={() => setDialog({ kind: 'machine', row: dialog.row, machine: dialog.machine })}>
          <p className="ls-dialog-sub">Machine M{dialog.machine.number} in {dialog.row.name}{dialog.machine.beamYarn ? ` (beam ${dialog.machine.beamYarn})` : ''} and its stop history will be removed permanently.</p>
          {formError && <p className="ls-error" role="alert">{formError}</p>}
          <div className="ls-actions"><button type="button" className="ls-btn" onClick={() => setDialog({ kind: 'machine', row: dialog.row, machine: dialog.machine })}>Cancel</button><button type="button" className="ls-btn ls-btn-danger-solid" onClick={() => run((s) => removeLoomMachine(s, dialog.row.id, dialog.machine.id))} data-testid="button-confirm-delete-loom-machine">Delete machine</button></div>
        </Modal>
      )}
      {dialog?.kind === 'history' && (
        <Modal title={`Machine History · M${dialog.machine.number}`} sub={dialog.row.name} small onClose={close}>
          <p className="ls-dialog-sub">History details will be added here once configured.</p>
          <div className="ls-actions"><button type="button" className="ls-btn" onClick={close}>Close</button></div>
        </Modal>
      )}
      {dialog?.kind === 'machine' && (
        <MachineForm row={dialog.row} machine={dialog.machine} yarns={yarns} readOnly={blocked} onClose={close}
          onDelete={() => setDialog({ kind: 'deleteMachine', row: dialog.row, machine: dialog.machine })}
          onSave={(draft) => { const err = commit((s) => updateLoomMachine(s, dialog.row.id, dialog.machine.id, draft)); if (!err) close(); return err; }} />
      )}
    </section>
  );
}

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useListYarnManagers, useCreateYarnManager, useUpdateYarnManager, useDeleteYarnManager,
  getListYarnManagersQueryKey, type YarnManager, type YarnManagerDirectory, type DesignerWorkLocation, type StaffWorkspaceRole,
} from '@workspace/api-client-react';
import { Eye, EyeOff, RotateCcw, UserPlus } from 'lucide-react';
import './account.css';
import './registration.css';
import './team-settings.css';
import { staffWorkspaceLabels } from './workspace-roles';

const managersKey = (ownerId: string, role: StaffWorkspaceRole = 'yarn_manager') => [...getListYarnManagersQueryKey({ role }), ownerId] as const;
const locationLabel = (l: DesignerWorkLocation) => l === 'office' ? 'Office' : 'Home';
function pwProblem(p: string) {
  if (p.length < 8 || p.length > 128) return 'Password must be 8 to 128 characters.';
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return 'Password must include letters and numbers.';
  return null;
}
function errMsg(e: unknown, fallback: string) {
  const d = (e as { data?: { error?: unknown } } | null)?.data;
  return d && typeof d.error === 'string' && d.error ? d.error : fallback;
}

export default function YarnManagerSettings({ ownerId, role = 'yarn_manager' }: { ownerId: string; role?: StaffWorkspaceRole }) {
  const label = staffWorkspaceLabels[role];
  const queryKey = managersKey(ownerId, role);
  const list = useListYarnManagers({ role }, { request: { headers: { 'X-Textile-Team': ownerId } }, query: { queryKey, refetchOnMount: 'always', refetchInterval: 15000 } });
  const [formOpen, setFormOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const rows = useMemo(() => [...(list.data?.managers ?? [])].sort((a, b) => b.managerNumber - a.managerNumber), [list.data]);
  const nextNumber = list.data?.nextManagerNumber ?? null;
  const closeForm = () => { setFormOpen(false); trigger.current?.focus(); };

  return <section className="acct team-settings-embedded yarn-manager-settings" aria-label={`${label} accounts`} data-testid="page-yarn-managers">
    <div className="ts-wrap">
      <div>
        <button ref={trigger} className="acct-btn acct-btn-primary ts-create-trigger" type="button" aria-expanded={formOpen}
          onClick={() => { setNotice(''); setFormOpen(true); }} data-testid="button-open-create-yarn-manager">
          <UserPlus size={16} aria-hidden="true" /> Create {label} Account
        </button>
      </div>
      {formOpen && <CreateForm ownerId={ownerId} role={role} nextNumber={nextNumber} unavailable={list.isError} onCancel={closeForm}
        onCreated={m => { closeForm(); setNotice(`Manager No. ${m.managerNumber} created: ${m.name}. Login ID: ${m.loginId}.`); }} />}
      {notice && <div className="ts-ok" role="status" data-testid="text-yarn-manager-notice">{notice}</div>}
      {list.isLoading ? <div className="ts-empty" role="status">Loading {label} accounts…</div> :
        list.isError && !list.data ? <div className="acct-stack">
          <div className="acct-error" role="alert">{errMsg(list.error, `${label} accounts could not be loaded.`)}</div>
          <button type="button" className="acct-btn acct-btn-ghost" onClick={() => void list.refetch()} data-testid="button-retry-yarn-managers"><RotateCcw size={15} aria-hidden /> Try again</button>
        </div> : rows.length === 0 ? <p className="ts-empty" data-testid="text-no-yarn-managers">No {label} accounts yet.</p> :
          <ul className="ts-designer-grid" aria-label={`${label} accounts, newest first`}>
            {rows.map(m => <ManagerCard key={m.id} m={m} ownerId={ownerId}
              onDeleted={() => { setNotice(`${label} account deleted: ${m.name} (${m.loginId}).`); trigger.current?.focus(); }} />)}
          </ul>}
    </div>
  </section>;
}

function CreateForm({ ownerId, role, nextNumber, unavailable, onCreated, onCancel }: {
  ownerId: string; role: StaffWorkspaceRole; nextNumber: number | null; unavailable: boolean; onCreated: (m: YarnManager) => void; onCancel: () => void;
}) {
  const label = staffWorkspaceLabels[role];
  const qc = useQueryClient();
  const create = useCreateYarnManager({
    request: { headers: { 'X-Textile-Team': ownerId } },
    mutation: { onSuccess: m => {
      const queryKey = managersKey(ownerId, role);
      qc.setQueryData<YarnManagerDirectory>(queryKey, cur => ({
        managers: [...(cur?.managers.filter(x => x.id !== m.id) ?? []), m],
        nextManagerNumber: Math.max(cur?.nextManagerNumber ?? 1, m.managerNumber + 1),
      }));
      void qc.invalidateQueries({ queryKey });
    } },
  });
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [loc, setLoc] = useState<DesignerWorkLocation | ''>('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => { nameRef.current?.focus(); }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (nextNumber === null || create.isPending) return;
    setError('');
    const n = name.trim();
    if (n.length < 2 || n.length > 80) return setError('Name must be 2 to 80 characters.');
    if (!loc) return setError('Choose Office or Home.');
    const p = pwProblem(pw); if (p) return setError(p);
    create.mutate({ data: { name: n, workLocation: loc, password: pw, role } }, {
      onSuccess: onCreated,
      onError: err => { setPw(''); setError(errMsg(err, `${label} account could not be created. Try again.`)); },
    });
  }

  return <form className="acct-card ts-create-form" onSubmit={submit} noValidate data-testid="form-create-yarn-manager">
    <fieldset className="reg-section" disabled={create.isPending} aria-label={`New ${label} account details`}>
      <div className="reg-grid">
        <div className="reg-field reg-full"><label htmlFor="ym-number">Manager No.</label>
          <input id="ym-number" value={nextNumber ?? ''} placeholder={unavailable ? 'Unavailable' : 'Loading…'} readOnly data-testid="input-yarn-manager-number" />
          <span className="reg-hint">Assigned automatically when you create the manager.</span>
        </div>
        <div className="reg-field"><label htmlFor="ym-name">Name</label>
          <input ref={nameRef} id="ym-name" value={name} maxLength={80} onChange={e => setName(e.target.value)} data-testid="input-yarn-manager-name" />
        </div>
        <div className="reg-field"><label htmlFor="ym-loc">Work Location</label>
          <select id="ym-loc" value={loc} onChange={e => { const v = e.target.value; setLoc(v === 'office' || v === 'home' ? v : ''); }} data-testid="select-yarn-manager-location">
            <option value="">Select Office or Home</option>
            <option value="office">Office</option>
            <option value="home">Home</option>
          </select>
        </div>
        <div className="reg-field reg-full"><label htmlFor="ym-id">Login ID</label>
          <input id="ym-id" value="" placeholder="Assigned automatically when you save" readOnly data-testid="input-yarn-manager-login" />
        </div>
        <div className="reg-field reg-full"><label htmlFor="ym-pw">Password</label>
          <div className="reg-pw">
            <input id="ym-pw" type={show ? 'text' : 'password'} value={pw} maxLength={128} autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              onChange={e => setPw(e.target.value)} data-testid="input-yarn-manager-password" />
            <button type="button" onClick={() => setShow(v => !v)} aria-label={show ? 'Hide password' : 'Show password'} title={show ? 'Hide password' : 'Show password'} data-testid="button-toggle-yarn-manager-password">
              {show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
          <span className="reg-hint">8 to 128 characters with letters and numbers.</span>
        </div>
      </div>
    </fieldset>
    {error && <div className="acct-error" role="alert" data-testid="text-create-yarn-manager-error">{error}</div>}
    <div className="ts-actions">
      <button className="acct-btn acct-btn-primary" type="submit" disabled={create.isPending || nextNumber === null} data-testid="button-save-yarn-manager">{create.isPending ? 'Saving…' : `Save ${label} Account`}</button>
      <button className="acct-btn acct-btn-ghost" type="button" disabled={create.isPending} onClick={onCancel} data-testid="button-cancel-yarn-manager">Cancel</button>
    </div>
  </form>;
}

type Mode = 'name' | 'password' | 'access' | 'delete';
function ManagerCard({ m, ownerId, onDeleted }: { m: YarnManager; ownerId: string; onDeleted: () => void }) {
  const qc = useQueryClient();
  const queryKey = managersKey(ownerId, m.role);
  const request = { headers: { 'X-Textile-Team': ownerId } };
  const update = useUpdateYarnManager({ request, mutation: { onSuccess: u => {
    qc.setQueryData<YarnManagerDirectory>(queryKey, cur => cur && ({ ...cur, managers: cur.managers.map(x => x.id === u.id ? u : x) }));
    void qc.invalidateQueries({ queryKey });
  } } });
  const remove = useDeleteYarnManager({ request, mutation: { onSuccess: () => {
    qc.setQueryData<YarnManagerDirectory>(queryKey, cur => cur && ({ ...cur, managers: cur.managers.filter(x => x.id !== m.id) }));
    void qc.invalidateQueries({ queryKey });
  } } });
  const busy = update.isPending || remove.isPending;
  const [mode, setMode] = useState<Mode | null>(null);
  const [name, setName] = useState(m.name);
  const [pw, setPw] = useState('');
  const [showPw, setShowPw] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  function open(x: Mode) { setMode(mode === x ? null : x); setErr(null); setOk(null); setPw(''); setName(m.name); }
  function run(data: { name?: string; password?: string; disabled?: boolean }, done: string) {
    setErr(null); setOk(null);
    update.mutate({ managerId: m.id, data }, {
      onSuccess: () => { setPw(''); setMode(null); setOk(done); },
      onError: e => { setPw(''); setErr(errMsg(e, 'Change could not be saved.')); },
    });
  }
  function del() {
    if (!m.canDelete || busy) return;
    setErr(null);
    remove.mutate({ managerId: m.id }, {
      onSuccess: onDeleted,
      onError: e => { setErr(errMsg(e, 'Account could not be deleted. Try again.')); setMode(null); void qc.invalidateQueries({ queryKey }); },
    });
  }
  return <li className="ts-designer-card" data-disabled={m.disabled} data-testid={`row-yarn-manager-${m.id}`} aria-label={m.name}>
    <div className="ts-card-head">
      <span className="ts-card-number" aria-hidden="true">{m.managerNumber}</span>
      <h3 className="ts-card-heading">{m.name}</h3>
    </div>
    <dl className="ts-card-fields">
      <div><dt>Manager No.</dt><dd>{m.managerNumber}</dd></div>
      <div><dt>Name</dt><dd data-testid={`text-yarn-manager-name-${m.id}`}>{m.name}</dd></div>
      <div><dt>Location</dt><dd data-testid={`text-yarn-manager-location-${m.id}`}>{locationLabel(m.workLocation)}</dd></div>
      <div><dt>Login ID</dt><dd data-testid={`text-yarn-manager-login-${m.id}`}>{m.loginId}</dd></div>
    </dl>
    <span className="ts-badge">{m.disabled ? 'Account paused' : 'Account active'}</span>
    <div className="ts-actions ts-card-actions">
      <button type="button" className="acct-btn acct-btn-ghost" disabled={busy} aria-expanded={mode === 'access'} onClick={() => open('access')} data-testid={`button-yarn-manager-access-${m.id}`}>{m.disabled ? 'Resume Account' : 'Pause Account'}</button>
      <button type="button" className="acct-btn acct-btn-primary" disabled={busy} aria-expanded={mode === 'name'} onClick={() => open('name')} data-testid={`button-yarn-manager-edit-${m.id}`}>Edit Name</button>
      <button type="button" className="acct-btn acct-btn-ghost" disabled={busy} aria-expanded={mode === 'password'} onClick={() => open('password')} data-testid={`button-yarn-manager-password-${m.id}`}>Reset Password</button>
      {m.canDelete && <button type="button" className="acct-btn acct-btn-ghost ts-delete" disabled={busy} aria-expanded={mode === 'delete'} onClick={() => open('delete')} data-testid={`button-yarn-manager-delete-${m.id}`}>Delete Account</button>}
    </div>
    {mode === 'delete' && m.canDelete && <section className="ts-panel" aria-label={`Confirm deletion of ${m.name}`}>
      <p className="reg-hint">Permanently delete <strong>{m.name}</strong> (Login ID: <strong>{m.loginId}</strong>)? This cannot be undone.</p>
      <div className="ts-actions">
        <button type="button" className="acct-btn acct-btn-ghost ts-delete" disabled={busy} onClick={del} data-testid={`button-confirm-delete-yarn-manager-${m.id}`}>{remove.isPending ? 'Deleting…' : 'Confirm Delete'}</button>
        <button type="button" className="acct-btn acct-btn-ghost" disabled={busy} onClick={() => open('delete')} data-testid={`button-cancel-delete-yarn-manager-${m.id}`}>Cancel</button>
      </div>
    </section>}
    {mode === 'name' && <form className="ts-panel" noValidate onSubmit={e => { e.preventDefault(); const n = name.trim(); if (n.length < 2 || n.length > 80) { setErr('Name must be 2 to 80 characters.'); return; } run({ name: n }, 'Name updated.'); }}>
      <div className="reg-field"><label htmlFor={`ymn-${m.id}`}>Name</label>
        <input id={`ymn-${m.id}`} value={name} maxLength={80} disabled={busy} onChange={e => setName(e.target.value)} data-testid={`input-yarn-manager-edit-name-${m.id}`} /></div>
      <div className="ts-actions">
        <button className="acct-btn acct-btn-primary" disabled={busy} data-testid={`button-save-yarn-manager-name-${m.id}`}>{update.isPending ? 'Saving…' : 'Save name'}</button>
        <button type="button" className="acct-btn acct-btn-ghost" disabled={busy} onClick={() => open('name')}>Cancel</button>
      </div>
    </form>}
    {mode === 'password' && <form className="ts-panel" noValidate onSubmit={e => { e.preventDefault(); const p = pwProblem(pw); if (p) { setErr(p); return; } run({ password: pw }, 'Password reset. Share the new password with the manager in person.'); }}>
      <p className="reg-hint">Resetting signs this manager out of every device.</p>
      <div className="reg-field"><label htmlFor={`ymp-${m.id}`}>New password</label>
        <div className="reg-pw">
          <input id={`ymp-${m.id}`} type={showPw ? 'text' : 'password'} value={pw} maxLength={128} autoComplete="new-password" spellCheck={false} disabled={busy} onChange={e => setPw(e.target.value)} data-testid={`input-yarn-manager-new-password-${m.id}`} />
          <button type="button" onClick={() => setShowPw(v => !v)} aria-label={showPw ? 'Hide password' : 'Show password'} title={showPw ? 'Hide password' : 'Show password'}>
            {showPw ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>
      <div className="ts-actions">
        <button className="acct-btn acct-btn-primary" disabled={busy} data-testid={`button-save-yarn-manager-password-${m.id}`}>{update.isPending ? 'Saving…' : 'Reset password'}</button>
        <button type="button" className="acct-btn acct-btn-ghost" disabled={busy} onClick={() => open('password')}>Cancel</button>
      </div>
    </form>}
    {mode === 'access' && <div className="ts-panel">
      <p className="reg-hint">{m.disabled ? 'The manager will be able to sign in again with their current password.' : 'The manager is signed out of every device and cannot sign in until resumed.'}</p>
      <div className="ts-actions">
        <button type="button" className="acct-btn acct-btn-primary" disabled={busy} onClick={() => run({ disabled: !m.disabled }, m.disabled ? 'Account resumed.' : 'Account paused.')} data-testid={`button-confirm-yarn-manager-access-${m.id}`}>{update.isPending ? 'Saving…' : m.disabled ? 'Confirm resume' : 'Confirm pause'}</button>
        <button type="button" className="acct-btn acct-btn-ghost" disabled={busy} onClick={() => open('access')}>Cancel</button>
      </div>
    </div>}
    {err && <div className="acct-error" role="alert">{err}</div>}
    {ok && <div className="ts-ok" role="status">{ok}</div>}
  </li>;
}

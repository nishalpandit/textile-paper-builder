import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useListTeamDesigners, useCreateTeamDesigner, useUpdateTeamDesigner,
  useDeleteTeamDesigner, useOpenTeamDesignerWorkspace,
  getListTeamDesignersQueryKey, type DesignerDirectory, type DesignerWorkLocation, type TeamDesigner,
} from '@workspace/api-client-react';
import { Ellipsis, Eye, EyeOff, FolderOpen, KeyRound, RotateCcw, UserPlus } from 'lucide-react';
import './account.css';
import './registration.css';
import './team-settings.css';

const designersKey = (ownerId: string) => [...getListTeamDesignersQueryKey(), ownerId] as const;
const locationLabel = (location?: DesignerWorkLocation) => location === 'office' ? 'Office' : location === 'home' ? 'Home' : 'Not specified';
function pwProblem(p: string) {
  if (p.length < 8 || p.length > 128) return 'Password must be 8 to 128 characters.';
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return 'Password must include letters and numbers.';
  return null;
}
function errMsg(e: unknown, fallback: string) {
  const d = (e as { data?: { error?: unknown } } | null)?.data;
  return d && typeof d.error === 'string' && d.error ? d.error : fallback;
}

type Props = { ownerId: string; onOpenWorkspace: (id: string, name: string) => void };

export default function TeamSettings({ ownerId, onOpenWorkspace }: Props) {
  const queryKey = designersKey(ownerId);
  const designers = useListTeamDesigners({ request: { headers: { 'X-Textile-Team': ownerId } }, query: { queryKey, refetchOnMount: 'always', refetchInterval: 15000 } });
  const [formOpen, setFormOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const createTrigger = useRef<HTMLButtonElement>(null);
  const rows = useMemo(() => [...(designers.data?.designers ?? [])].sort((a, b) => b.designerNumber - a.designerNumber), [designers.data]);
  const nextNumber = designers.data?.nextDesignerNumber ?? null;

  function closeForm() {
    setFormOpen(false);
    createTrigger.current?.focus();
  }

  return <section className="acct team-settings-embedded" aria-label="Create Designer" data-testid="page-create-designer">
    <div className="ts-wrap">
      <div>
        <button ref={createTrigger} className="acct-btn acct-btn-primary ts-create-trigger" type="button"
          aria-expanded={formOpen} aria-controls={formOpen ? 'ts-create-form' : undefined}
          onClick={() => { setNotice(''); setFormOpen(true); }} data-testid="button-open-create-designer">
          <UserPlus size={16} aria-hidden="true" /> Create Designer
        </button>
      </div>
      {formOpen && <DesignerCreateForm ownerId={ownerId} nextNumber={nextNumber} numberUnavailable={designers.isError} onCancel={closeForm}
        onCreated={designer => {
          closeForm();
          setNotice(`Designer No. ${designer.designerNumber} created: ${designer.name}. Login ID: ${designer.loginId}.`);
        }} />}
      {notice && <div className="ts-ok" role="status" data-testid="text-create-ok">{notice}</div>}
      {designers.isLoading ? <div className="ts-empty" role="status">Loading designers…</div> :
        designers.isError && !designers.data ? (
          <div className="acct-stack">
            <div className="acct-error" role="alert">{errMsg(designers.error, 'Designers could not be loaded.')}</div>
            <button type="button" className="acct-btn acct-btn-ghost" onClick={() => void designers.refetch()} data-testid="button-retry-designers"><RotateCcw size={15} aria-hidden /> Try again</button>
          </div>
        ) : rows.length === 0 ? <p className="ts-empty" data-testid="text-no-designers">No designers yet.</p> :
          <ul className="ts-designer-grid" aria-label="Designers, newest first">
            {rows.map(d => <DesignerCard key={d.id} d={d} ownerId={ownerId} onOpen={onOpenWorkspace}
              onDeleted={() => {
                setNotice(`Designer account deleted: ${d.name} (${d.loginId}).`);
                createTrigger.current?.focus();
              }} />)}
          </ul>}
    </div>
  </section>;
}

export function DesignerCreateForm({ ownerId, nextNumber, numberUnavailable, onCreated, onCancel }: {
  ownerId: string; nextNumber: number | null; numberUnavailable?: boolean; onCreated: (designer: TeamDesigner) => void; onCancel: () => void;
}) {
  const qc = useQueryClient();
  const create = useCreateTeamDesigner({
    request: { headers: { 'X-Textile-Team': ownerId, 'X-Textile-Designer-Lifecycle': '1' } },
    mutation: { onSuccess: d => {
      const queryKey = designersKey(ownerId);
      qc.setQueryData<DesignerDirectory>(queryKey, current => ({
        designers: [...(current?.designers.filter(item => item.id !== d.id) ?? []), d],
        nextDesignerNumber: Math.max(current?.nextDesignerNumber ?? 1, d.designerNumber + 1),
      }));
      void qc.invalidateQueries({ queryKey });
    } },
  });
  const nameInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [workLocation, setWorkLocation] = useState<DesignerWorkLocation | ''>('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => { nameInput.current?.focus(); }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (nextNumber === null || create.isPending) return;
    setError('');
    const n = name.trim();
    if (n.length < 2 || n.length > 80) return setError('Name must be 2 to 80 characters.');
    if (!workLocation) return setError('Choose Office or Home.');
    const p = pwProblem(password); if (p) return setError(p);
    create.mutate({ data: { name: n, workLocation, password } }, {
      onSuccess: onCreated,
      onError: err => { setPassword(''); setError(errMsg(err, 'Designer could not be created. Try again.')); },
    });
  }

  return <form id="ts-create-form" className="acct-card ts-create-form" onSubmit={submit} noValidate data-testid="form-create-designer">
    <fieldset className="reg-section" disabled={create.isPending} aria-label="New designer details">
      <div className="reg-grid">
        <div className="reg-field reg-full"><label htmlFor="ts-number">Designer No.</label>
          <input id="ts-number" data-testid="input-designer-number" value={nextNumber ?? ''} placeholder={numberUnavailable ? 'Unavailable' : 'Loading…'} readOnly aria-describedby="ts-number-hint" />
          <span id="ts-number-hint" className="reg-hint">Assigned automatically when you create the designer.</span>
        </div>
        <div className="reg-field"><label htmlFor="ts-name">Designer Name</label>
          <input ref={nameInput} id="ts-name" data-testid="input-designer-name" value={name} maxLength={80} onChange={e => setName(e.target.value)} />
        </div>
        <div className="reg-field"><label htmlFor="ts-location">Work Location</label>
          <select id="ts-location" data-testid="select-designer-work-location" value={workLocation} required onChange={e => {
            const value = e.target.value;
            setWorkLocation(value === 'office' || value === 'home' ? value : '');
          }}>
            <option value="">Select Office or Home</option>
            <option value="office">Office</option>
            <option value="home">Home</option>
          </select>
        </div>
        <div className="reg-field reg-full">
          <label htmlFor="ts-id">Login ID</label>
          <input id="ts-id" data-testid="input-designer-id" placeholder="Assigned automatically when you save" value="" readOnly aria-describedby="ts-id-hint" />
          <span id="ts-id-hint" className="reg-hint">Uses the designer number and name. The final ID is shown on the card.</span>
        </div>
        <div className="reg-field reg-full"><label htmlFor="ts-pw">Password</label>
          <div className="reg-pw">
            <input id="ts-pw" data-testid="input-designer-password" type={showPassword ? 'text' : 'password'}
              value={password} maxLength={128} autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              onChange={e => setPassword(e.target.value)} />
            <button type="button" onClick={() => setShowPassword(visible => !visible)}
              aria-controls="ts-pw" aria-label={showPassword ? 'Hide password' : 'Show password'}
              title={showPassword ? 'Hide password' : 'Show password'} data-testid="button-toggle-designer-password">
              {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
          <span className="reg-hint">8 to 128 characters with letters and numbers. Choose a new one for each designer.</span>
        </div>
      </div>
    </fieldset>
    {error && <div className="acct-error" role="alert" data-testid="text-create-error">{error}</div>}
    <div className="ts-actions">
      <button className="acct-btn acct-btn-primary" type="submit" disabled={create.isPending || nextNumber === null} data-testid="button-create-designer">
        {create.isPending ? 'Saving…' : 'Save Designer'}
      </button>
      <button className="acct-btn acct-btn-ghost" type="button" disabled={create.isPending} onClick={onCancel} data-testid="button-cancel-create-designer">Cancel</button>
    </div>
  </form>;
}

function DesignerCard({ d, ownerId, onOpen, onDeleted }: {
  d: TeamDesigner; ownerId: string; onOpen: (id: string, name: string) => void; onDeleted: () => void;
}) {
  const qc = useQueryClient();
  const queryKey = designersKey(ownerId);
  const request = { headers: { 'X-Textile-Team': ownerId } };
  const update = useUpdateTeamDesigner({
    request,
    mutation: { onSuccess: updated => {
      qc.setQueryData<DesignerDirectory>(queryKey, current => current && ({
        ...current, designers: current.designers.map(item => item.id === updated.id ? updated : item),
      }));
      void qc.invalidateQueries({ queryKey });
    } },
  });
  const remove = useDeleteTeamDesigner({ request, mutation: { onSuccess: () => {
    qc.setQueryData<DesignerDirectory>(queryKey, current => current && ({
      ...current, designers: current.designers.filter(item => item.id !== d.id),
    }));
    void qc.invalidateQueries({ queryKey });
  } } });
  const openWorkspace = useOpenTeamDesignerWorkspace({ request });
  const busy = update.isPending || remove.isPending || openWorkspace.isPending;
  type Mode = 'name' | 'password' | 'access' | 'more' | 'delete';
  const [mode, setMode] = useState<Mode | null>(null);
  const [name, setName] = useState(d.name);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  function run(data: { name?: string; password?: string; disabled?: boolean }, done: string) {
    setErr(null); setOk(null);
    update.mutate({ designerId: d.id, data }, {
      onSuccess: () => { setPw(''); setMode(null); setOk(done); },
      onError: e => { setPw(''); setErr(errMsg(e, 'Change could not be saved.')); },
    });
  }
  function open(m: Mode) { setMode(mode === m ? null : m); setErr(null); setOk(null); setPw(''); setName(d.name); }
  function deleteAccount() {
    if (!d.canDelete || busy) return;
    setErr(null);
    remove.mutate({ designerId: d.id }, {
      onSuccess: onDeleted,
      onError: e => {
        setErr(errMsg(e, 'Account could not be deleted. Try again.'));
        setMode(null);
        void qc.invalidateQueries({ queryKey });
      },
    });
  }
  const extraId = `ts-designer-more-${d.id}`;
  const moreOpen = mode === 'more' || mode === 'password';
  return <li className="ts-designer-card" data-disabled={d.disabled} data-testid={`row-designer-${d.id}`} aria-label={d.name}>
    <div className="ts-card-head">
      <span className="ts-card-number" aria-hidden="true">{d.designerNumber}</span>
      <h3 className="ts-card-heading">{d.name}</h3>
      <button type="button" className="ts-more" aria-label={`More options for ${d.name}`} aria-expanded={moreOpen} aria-controls={moreOpen ? extraId : undefined}
        disabled={busy} onClick={() => open(mode === 'password' ? 'password' : 'more')} data-testid={`button-designer-details-${d.id}`}>
        <Ellipsis size={17} aria-hidden="true" />
      </button>
    </div>
    <dl className="ts-card-fields">
      <div><dt>PC No.</dt><dd>{d.designerNumber}</dd></div>
      <div><dt>Name</dt><dd data-testid={`text-designer-name-${d.id}`}>{d.name}</dd></div>
      <div><dt>PC Name</dt><dd data-testid={`text-designer-location-${d.id}`}>{d.workLocation ? `${locationLabel(d.workLocation)} PC ${d.designerNumber}` : 'Not specified'}</dd></div>
      <div><dt>Login ID</dt><dd data-testid={`text-designer-login-${d.id}`}>{d.loginId}</dd></div>
    </dl>
    <span className="ts-badge">{d.disabled ? 'Account paused' : 'Account active'}</span>
    <div className="ts-actions ts-card-actions">
      <button type="button" className="acct-btn acct-btn-ghost" disabled={busy} onClick={() => open('access')} aria-expanded={mode === 'access'} data-testid={`button-access-${d.id}`}>{d.disabled ? 'Resume Account' : 'Pause Account'}</button>
      <button type="button" className="acct-btn acct-btn-primary" disabled={busy} onClick={() => open('name')} aria-expanded={mode === 'name'} data-testid={`button-edit-name-${d.id}`}>Edit Designer</button>
      {d.canDelete && <button type="button" className="acct-btn acct-btn-ghost ts-delete" disabled={busy} onClick={() => open('delete')}
        aria-expanded={mode === 'delete'} data-testid={`button-delete-designer-${d.id}`}>Delete Account</button>}
    </div>
    {mode === 'delete' && d.canDelete && <section className="ts-panel" aria-label={`Confirm deletion of ${d.name}`}>
      <p className="reg-hint">Permanently delete <strong>{d.name}</strong> (Login ID: <strong>{d.loginId}</strong>)? This cannot be undone.</p>
      <div className="ts-actions">
        <button type="button" className="acct-btn acct-btn-ghost ts-delete" disabled={busy} onClick={deleteAccount}
          data-testid={`button-confirm-delete-designer-${d.id}`}>{remove.isPending ? 'Deleting…' : 'Confirm Delete'}</button>
        <button type="button" className="acct-btn acct-btn-ghost" disabled={busy} onClick={() => open('delete')}
          data-testid={`button-cancel-delete-designer-${d.id}`}>Cancel</button>
      </div>
    </section>}
    {mode === 'more' && <div className="ts-panel ts-actions" id={extraId}>
      <button type="button" className="acct-btn acct-btn-ghost" disabled={busy} onClick={() => {
        setErr(null);
        openWorkspace.mutate({ designerId: d.id }, {
          onSuccess: () => onOpen(d.id, d.name),
          onError: e => setErr(errMsg(e, 'Could not open this workspace. Check your connection and try again.')),
        });
      }} data-testid={`button-open-workspace-${d.id}`}><FolderOpen size={15} aria-hidden /> {openWorkspace.isPending ? 'Opening…' : 'Open workspace'}</button>
      <button type="button" className="acct-btn acct-btn-ghost" disabled={busy} onClick={() => open('password')} data-testid={`button-reset-password-${d.id}`}><KeyRound size={15} aria-hidden /> Reset password</button>
    </div>}
    {mode === 'name' && (
      <form className="ts-panel" noValidate onSubmit={e => { e.preventDefault(); const n = name.trim(); if (n.length < 2 || n.length > 80) { setErr('Name must be 2 to 80 characters.'); return; } run({ name: n }, 'Name updated.'); }}>
        <div className="reg-field"><label htmlFor={`n-${d.id}`}>Designer name</label>
          <input id={`n-${d.id}`} value={name} maxLength={80} disabled={update.isPending} onChange={e => setName(e.target.value)} data-testid={`input-edit-name-${d.id}`} /></div>
        <div className="ts-actions"><button className="acct-btn acct-btn-primary" disabled={update.isPending} data-testid={`button-save-name-${d.id}`}>{update.isPending ? 'Saving…' : 'Save name'}</button></div>
      </form>
    )}
    {mode === 'password' && (
      <form id={extraId} className="ts-panel" noValidate onSubmit={e => { e.preventDefault(); const p = pwProblem(pw); if (p) { setErr(p); return; } run({ password: pw }, 'Password reset. Share the new password with the designer in person.'); }}>
        <p className="reg-hint">Resetting signs this designer out of every device. Existing passwords are never shown.</p>
        <div className="reg-field"><label htmlFor={`p-${d.id}`}>New password</label>
          <input id={`p-${d.id}`} type="password" value={pw} maxLength={128} autoComplete="new-password" disabled={update.isPending} onChange={e => setPw(e.target.value)} data-testid={`input-new-password-${d.id}`} /></div>
        <div className="ts-actions"><button className="acct-btn acct-btn-primary" disabled={update.isPending} data-testid={`button-save-password-${d.id}`}>{update.isPending ? 'Saving…' : 'Reset password'}</button></div>
      </form>
    )}
    {mode === 'access' && (
      <div className="ts-panel">
        <p className="reg-hint">{d.disabled
          ? 'The designer will be able to sign in again with their current password.'
          : 'The designer is signed out of every device and cannot sign in. Their papers and attachments stay in their workspace for you.'}</p>
        <div className="ts-actions"><button type="button" className="acct-btn acct-btn-primary" disabled={update.isPending} onClick={() => run({ disabled: !d.disabled }, d.disabled ? 'Account resumed.' : 'Account paused. Papers are retained.')} data-testid={`button-confirm-access-${d.id}`}>
          {update.isPending ? 'Saving…' : d.disabled ? 'Confirm resume' : 'Confirm pause'}
        </button></div>
      </div>
    )}
    {err && <div className="acct-error" role="alert">{err}</div>}
    {ok && <div className="ts-ok" role="status">{ok}</div>}
  </li>;
}

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useListTeamDesigners, useCreateTeamDesigner, useUpdateTeamDesigner,
  getListTeamDesignersQueryKey, type DesignerWorkLocation, type TeamDesigner,
} from '@workspace/api-client-react';
import { ChevronDown, FolderOpen, KeyRound, PencilLine, RotateCcw, UserPlus } from 'lucide-react';
import './account.css';
import './registration.css';
import './team-settings.css';

const ID_RE = /^[a-zA-Z][a-zA-Z0-9._-]{2,63}$/;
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
  const designers = useListTeamDesigners({ request: { headers: { 'X-Textile-Team': ownerId } }, query: { queryKey, refetchOnMount: 'always' } });
  const [formOpen, setFormOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const createTrigger = useRef<HTMLButtonElement>(null);
  const rows = useMemo(() => [...(designers.data ?? [])].sort((a, b) => b.designerNumber - a.designerNumber), [designers.data]);
  const nextNumber = designers.data ? (rows[0]?.designerNumber ?? 0) + 1 : null;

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
          setNotice(`Designer No. ${designer.designerNumber} created: ${designer.name}.`);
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
            {rows.map(d => {
              const open = expandedId === d.id;
              const detailsId = `ts-designer-details-${d.id}`;
              return <li className="ts-designer-card" key={d.id} data-disabled={d.disabled} data-testid={`row-designer-${d.id}`}>
                <button className="ts-item-top" type="button" aria-expanded={open} aria-controls={open ? detailsId : undefined}
                  onClick={() => setExpandedId(open ? null : d.id)} data-testid={`button-designer-details-${d.id}`}>
                  <span className="ts-number" aria-label={`Designer No. ${d.designerNumber}`}>#{d.designerNumber}</span>
                  <span className="ts-card-text">
                    <span className="ts-name" data-testid={`text-designer-name-${d.id}`}>{d.name}</span>
                    {(d.workLocation || d.disabled) && <span className="ts-card-meta">
                      {d.workLocation && <span className="ts-id" data-testid={`text-designer-location-${d.id}`}>{locationLabel(d.workLocation)}</span>}
                      {d.disabled && <span className="ts-badge">Access revoked</span>}
                    </span>}
                  </span>
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
                {open && <div className="ts-item-detail" id={detailsId}><DesignerActions d={d} ownerId={ownerId} onOpen={onOpenWorkspace} /></div>}
              </li>;
            })}
          </ul>}
    </div>
  </section>;
}

export function DesignerCreateForm({ ownerId, nextNumber, numberUnavailable, onCreated, onCancel }: {
  ownerId: string; nextNumber: number | null; numberUnavailable?: boolean; onCreated: (designer: TeamDesigner) => void; onCancel: () => void;
}) {
  const qc = useQueryClient();
  const create = useCreateTeamDesigner({
    request: { headers: { 'X-Textile-Team': ownerId } },
    mutation: { onSuccess: d => {
      const queryKey = designersKey(ownerId);
      qc.setQueryData<TeamDesigner[]>(queryKey, current => current ? [...current.filter(item => item.id !== d.id), d] : [d]);
      void qc.invalidateQueries({ queryKey });
    } },
  });
  const nameInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [workLocation, setWorkLocation] = useState<DesignerWorkLocation | ''>('');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { nameInput.current?.focus(); }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (nextNumber === null || create.isPending) return;
    setError('');
    const n = name.trim(); const id = loginId.trim();
    if (n.length < 2 || n.length > 80) return setError('Name must be 2 to 80 characters.');
    if (!workLocation) return setError('Choose Office or Home.');
    if (!ID_RE.test(id)) return setError('Account ID must be 3 to 64 letters, numbers, dot, underscore or hyphen, starting with a letter.');
    const p = pwProblem(password); if (p) return setError(p);
    create.mutate({ data: { name: n, workLocation, loginId: id, password } }, {
      onSuccess: onCreated,
      onError: err => { setPassword(''); setError(errMsg(err, 'Designer could not be created. The account ID may already be taken.')); },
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
        <div className="reg-field"><label htmlFor="ts-id">Account ID</label>
          <input id="ts-id" data-testid="input-designer-id" value={loginId} maxLength={64} autoCapitalize="off" spellCheck={false} autoComplete="off" onChange={e => setLoginId(e.target.value)} />
          <span className="reg-hint">Starts with a letter. Must be unique across all studios.</span>
        </div>
        <div className="reg-field reg-full"><label htmlFor="ts-pw">Password</label>
          <input id="ts-pw" data-testid="input-designer-password" type="password" value={password} maxLength={128} autoComplete="new-password" onChange={e => setPassword(e.target.value)} />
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

function DesignerActions({ d, ownerId, onOpen }: { d: TeamDesigner; ownerId: string; onOpen: (id: string, name: string) => void }) {
  const qc = useQueryClient();
  const update = useUpdateTeamDesigner({
    request: { headers: { 'X-Textile-Team': ownerId } },
    mutation: { onSuccess: updated => {
      const queryKey = designersKey(ownerId);
      qc.setQueryData<TeamDesigner[]>(queryKey, current => current?.map(item => item.id === updated.id ? updated : item));
      void qc.invalidateQueries({ queryKey });
    } },
  });
  const [mode, setMode] = useState<null | 'name' | 'password' | 'access'>(null);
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
  function open(m: 'name' | 'password' | 'access') { setMode(mode === m ? null : m); setErr(null); setOk(null); setPw(''); setName(d.name); }
  return <>
    <div className="ts-id" data-testid={`text-designer-id-${d.id}`}>ID: {d.loginId} · Added {new Date(d.createdAt).toLocaleDateString()}</div>
    <div className="ts-actions">
      <button type="button" className="acct-btn acct-btn-primary" onClick={() => onOpen(d.id, d.name)} data-testid={`button-open-workspace-${d.id}`}><FolderOpen size={15} aria-hidden /> Open workspace</button>
      <button type="button" className="acct-btn acct-btn-ghost" onClick={() => open('name')} aria-expanded={mode === 'name'} data-testid={`button-edit-name-${d.id}`}><PencilLine size={15} aria-hidden /> Edit name</button>
      <button type="button" className="acct-btn acct-btn-ghost" onClick={() => open('password')} aria-expanded={mode === 'password'} data-testid={`button-reset-password-${d.id}`}><KeyRound size={15} aria-hidden /> Reset password</button>
      <button type="button" className={`acct-btn acct-btn-ghost${d.disabled ? '' : ' ts-danger'}`} onClick={() => open('access')} aria-expanded={mode === 'access'} data-testid={`button-access-${d.id}`}>{d.disabled ? 'Grant access' : 'Revoke access'}</button>
    </div>
    {mode === 'name' && (
      <form className="ts-panel" noValidate onSubmit={e => { e.preventDefault(); const n = name.trim(); if (n.length < 2 || n.length > 80) { setErr('Name must be 2 to 80 characters.'); return; } run({ name: n }, 'Name updated.'); }}>
        <div className="reg-field"><label htmlFor={`n-${d.id}`}>Designer name</label>
          <input id={`n-${d.id}`} value={name} maxLength={80} disabled={update.isPending} onChange={e => setName(e.target.value)} data-testid={`input-edit-name-${d.id}`} /></div>
        <div className="ts-actions"><button className="acct-btn acct-btn-primary" disabled={update.isPending} data-testid={`button-save-name-${d.id}`}>{update.isPending ? 'Saving…' : 'Save name'}</button></div>
      </form>
    )}
    {mode === 'password' && (
      <form className="ts-panel" noValidate onSubmit={e => { e.preventDefault(); const p = pwProblem(pw); if (p) { setErr(p); return; } run({ password: pw }, 'Password reset. Share the new password with the designer in person.'); }}>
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
        <div className="ts-actions"><button type="button" className="acct-btn acct-btn-primary" disabled={update.isPending} onClick={() => run({ disabled: !d.disabled }, d.disabled ? 'Access granted.' : 'Access revoked. Papers are retained.')} data-testid={`button-confirm-access-${d.id}`}>
          {update.isPending ? 'Saving…' : d.disabled ? 'Confirm grant access' : 'Confirm revoke access'}
        </button></div>
      </div>
    )}
    {err && <div className="acct-error" role="alert">{err}</div>}
    {ok && <div className="ts-ok" role="status">{ok}</div>}
  </>;
}

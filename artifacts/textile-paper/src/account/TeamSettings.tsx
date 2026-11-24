import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useListTeamDesigners, useCreateTeamDesigner, useUpdateTeamDesigner, usePublishTeamYarnNames, useGetTeamYarnNames,
  getListTeamDesignersQueryKey, getGetTeamYarnNamesQueryKey, type DesignerWorkLocation, type TeamDesigner,
} from '@workspace/api-client-react';
import { FolderOpen, KeyRound, PencilLine, RotateCcw, Send, ShieldCheck, UserPlus, Users, X } from 'lucide-react';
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

type Props = { ownerId: string; embedded?: boolean; onClose: () => void; onOpenWorkspace: (id: string, name: string) => void; getYarnNames: () => string[] };

export default function TeamSettings({ ownerId, embedded = false, onClose, onOpenWorkspace, getYarnNames }: Props) {
  const qc = useQueryClient();
  const request = { headers: { 'X-Textile-Team': ownerId } };
  const queryKey = designersKey(ownerId);
  const designers = useListTeamDesigners({ request, query: { queryKey, refetchOnMount: 'always' } });
  const published = useGetTeamYarnNames({ request });
  const create = useCreateTeamDesigner({ request });
  const publish = usePublishTeamYarnNames({ request });

  const [name, setName] = useState('');
  const [workLocation, setWorkLocation] = useState<DesignerWorkLocation | ''>('');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [createErr, setCreateErr] = useState<string | null>(null);
  const [createOk, setCreateOk] = useState<string | null>(null);
  const [yarnMsg, setYarnMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const nextNumber = designers.data ? designers.data.reduce((max, item) => Math.max(max, item.designerNumber), 0) + 1 : null;

  function submitCreate(e: FormEvent) {
    e.preventDefault();
    if (nextNumber === null || create.isPending) return;
    setCreateErr(null); setCreateOk(null);
    const n = name.trim(); const id = loginId.trim();
    if (n.length < 2 || n.length > 80) return setCreateErr('Name must be 2 to 80 characters.');
    if (!workLocation) return setCreateErr('Choose Office or Home.');
    if (!ID_RE.test(id)) return setCreateErr('Account ID must be 3 to 64 letters, numbers, dot, underscore or hyphen, starting with a letter.');
    const p = pwProblem(password); if (p) return setCreateErr(p);
    create.mutate({ data: { name: n, workLocation, loginId: id, password } }, {
      onSuccess: (d) => {
        setName(''); setWorkLocation(''); setLoginId(''); setPassword('');
        setCreateOk(`Designer No. ${d.designerNumber} created: ${d.name} (${locationLabel(d.workLocation)}). Sign-in ID: ${d.loginId}. Share the password with them in person.`);
        qc.setQueryData<TeamDesigner[]>(queryKey, current => current ? [...current.filter(item => item.id !== d.id), d] : [d]);
        void qc.invalidateQueries({ queryKey });
      },
      onError: (err) => { setPassword(''); setCreateErr(errMsg(err, 'Designer could not be created. The account ID may already be taken.')); },
    });
  }

  function doPublish() {
    setYarnMsg(null);
    try {
      const names = Array.from(new Set(getYarnNames().map((s) => s.trim()).filter(Boolean)));
      if (names.length > 10000 || names.some(name => name.length > 200)) {
        setYarnMsg({ ok: false, text: 'Share up to 10,000 names, each no longer than 200 characters. No names were changed.' });
        return;
      }
      publish.mutate({ data: { names } }, {
        onSuccess: (r) => { setYarnMsg({ ok: true, text: `${r.length} yarn names published to designers.` }); qc.invalidateQueries({ queryKey: getGetTeamYarnNamesQueryKey() }); },
        onError: (err) => setYarnMsg({ ok: false, text: errMsg(err, 'Yarn names could not be published.') }),
      });
    } catch (error) {
      setYarnMsg({ ok: false, text: error instanceof Error ? error.message : 'The library could not be read. No names were changed.' });
    }
  }

  return (
    <div className={`acct ${embedded ? 'team-settings-embedded' : 'acct-scrollable'}`} role={embedded ? undefined : "dialog"} aria-modal={embedded ? undefined : true} aria-labelledby="ts-title">
      <main className="acct-main" style={{ alignItems: 'flex-start' }}>
        <div className="ts-wrap acct-fade">
          <div className="ts-head">
            <div>
              <span className="acct-eyebrow">User Admin · Settings · Create Designer</span>
              <h1 id="ts-title">Create Designer</h1>
              <p>Create designer accounts, control their access and open their shared workspaces.</p>
            </div>
            <button className="acct-btn acct-btn-ghost" onClick={onClose} data-testid="button-close-team"><X size={16} aria-hidden /> {embedded ? 'Back to Settings' : 'Close'}</button>
          </div>

          <div className="ts-roles">
            <div className="ts-role"><strong><ShieldCheck size={16} aria-hidden /> Admin (you)</strong>Owns the studio, manages designers and keeps yarn rates, denier, GST and transport costs private.</div>
            <div className="ts-role"><strong><Users size={16} aria-hidden /> Designer</strong>Signs in with the ID you create. Sees shared papers and attachments plus published yarn names only.</div>
          </div>

          <form className="acct-card" onSubmit={submitCreate} noValidate>
            <fieldset className="reg-section" disabled={create.isPending}>
              <legend><UserPlus size={15} aria-hidden /> Add designer</legend>
              <div className="reg-grid">
                <div className="reg-field reg-full"><label htmlFor="ts-number">Designer No.</label>
                  <input id="ts-number" data-testid="input-designer-number" value={nextNumber ?? ''} placeholder={designers.isError ? 'Unavailable' : 'Loading…'} readOnly aria-describedby="ts-number-hint" />
                  <span id="ts-number-hint" className="reg-hint">Assigned automatically when you create the designer.</span></div>
                <div className="reg-field"><label htmlFor="ts-name">Designer Name</label>
                  <input id="ts-name" data-testid="input-designer-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></div>
                <div className="reg-field"><label htmlFor="ts-location">Work Location</label>
                  <select id="ts-location" data-testid="select-designer-work-location" value={workLocation} required onChange={e => {
                    const value = e.target.value;
                    setWorkLocation(value === 'office' || value === 'home' ? value : '');
                  }}>
                    <option value="">Select Office or Home</option>
                    <option value="office">Office</option>
                    <option value="home">Home</option>
                  </select></div>
                <div className="reg-field"><label htmlFor="ts-id">Account ID</label>
                  <input id="ts-id" data-testid="input-designer-id" value={loginId} maxLength={64} autoCapitalize="off" spellCheck={false} autoComplete="off" onChange={(e) => setLoginId(e.target.value)} />
                  <span className="reg-hint">Starts with a letter. Must be unique across all studios.</span></div>
                <div className="reg-field reg-full"><label htmlFor="ts-pw">Password</label>
                  <input id="ts-pw" data-testid="input-designer-password" type="password" value={password} maxLength={128} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
                  <span className="reg-hint">8 to 128 characters with letters and numbers. Choose a new one for each designer.</span></div>
              </div>
            </fieldset>
            <div className="acct-stack">
              {createErr && <div className="acct-error" role="alert" data-testid="text-create-error">{createErr}</div>}
              {createOk && <div className="ts-ok" role="status" data-testid="text-create-ok">{createOk}</div>}
              <button className="acct-btn acct-btn-primary" type="submit" disabled={create.isPending || nextNumber === null} data-testid="button-create-designer">
                {create.isPending ? 'Creating...' : 'Create Designer'}
              </button>
            </div>
          </form>

          <section className="acct-card" aria-labelledby="ts-list-title">
            <div className="reg-section" style={{ marginBottom: '.6rem' }}><h2 id="ts-list-title" className="reg-section" style={{ margin: 0, fontSize: '.78rem', letterSpacing: '.14em', textTransform: 'uppercase', color: 'hsl(var(--a-indigo))' }}>Designers</h2></div>
            {designers.isLoading ? (
              <div className="acct-stack" role="status" aria-label="Loading designers"><div className="acct-skel" /><div className="acct-skel" style={{ width: '70%' }} /><div className="acct-skel" style={{ width: '50%' }} /></div>
            ) : designers.isError ? (
              <div className="acct-stack"><div className="acct-error" role="alert">{errMsg(designers.error, 'Designers could not be loaded.')}</div>
                <button className="acct-btn acct-btn-ghost" onClick={() => designers.refetch()} data-testid="button-retry-designers"><RotateCcw size={15} aria-hidden /> Try again</button></div>
            ) : !designers.data?.length ? (
              <div className="ts-empty" data-testid="text-no-designers">No designers yet. Add one above to share papers with your team.</div>
            ) : (
              <ul className="ts-list">{designers.data.map((d) => <DesignerRow key={d.id} d={d} ownerId={ownerId} onOpen={onOpenWorkspace} />)}</ul>
            )}
          </section>

          <section className="acct-card" aria-labelledby="ts-yarn-title">
            <h2 id="ts-yarn-title">Publish yarn names</h2>
            <p>Sends only the current yarn names from your library so designers can pick them. Rates, denier, GST and transport are never sent.</p>
            <div className="acct-stack">
              {published.isLoading ? <div className="acct-skel" style={{ width: '60%' }} /> : published.isError ? (
                <div className="acct-error" role="alert">{errMsg(published.error, 'Published names could not be loaded.')}</div>
              ) : (
                <>
                  <span className="reg-hint" data-testid="text-published-count">{published.data?.length ?? 0} names currently shared</span>
                  {!!published.data?.length && <div className="ts-chips">{published.data.slice(0, 60).map((n) => <span key={n}>{n}</span>)}</div>}
                </>
              )}
              {yarnMsg && <div className={yarnMsg.ok ? 'ts-ok' : 'acct-error'} role={yarnMsg.ok ? 'status' : 'alert'}>{yarnMsg.text}</div>}
              <button className="acct-btn acct-btn-primary" onClick={doPublish} disabled={publish.isPending} data-testid="button-publish-yarns">
                <Send size={16} aria-hidden /> {publish.isPending ? 'Publishing...' : 'Publish yarn names'}
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

function DesignerRow({ d, ownerId, onOpen }: { d: TeamDesigner; ownerId: string; onOpen: (id: string, name: string) => void }) {
  const qc = useQueryClient();
  const update = useUpdateTeamDesigner({ request: { headers: { 'X-Textile-Team': ownerId } } });
  const [mode, setMode] = useState<null | 'name' | 'password' | 'access'>(null);
  const [name, setName] = useState(d.name);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  function run(data: { name?: string; password?: string; disabled?: boolean }, done: string) {
    setErr(null); setOk(null);
    update.mutate({ designerId: d.id, data }, {
      onSuccess: (updated) => {
        const queryKey = designersKey(ownerId);
        qc.setQueryData<TeamDesigner[]>(queryKey, current => current?.map(item => item.id === updated.id ? updated : item));
        setPw(''); setMode(null); setOk(done); void qc.invalidateQueries({ queryKey });
      },
      onError: (e) => { setPw(''); setErr(errMsg(e, 'Change could not be saved.')); },
    });
  }
  function open(m: 'name' | 'password' | 'access') { setMode(mode === m ? null : m); setErr(null); setOk(null); setPw(''); setName(d.name); }

  return (
    <li className="ts-item" data-disabled={d.disabled} data-testid={`row-designer-${d.id}`}>
      <div className="ts-item-top">
        <div>
          <div className="ts-name" data-testid={`text-designer-name-${d.id}`}>{d.name}</div>
          <div className="ts-id" data-testid={`text-designer-number-location-${d.id}`}>Designer No. {d.designerNumber} · {locationLabel(d.workLocation)}</div>
          <div className="ts-id" data-testid={`text-designer-id-${d.id}`}>ID: {d.loginId} - added {new Date(d.createdAt).toLocaleDateString()}</div>
        </div>
        <span className="ts-badge" data-off={d.disabled}>{d.disabled ? 'Access revoked' : 'Active'}</span>
      </div>
      <div className="ts-actions">
        <button className="acct-btn acct-btn-primary" onClick={() => onOpen(d.id, d.name)} data-testid={`button-open-workspace-${d.id}`}><FolderOpen size={15} aria-hidden /> Open workspace</button>
        <button className="acct-btn acct-btn-ghost" onClick={() => open('name')} aria-expanded={mode === 'name'} data-testid={`button-edit-name-${d.id}`}><PencilLine size={15} aria-hidden /> Edit name</button>
        <button className="acct-btn acct-btn-ghost" onClick={() => open('password')} aria-expanded={mode === 'password'} data-testid={`button-reset-password-${d.id}`}><KeyRound size={15} aria-hidden /> Reset password</button>
        <button className={`acct-btn acct-btn-ghost${d.disabled ? '' : ' ts-danger'}`} onClick={() => open('access')} aria-expanded={mode === 'access'} data-testid={`button-access-${d.id}`}>{d.disabled ? 'Grant access' : 'Revoke access'}</button>
      </div>
      {mode === 'name' && (
        <form className="ts-panel" noValidate onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (n.length < 2 || n.length > 80) { setErr('Name must be 2 to 80 characters.'); return; } run({ name: n }, 'Name updated.'); }}>
          <div className="reg-field"><label htmlFor={`n-${d.id}`}>Designer name</label>
            <input id={`n-${d.id}`} value={name} maxLength={80} disabled={update.isPending} onChange={(e) => setName(e.target.value)} data-testid={`input-edit-name-${d.id}`} /></div>
          <div className="reg-row"><button className="acct-btn acct-btn-primary" disabled={update.isPending} data-testid={`button-save-name-${d.id}`}>{update.isPending ? 'Saving...' : 'Save name'}</button></div>
        </form>
      )}
      {mode === 'password' && (
        <form className="ts-panel" noValidate onSubmit={(e) => { e.preventDefault(); const p = pwProblem(pw); if (p) { setErr(p); return; } run({ password: pw }, 'Password reset. Share the new password with the designer in person.'); }}>
          <p className="reg-hint" style={{ margin: 0 }}>Resetting signs this designer out of every device. Existing passwords are never shown.</p>
          <div className="reg-field"><label htmlFor={`p-${d.id}`}>New password</label>
            <input id={`p-${d.id}`} type="password" value={pw} maxLength={128} autoComplete="new-password" disabled={update.isPending} onChange={(e) => setPw(e.target.value)} data-testid={`input-new-password-${d.id}`} /></div>
          <div className="reg-row"><button className="acct-btn acct-btn-primary" disabled={update.isPending} data-testid={`button-save-password-${d.id}`}>{update.isPending ? 'Saving...' : 'Reset password'}</button></div>
        </form>
      )}
      {mode === 'access' && (
        <div className="ts-panel">
          <p className="reg-hint" style={{ margin: 0 }}>{d.disabled
            ? 'The designer will be able to sign in again with their current password.'
            : 'The designer is signed out of every device and cannot sign in. Their papers and attachments stay in their workspace for you.'}</p>
          <div className="reg-row"><button className="acct-btn acct-btn-primary" disabled={update.isPending} onClick={() => run({ disabled: !d.disabled }, d.disabled ? 'Access granted.' : 'Access revoked. Papers are retained.')} data-testid={`button-confirm-access-${d.id}`}>
            {update.isPending ? 'Saving...' : d.disabled ? 'Confirm grant access' : 'Confirm revoke access'}</button></div>
        </div>
      )}
      {err && <div className="acct-error" role="alert">{err}</div>}
      {ok && <div className="ts-ok" role="status">{ok}</div>}
    </li>
  );
}

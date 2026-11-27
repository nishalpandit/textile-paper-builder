import { useState, type FormEvent } from 'react';
import { useAuth } from '@clerk/react';
import { Link, useLocation } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { useLoginDesigner, useLoginYarnManager, getGetTeamIdentityQueryKey } from '@workspace/api-client-react';
import { Eye, EyeOff, Info, LogIn, ShieldCheck } from 'lucide-react';
import './account.css';
import './registration.css';
import './team-settings.css';
import WorkspaceSignInChoices from './WorkspaceSignInChoices';
import { accountRoleLabels } from './workspace-roles';
import type { StaffWorkspaceRole } from '@workspace/api-client-react';

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

function errMsg(e: unknown, fallback: string) {
  const d = (e as { data?: { error?: unknown } } | null)?.data;
  return d && typeof d.error === 'string' && d.error ? d.error : fallback;
}

export default function DesignerSignIn({ yarnManager = false, staffRole }: { yarnManager?: boolean; staffRole?: StaffWorkspaceRole }) {
  const role = staffRole ?? (yarnManager ? 'yarn_manager' : 'designer');
  const label = accountRoleLabels[role];
  const { isLoaded, isSignedIn } = useAuth();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loginOptions = {
    mutation: {
      onSuccess(identity: import('@workspace/api-client-react').TeamIdentity) {
        setPassword('');
        queryClient.clear();
        queryClient.setQueryData(getGetTeamIdentityQueryKey(), identity);
        setLocation('/workspace');
      },
      onError(e: unknown) {
        setPassword('');
        setError(errMsg(e, 'Sign in failed. Check the account ID and password, then try again.'));
      },
    },
  };
  const designerLogin = useLoginDesigner(loginOptions);
  const managerLogin = useLoginYarnManager(loginOptions);
  const login = role === 'designer' ? designerLogin : managerLogin;

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const id = loginId.trim();
    if (id.length < 3 || !password) { setError('Enter the account ID and password your studio admin gave you.'); return; }
    if (role === 'designer') designerLogin.mutate({ data: { loginId: id, password } });
    else managerLogin.mutate({ data: { loginId: id, password, role } });
  }

  return (
    <div className="acct acct-scrollable">
      <header className="acct-top">
        <Link href="/" className="acct-brand" data-testid="link-home">
          <img src={`${basePath}/account-logo.svg`} alt="" />
          <span>Textile Paper Builder<small>{label} sign in</small></span>
        </Link>
      </header>
      <main className="acct-main">
        <div className="acct-card acct-center acct-fade">
          <WorkspaceSignInChoices selected={role} />
          <span className="acct-eyebrow">{label}</span>
          <h2>Sign in to your studio</h2>
          <p>Use the account ID and password your studio admin created for this workspace. Staff accounts cannot register or sign in with email.</p>
          {!isLoaded ? (
            <div className="acct-stack" role="status" aria-label="Loading"><div className="acct-skel" /><div className="acct-skel" style={{ width: '60%' }} /></div>
          ) : isSignedIn ? (
            <div className="acct-stack">
              <div className="acct-note" data-testid="text-admin-signed-in"><Info size={18} aria-hidden />
                <span>This browser is already signed in to a studio admin account. Log out of the admin account first, then return here.</span></div>
              <Link href="/workspace" className="acct-btn acct-btn-primary" data-testid="link-back-workspace">Back to workspace</Link>
            </div>
          ) : (
            <form className="acct-stack" onSubmit={submit} noValidate>
              <div className="reg-field">
                <label htmlFor="ds-id">Account ID</label>
                <input id="ds-id" data-testid="input-login-id" value={loginId} maxLength={64} autoComplete="username"
                  autoCapitalize="off" spellCheck={false} disabled={login.isPending} onChange={(e) => setLoginId(e.target.value)} />
              </div>
              <div className="reg-field">
                <label htmlFor="ds-pw">Password</label>
                <div className="reg-pw">
                  <input id="ds-pw" data-testid="input-password" type={show ? 'text' : 'password'} value={password} maxLength={128}
                    autoComplete="current-password" disabled={login.isPending} onChange={(e) => setPassword(e.target.value)} />
                  <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} data-testid="button-toggle-password">
                    {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                  </button>
                </div>
              </div>
              {error && <div className="acct-error" role="alert" data-testid="text-login-error">{error}</div>}
              <button className="acct-btn acct-btn-primary" type="submit" disabled={login.isPending} data-testid="button-designer-sign-in">
                <LogIn size={16} aria-hidden /> {login.isPending ? 'Signing in...' : 'Sign in'}
              </button>
              <div className="acct-note"><ShieldCheck size={18} aria-hidden />
                <span>Forgot your password? Ask your studio admin to reset it. You can open only your assigned {label} workspace. Admin settings and other workspaces remain private.</span></div>
              <p className="reg-foot">Studio owner? <Link href="/sign-in" className="reg-link" data-testid="link-admin-sign-in">Admin log in</Link></p>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ClerkProvider, SignIn, SignUp, Show, useAuth, useClerk, useUser } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { Switch, Route, Redirect, Link, useLocation, useSearch, Router as WouterRouter } from 'wouter';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { getMainAccount, getGetMainAccountQueryKey, useAuthorizeDesktop, useGetMainAccount } from '@workspace/api-client-react';
import { logoutDesigner, useGetTeamIdentity } from '@workspace/api-client-react';
import { connectDesignFileMainAccount } from '../design-files-client';
import { CheckCircle2, HardDrive, Info, LogOut, MonitorSmartphone, RotateCcw, ShieldCheck } from 'lucide-react';
import './account.css';
import WelcomePage from './WelcomePage';
import RegistrationForm from './RegistrationForm';
import LegalPage from './LegalPage';
import { useRegistration } from './useRegistration';
import { registrationDisplayName } from './registration-model';
import DesignerSignIn from './DesignerSignIn';
import StaffSessionResume from './StaffSessionResume';
import WorkspaceSignInChoices from './WorkspaceSignInChoices';
import { accountRoleLabels } from './workspace-roles';
import { clearOfflineTeamIdentity, readOfflineTeamIdentity, saveOfflineTeamIdentity } from './offline-identity';

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || '/'
    : path;
}

if (!clerkPubKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
}

const FONT = 'Cambria, Georgia, serif';
const INK = 'hsl(236 48% 22%)';
const INDIGO = 'hsl(244 58% 44%)';
const MUTED = 'hsl(232 14% 42%)';
const LINE = 'hsl(228 28% 86%)';
const CARD = 'hsl(40 40% 99%)';

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/account-logo.svg`,
  },
  variables: {
    colorPrimary: INDIGO,
    colorForeground: INK,
    colorMutedForeground: MUTED,
    colorDanger: 'hsl(2 62% 44%)',
    colorBackground: CARD,
    colorInput: CARD,
    colorInputForeground: INK,
    colorNeutral: INK,
    fontFamily: FONT,
    borderRadius: '10px',
  },
  elements: {
    rootBox: { width: '100%', display: 'flex', justifyContent: 'center' },
    cardBox: { background: CARD, borderRadius: 18, width: 440, maxWidth: '100%', overflow: 'hidden', border: `1px solid ${LINE}`, boxShadow: '0 24px 48px -28px hsl(244 58% 44% / .35)' },
    card: { boxShadow: 'none', border: 0, background: 'transparent', borderRadius: 0 },
    footer: { boxShadow: 'none', border: 0, background: 'transparent', borderRadius: 0 },
    headerTitle: { color: INK, fontFamily: FONT, fontSize: '1.4rem', fontWeight: 700 },
    headerSubtitle: { color: MUTED, lineHeight: 1.55 },
    socialButtonsBlockButtonText: { color: INK, fontWeight: 600 },
    formFieldLabel: { color: INK, fontWeight: 700 },
    footerActionLink: { color: INDIGO, fontWeight: 700 },
    footerActionText: { color: MUTED },
    dividerText: { color: MUTED },
    identityPreviewEditButton: { color: INDIGO },
    formFieldSuccessText: { color: 'hsl(152 45% 30%)' },
    alertText: { color: INK },
    logoBox: { height: 44, justifyContent: 'center' },
    logoImage: { height: 44, width: 44 },
    socialButtonsBlockButton: { border: `1px solid ${LINE}`, background: CARD },
    formButtonPrimary: { background: INDIGO, color: CARD, fontWeight: 700, minHeight: 44, boxShadow: 'none' },
    formFieldInput: { border: `1px solid ${LINE}`, background: CARD, color: INK, minHeight: 42 },
    footerAction: { justifyContent: 'center' },
    dividerLine: { background: LINE },
    alert: { border: `1px solid ${LINE}`, background: 'hsl(236 70% 95%)' },
    otpCodeFieldInput: { border: `1px solid ${LINE}`, color: INK },
    formFieldRow: { marginBottom: 4 },
    main: { gap: 18 },
  },
};

/* ---------- Desktop connect params (non-secret, validated) ---------- */
const DESKTOP_KEY = 'textile-paper.desktop-connect';
const B64URL43 = /^[A-Za-z0-9_-]{43}$/;
type DesktopMode = 'signup' | 'login';
type DesktopParams = { challenge: string; port: number; state: string; mode?: DesktopMode };

function parseDesktop(search: string): DesktopParams | null {
  const q = new URLSearchParams(search);
  const challenge = q.get('challenge') ?? '';
  const state = q.get('state') ?? '';
  const portRaw = q.get('port') ?? '';
  if (!B64URL43.test(challenge) || !B64URL43.test(state) || !/^\d{4,5}$/.test(portRaw)) return null;
  const port = Number(portRaw);
  if (port < 1024 || port > 65535) return null;
  const modeRaw = q.get('mode');
  if (modeRaw !== null && modeRaw !== 'signup' && modeRaw !== 'login') return null;
  return modeRaw ? { challenge, port, state, mode: modeRaw } : { challenge, port, state };
}
function desktopQuery(p: DesktopParams) {
  const q = new URLSearchParams({ challenge: p.challenge, port: String(p.port), state: p.state });
  if (p.mode) q.set('mode', p.mode);
  return q.toString();
}
function storeDesktop(p: DesktopParams) {
  try { sessionStorage.setItem(DESKTOP_KEY, desktopQuery(p)); } catch { /* storage unavailable */ }
}
function readDesktop(): DesktopParams | null {
  try { return parseDesktop(sessionStorage.getItem(DESKTOP_KEY) ?? ''); } catch { return null; }
}
function clearDesktop() {
  try { sessionStorage.removeItem(DESKTOP_KEY); } catch { /* ignore */ }
}
function postAuthUrl() {
  const d = readDesktop();
  return d ? `${basePath}/desktop-connect?${desktopQuery(d)}` : `${basePath}/workspace`;
}
function isSafeCallback(url: string, port: number) {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' && u.hostname === '127.0.0.1' && u.port === String(port) && u.pathname === '/callback';
  } catch { return false; }
}

/* ---------- Shared chrome ---------- */
function Shell({ children, scrollable = false }: { children: ReactNode; scrollable?: boolean }) {
  return (
    <div className={`acct${scrollable ? ' acct-scrollable' : ''}`}>
      <header className="acct-top">
        <Link href="/" className="acct-brand" data-testid="link-home">
          <img src={`${basePath}/account-logo.svg`} alt="" />
          <span>Textile Paper Builder<small>Production paper workspace</small></span>
        </Link>
      </header>
      <main className="acct-main">{children}</main>
    </div>
  );
}

function LocalNote() {
  return (
    <div className="acct-note" data-testid="text-local-note">
      <HardDrive size={18} aria-hidden />
      <span>Use the same account on other computers. Turn on workspace sync to share papers online. Existing local papers will only be linked with your permission.</span>
    </div>
  );
}

function Loading({ label }: { label: string }) {
  return (
    <div className="acct-card acct-center" role="status" aria-live="polite">
      <p style={{ marginBottom: '1rem' }}>{label}</p>
      <div className="acct-stack"><div className="acct-skel" style={{ width: '70%' }} /><div className="acct-skel" /><div className="acct-skel" style={{ width: '45%' }} /></div>
    </div>
  );
}

/* ---------- Pages ---------- */
function HomeRedirect() {
  const { isLoaded, isSignedIn } = useAuth();
  const team = useGetTeamIdentity({ query: { enabled: isLoaded && !isSignedIn, retry: false, staleTime: 30_000 } });
  if (!isLoaded) return <Shell><Loading label="Loading the account service…" /></Shell>;
  if (!isSignedIn && team.data) return <Redirect to="/workspace" />;
  return (
    <>
      <Show when="signed-in"><Redirect to="/workspace" /></Show>
      <Show when="signed-out"><WelcomePage /></Show>
    </>
  );
}

function SignInPage() {
  const [location] = useLocation();
  return (
    <StaffSessionResume enabled={location === "/sign-in"}>
    <Shell scrollable>
      <div className="acct-fade" style={{ width: '100%', maxWidth: 400 }}>
        <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} forceRedirectUrl={postAuthUrl()} />
        <WorkspaceSignInChoices selected="admin" />
      </div>
    </Shell>
    </StaffSessionResume>
  );
}

function RegistrationDetails() {
  const controller = useRegistration(postAuthUrl);
  return <RegistrationForm controller={controller} />;
}

function SignUpPage({ hasViewedTerms }: { hasViewedTerms: boolean }) {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <Shell><Loading label="Loading the account service…" /></Shell>;
  if (isSignedIn) return <Redirect to={stripBase(postAuthUrl())} />;
  // Keep Clerk's canonical callback subpaths working for existing flows.
  const isCallback = window.location.pathname.replace(/\/$/, '') !== `${basePath}/sign-up`;
  if (!isCallback && !hasViewedTerms) return <Redirect to="/terms" />;
  return (
    <Shell scrollable>
      {isCallback ? <div className="acct-fade" style={{ width: '100%' }}>
        <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} forceRedirectUrl={postAuthUrl()} />
      </div> : <RegistrationDetails />}
    </Shell>
  );
}

function ProfileForm() {
  const { user } = useUser();
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameOk = name.trim().length > 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!user || !nameOk) return;
    setSaving(true); setError(null);
    try {
      const meta = { ...(user.unsafeMetadata ?? {}) } as Record<string, unknown>;
      meta.fullName = name.trim().slice(0, 80);
      if (company.trim()) meta.company = company.trim(); else delete meta.company;
      await user.update({ unsafeMetadata: meta });
    } catch {
      setError('Could not save your profile. Check your connection and try again.');
    } finally { setSaving(false); }
  }

  return (
    <Shell>
      <form className="acct-card acct-center acct-fade" onSubmit={submit} noValidate>
        <span className="acct-eyebrow">One-time setup</span>
        <h2>Complete your profile</h2>
        <p>Your name is required. Your company name is optional.</p>
        <div className="acct-stack">
          <div className="acct-field">
            <label htmlFor="pf-name">Name</label>
            <input id="pf-name" data-testid="input-name" value={name} maxLength={80} autoComplete="name"
              aria-invalid={touched && !nameOk} aria-describedby="pf-name-err" onChange={(e) => setName(e.target.value)} />
            {touched && !nameOk && <span id="pf-name-err" className="hint" style={{ color: 'hsl(2 62% 44%)' }}>Enter your name.</span>}
          </div>
          <div className="acct-field">
            <label htmlFor="pf-company">Company / Mill <span className="hint">(optional)</span></label>
            <input id="pf-company" data-testid="input-company" value={company} maxLength={120} autoComplete="organization" onChange={(e) => setCompany(e.target.value)} />
          </div>
          {error && <div className="acct-error" role="alert">{error}</div>}
          <button className="acct-btn acct-btn-primary" type="submit" disabled={saving} data-testid="button-save-profile">
            {saving ? 'Saving…' : 'Save and continue'}
          </button>
          <LogoutButton />
        </div>
      </form>
    </Shell>
  );
}

function SignedInGate({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  if (!isLoaded) return <Shell><Loading label="Checking your account…" /></Shell>;
  if (!isSignedIn) return <Redirect to="/" />;
  if (!user) return <Shell><Loading label="Checking your account…" /></Shell>;
  if (!registrationDisplayName(user)) return <ProfileForm />;
  return <>{children}</>;
}

function LogoutButton() {
  const { signOut } = useClerk();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function logout() {
    setPending(true);
    setError('');
    clearDesktop();
    try {
      await signOut({ redirectUrl: basePath || '/' });
      clearOfflineTeamIdentity();
    }
    catch { setError('Could not sign out. Try again.'); setPending(false); }
  }
  return (
    <span>
      <button type="button" data-testid="button-logout" onClick={logout} disabled={pending}>
        <LogOut size={15} aria-hidden /> {pending ? 'Signing out…' : 'Sign out'}
      </button>
      {error && <span role="alert">{error}</span>}
    </span>
  );
}

function WorkspaceInner({ children }: { children: ReactNode }) {
  const account = useGetMainAccount({ query: { queryKey: getGetMainAccountQueryKey(), retry: 1, staleTime: 5 * 60_000 } });
  useEffect(() => {
    if (account.data) saveOfflineTeamIdentity({
      id: account.data.id, ownerId: account.data.id, workspaceId: 'main',
      name: account.data.name, role: 'admin', email: account.data.email,
    });
  }, [account.data]);
  const cached = !navigator.onLine ? readOfflineTeamIdentity() : null;
  const accountData = account.data ?? (cached?.role === 'admin' ? {
    id: cached.id, name: cached.name, email: cached.email ?? '',
  } : null);
  if (account.isLoading && navigator.onLine) return <Shell><Loading label="Verifying your main account…" /></Shell>;
  if (account.isError && !accountData || !accountData) {
    return (
      <Shell>
        <div className="acct-card acct-center acct-fade" role="alert">
          <h2>Could not verify your account</h2>
          <p>Check your internet connection and try again.</p>
          <div className="acct-stack">
            <button className="acct-btn acct-btn-primary" onClick={() => account.refetch()} disabled={account.isFetching} data-testid="button-retry-account">
              <RotateCcw size={16} aria-hidden /> {account.isFetching ? 'Checking…' : 'Try again'}
            </button>
            <LogoutButton />
          </div>
        </div>
      </Shell>
    );
  }
  return (
    <div className="team-account-frame">
      <div className="acct-bar">
        <div className="acct-bar-id">
          <img src={`${basePath}/account-logo.svg`} alt="" width={20} height={20} />
          <span data-testid="text-account-name">{accountData.name}</span>
          <span className="mail" data-testid="text-account-email">{accountData.email}</span>
        </div>
        {!navigator.onLine && <span role="status">Offline · changes stay on this PC until you reconnect</span>}
        <LogoutButton />
      </div>
      {children}
    </div>
  );
}

function DesignerWorkspaceFrame({ children }: { children: ReactNode }) {
  const account = useGetTeamIdentity({ query: { retry: false, staleTime: 30_000 } });
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (account.data) saveOfflineTeamIdentity(account.data);
  }, [account.data]);
  const cached = !navigator.onLine ? readOfflineTeamIdentity() : null;
  const identity = account.data ?? (cached?.role !== 'admin' ? cached : null);
  if (account.isLoading && navigator.onLine) return <Shell><Loading label="Checking your staff account…" /></Shell>;
  if ((account.error as { status?: number } | null)?.status === 401 && navigator.onLine) return <Redirect to="/designer-sign-in" />;
  if (!identity || !['designer', 'yarn_manager', 'matching_manager', 'loom_manager'].includes(identity.role)) return <Shell><div className="acct-card">
    <p role="alert">Could not verify your staff account. Your local work was not changed.</p>
    <button onClick={() => void account.refetch()}>Try again</button>
    <Link href="/designer-sign-in">Designer sign in</Link>
  </div></Shell>;
  const logout = async () => {
    setPending(true); setError('');
    try {
      await logoutDesigner();
      clearOfflineTeamIdentity();
      queryClient.clear();
      window.location.assign(basePath || '/');
    } catch { setError('Could not sign out. Check your connection and try again.'); setPending(false); }
  };
  return <div className="team-account-frame">
    <div className="acct-bar">
      <span>{identity.name} · {accountRoleLabels[identity.role]} account{!navigator.onLine ? ' · Offline' : ''}</span>
      <button disabled={pending} onClick={() => void logout()}>{pending ? 'Signing out…' : 'Sign out'}</button>
      {error && <span role="alert">{error}</span>}
    </div>
    {children}
  </div>;
}
function WorkspaceAccess({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const cached = !navigator.onLine ? readOfflineTeamIdentity() : null;
  if (cached?.role === 'admin') return <WorkspaceInner>{children}</WorkspaceInner>;
  if (!isLoaded) return <Shell><Loading label="Checking your account…" /></Shell>;
  if (isSignedIn) return <SignedInGate><WorkspaceInner>{children}</WorkspaceInner></SignedInGate>;
  return <DesignerWorkspaceFrame>{children}</DesignerWorkspaceFrame>;
}

function DesktopConnect() {
  const search = useSearch();
  const params = parseDesktop(search);
  const { isLoaded, isSignedIn } = useAuth();

  useEffect(() => { if (params) storeDesktop(params); }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!params) {
    return (
      <Shell>
        <div className="acct-card acct-center acct-fade" role="alert">
          <h2>Invalid connection link</h2>
          <p>This link is incomplete or has changed. Start sign-in from the Windows app again to open a new link.</p>
          <Link href="/" className="acct-btn acct-btn-ghost" data-testid="link-home-invalid">Go to home page</Link>
        </div>
      </Shell>
    );
  }
  if (!isLoaded) return <Shell><Loading label="Checking your account…" /></Shell>;
  if (!isSignedIn) {
    return (
      <Shell>
        <div className="acct-card acct-center acct-fade">
          <span className="acct-eyebrow">Windows app</span>
          <h2>Connect your main account</h2>
          <p>After signing in or creating an account, you will return here to approve access for the app.</p>
          <div className="acct-stack">
            {params.mode === 'signup' ? (
              <>
                <Link href="/sign-up" className="acct-btn acct-btn-primary" data-testid="link-desktop-signup">Create account</Link>
                <Link href="/sign-in" className="acct-btn acct-btn-ghost" data-testid="link-desktop-login">Already have an account? Sign in</Link>
              </>
            ) : (
              <>
                <Link href="/sign-in" className="acct-btn acct-btn-primary" data-testid="link-desktop-login">Sign in</Link>
                <Link href="/sign-up" className="acct-btn acct-btn-ghost" data-testid="link-desktop-signup">Create account</Link>
              </>
            )}
            <LocalNote />
          </div>
        </div>
      </Shell>
    );
  }
  return <SignedInGate><DesktopConsent params={params} /></SignedInGate>;
}

function DesktopConsent({ params }: { params: DesktopParams }) {
  const { user } = useUser();
  const authorize = useAuthorizeDesktop();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const email = user?.primaryEmailAddress?.emailAddress ?? '';

  function approve() {
    setError(null);
    authorize.mutate({ data: { challenge: params.challenge, port: params.port, state: params.state } }, {
      onSuccess: (res) => {
        if (!isSafeCallback(res.redirectUrl, params.port)) {
          setError('The return address could not be verified. You were not redirected.');
          return;
        }
        clearDesktop();
        setDone(true);
        window.location.assign(res.redirectUrl);
      },
      onError: () => setError('Could not approve access. The link may have expired. Start again from the Windows app.'),
    });
  }

  return (
    <Shell>
      <div className="acct-card acct-center acct-fade">
        <span className="acct-eyebrow"><MonitorSmartphone size={14} aria-hidden /> Windows app</span>
        <h2>Allow this app to sign in?</h2>
        <p>The installed Textile Paper Builder app is requesting access to your main account.</p>
        <dl className="acct-dl">
          <dt>Name</dt><dd data-testid="text-consent-name">{user ? registrationDisplayName(user) : ''}</dd>
          <dt>Email</dt><dd data-testid="text-consent-email">{email}</dd>
          <dt>Local port</dt><dd>{params.port}</dd>
        </dl>
        <div className="acct-stack">
          <div className="acct-note"><ShieldCheck size={18} aria-hidden /><span>Only approve this request if you just started signing in from the Windows app.</span></div>
          <LocalNote />
          {error && <div className="acct-error" role="alert">{error}</div>}
          {done ? (
            <div className="acct-note" role="status"><CheckCircle2 size={18} aria-hidden /><span>Access approved. Return to the Windows app.</span></div>
          ) : (
            <button className="acct-btn acct-btn-primary" onClick={approve} disabled={authorize.isPending} data-testid="button-authorize-desktop">
              {authorize.isPending ? 'Approving…' : 'Allow access'}
            </button>
          )}
          <Link href="/workspace" className="acct-btn acct-btn-ghost" onClick={() => clearDesktop()} data-testid="link-cancel-desktop">Cancel</Link>
        </div>
      </div>
    </Shell>
  );
}

function NotFound() {
  return (
    <Shell>
      <div className="acct-card acct-center">
        <h2>Page not found</h2>
        <p><Info size={16} aria-hidden /> This page does not exist.</p>
        <Link href="/" className="acct-btn acct-btn-ghost" data-testid="link-home-404">Go to home page</Link>
      </div>
    </Shell>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener, signOut } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    connectDesignFileMainAccount({
      getUser: () => getMainAccount(),
      logout: async () => { clearDesktop(); await signOut({ redirectUrl: basePath || '/' }); },
    });
    return () => connectDesignFileMainAccount(null);
  }, [signOut]);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) {
        queryClient.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);

  return null;
}

function ClerkProviderWithRoutes({ children, queryClient }: { children: ReactNode; queryClient: QueryClient }) {
  const [, setLocation] = useLocation();
  const [hasViewedTerms, setHasViewedTerms] = useState(false);

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: {
          start: {
            title: 'Sign in',
            subtitle: 'Access your Textile Paper Builder account',
          },
        },
        signUp: {
          start: {
            title: 'Create your account',
            subtitle: 'Use the same account on any computer',
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <Switch>
          <Route path="/" component={HomeRedirect} />
          <Route path="/sign-in/*?" component={SignInPage} />
          <Route path="/designer-sign-in"><StaffSessionResume><DesignerSignIn /></StaffSessionResume></Route>
          <Route path="/yarn-manager-sign-in"><StaffSessionResume><DesignerSignIn yarnManager /></StaffSessionResume></Route>
          <Route path="/matching-sign-in"><StaffSessionResume><DesignerSignIn staffRole="matching_manager" /></StaffSessionResume></Route>
          <Route path="/loom-sign-in"><StaffSessionResume><DesignerSignIn staffRole="loom_manager" /></StaffSessionResume></Route>
          <Route path="/terms">
            <Shell scrollable><LegalPage kind="terms" onContinue={() => {
              setHasViewedTerms(true);
              setLocation('/sign-up');
            }} /></Shell>
          </Route>
          <Route path="/privacy"><Shell scrollable><LegalPage kind="privacy" /></Shell></Route>
          <Route path="/sign-up/*?"><SignUpPage hasViewedTerms={hasViewedTerms} /></Route>
          <Route path="/workspace">
            <WorkspaceAccess>{children}</WorkspaceAccess>
          </Route>
          <Route path="/desktop-connect" component={DesktopConnect} />
          <Route component={NotFound} />
        </Switch>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

export default function AccountRoot({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes queryClient={queryClient}>{children}</ClerkProviderWithRoutes>
    </WouterRouter>
  );
}

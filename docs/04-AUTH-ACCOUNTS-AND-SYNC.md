# 04 — Authentication, Accounts, Sync Engines & Electron Architecture

This document details every authentication path, explains the exact split between portable code and Replit-specific login/proxy setup, and maps both real-time 3-way-merge synchronization engines.

---

## 1. Entry Switching (`artifacts/textile-paper/src/main.tsx`)

`import.meta.env.VITE_DESKTOP_MODE === 'true'` selects the root lazily:

- `false` (web & **Online Windows** `online-main.cjs`) → `src/account/WebAccountApp.tsx` → `<AccountRoot><AccountWorkspace /></AccountRoot>`
- `true` (**Hybrid/Offline Windows** `main.cjs`) → `src/account/DesktopWorkspace.tsx`

---

## 2. All Five Authentication Paths

### 2.1 Web Main Admin Account (Clerk)
- **Files:** `src/account/AccountRoot.tsx`, `RegistrationForm.tsx`, `useRegistration.ts`, `LegalPage.tsx`, `AdminProfilePage.tsx`, `AdminProfileForm.tsx`, `registration-model.ts`, `admin-profile-model.ts`, `api-server/src/middlewares/clerkProxyMiddleware.ts`, `api-server/src/routes/account.ts`.
- **Frontend Clerk setup:**
  - `clerkPubKey = publishableKeyFromHost(window.location.hostname, import.meta.env.VITE_CLERK_PUBLISHABLE_KEY)` (throws if missing).
  - `clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL` passed to `<ClerkProvider proxyUrl={clerkProxyUrl}>`.
  - Prebuilt `dist/public/assets/WebAccountApp-BL036Jqp.js` bakes in a **Clerk TEST key**: `pk_test_[REDACTED length=52]` with `proxyUrl = undefined`.
- **Routes (`WouterRouter base={basePath}`):**
  - `/` → `HomeRedirect` (redirects to `/workspace` if Clerk or staff session valid; else renders `WelcomePage` with `SamplePaperPreview`).
  - `/sign-in/*?` → Clerk `<SignIn />` + `WorkspaceSignInChoices`, wrapped in `StaffSessionResume` (only on exact `/sign-in`).
  - `/terms` → `LegalPage kind="terms"` (`LEGAL_VERSION = '2026-11-23'`). Clicking Continue unlocks `/sign-up`.
  - `/privacy` → `LegalPage kind="privacy"`.
  - `/sign-up/*?` → Redirects to `/terms` unless `hasViewedTerms`; custom 2-step `RegistrationForm` (`signUp.password` + `#clerk-captcha` + 6-digit email verification with 60s resend cooldown + `signUp.finalize()`).
  - `/workspace` → `WorkspaceAccess` (checks offline admin cache if `!navigator.onLine`, else Clerk `SignedInGate` → `ProfileForm` if name missing → `WorkspaceInner`, else `DesignerWorkspaceFrame`).
  - `/desktop-connect` → `DesktopConnect` / `DesktopConsent` for native Windows login handoff.
- **Profile Metadata:** Stored in Clerk `user.unsafeMetadata` (`fullName`, `company`, `registrationProfile: { phone, gstNumber, billingAddress, city, state, pincode, country, termsVersion, privacyVersion, consent }`). Polled every 15s in `AdminProfilePage`; protects edits with `setSyncDraftOpen('profile', editing)`.
- **Backend Verification:** `accountForSession(userId, sessionId)` hits Clerk's API (`sessions.getSession` + `users.getUser`) on **every** authenticated request; requires active session, not banned/locked, and verified primary email.

### 2.2 Staff Subaccounts (`designer`, `yarn_manager`, `matching_manager`, `loom_manager`)
- **100% standalone — does NOT depend on Clerk!**
- **Password hashing (`team-auth.ts`):** Node `crypto.scrypt` (`N=16384, r=8, p=1`), 16-byte random salt, 64-byte derived key, format `scrypt:<salt>:<hex>`, verified with `timingSafeEqual` (dummy `scrypt` run when user missing).
- **Cookie:** `textile_designer_session`, value = 64-char hex (32 random bytes); DB stores **SHA-256 hex digest only**. Attributes: `httpOnly`, `sameSite: "lax"`, `path: "/api/team"`, `maxAge: 365 days`, `secure` on HTTPS/prod.
- **Sliding Renewal:** If `<30 days` remain, extends DB `expires_at` by 1 year and re-sets cookie.
- **Session Resume (`StaffSessionResume.tsx`):** Wraps all 5 sign-in routes (exact `/sign-in` match only). Calls `useGetTeamIdentity({ cache: 'no-store' })` when Clerk is signed out; if a valid staff cookie returns `role !== 'admin'`, redirects straight to `/workspace` without retyping credentials.
- **Precedence:** If a Clerk admin is signed in, Clerk wins and deletes any leftover staff session cookie row.
- **Revocation:** Password reset or `disabled: true` deletes all session rows in the same transaction. Logout clears DB row + cookie + `textile-offline-team-identity-v1`.
- **Rate Limiting (`textile_login_limits`):** Postgres upsert counter (15-min window): `100 / IP`, `10 / loginId`.
- **Company Header:** `X-Textile-Team: <ownerId>` guards against cross-company requests (mismatch → `409`).
- **Offline Identity Cache (`offline-identity.ts`):** `localStorage['textile-offline-team-identity-v1']` validates strict `(role, id, ownerId, workspaceId, name)` tuple; cleared on logout.

```mermaid
sequenceDiagram
    participant U as Staff / Admin Browser
    participant App as React Frontend
    participant API as Express 5 API
    participant DB as PostgreSQL
    participant Clerk as Clerk Cloud / Proxy

    alt Main Admin (Clerk)
        U->>App: Sign in (/sign-in)
        App->>Clerk: Authenticate (pk_test / pk_live)
        Clerk-->>App: Session JWT / cookie
        App->>API: GET /api/account/me
        API->>Clerk: getSession + getUser (every request)
        Clerk-->>API: Active & verified email
        API-->>App: 200 { id, name, email }
    else Staff (Designer / Yarn / Matching / Loom)
        U->>App: Login ID + Password + Role choice
        App->>API: POST /api/team/{designer|yarn-manager}-login
        API->>DB: Rate limit check + scrypt verify + create session (1y)
        API-->>App: Set-Cookie textile_designer_session + 200 TeamIdentity
        App->>U: Redirect directly to assigned /workspace module
    end
```

### 2.3 Native Desktop PKCE + HMAC Protocol (`electron/main.cjs` + `desktop-account.cjs`)
Used by the **1.0.0 hybrid local-bundle Windows app** (NOT `online-main.cjs`).
- **Config:** Reads `electron/online-config.json` (`{ accountUrl }`). Requires `https:`, no credentials/query/hash, `pathname === '/'`, rejects `*.replit.dev`.
- **Flow:**
  1. Generates 32-byte base64url `verifier`, SHA-256 `challenge`, 32-byte `state`.
  2. Starts ephemeral loopback server `http://127.0.0.1:0/callback` (5-min timeout, strict `Host` + `GET` + `state` checks).
  3. Opens system browser → `${serviceUrl}/desktop-connect?challenge=...&state=...&port=...&mode=login|signup`.
  4. Web app validates params (`sessionStorage['textile-paper.desktop-connect']`), ensures Clerk sign-in + profile, calls `POST /api/desktop/authorize` → returns `http://127.0.0.1:<port>/callback?state=...&code=<grant>`.
  5. Desktop receives `code`, calls `POST /api/desktop/exchange { code, verifier }`.
  6. Server verifies HMAC-SHA256 (`SESSION_SECRET`, `>=16` chars), expiry (**90s**), `SHA256(verifier) === challenge`, and live Clerk session. Returns `desktop-session` proof (**30d** TTL, `offlineUntil: +7d`). *(⚠️ Nonce is not tracked — replayable for 90s!)*
  7. Desktop encrypts `{ user, token, expiresAt, offlineUntil, serviceUrl }` via Electron `safeStorage.encryptString` → `%APPDATA%\Textile Paper Builder\online-account.bin` (atomic `.tmp` + rename, mode `0o600`, no plaintext fallback).
  8. Revalidates on startup via `GET /api/desktop/session` (`Authorization: Bearer <token>`); 401/403 deletes file; network error uses saved lease if `offlineUntil > now`. Checks lease every 30s.
- **IPC Bridge (`electron/preload.cjs` → `window.textileAccount`):**
  - `account:state`, `account:signin` (`/sign-in.html` only), `account:signout`, `account:cancel` (`/sign-in.html` only), `account:changed`.
  - `loom-shed:sync` (`/index.html` only) → proxies `GET`/`PUT /api/desktop/loom-shed` (4 MB limit).
  - `company-module:sync` (`/index.html` only) → proxies `GET`/`PUT /api/desktop/modules/{matching|costing}` (4 MB limit).
  - **Gap:** `DesktopWorkspace.tsx` does **NOT** mount `TeamSync` or `YarnSyncProvider` — only `LoomSyncProvider` and `CompanySyncProvider`!
- **Per-account partitions:** `%APPDATA%\Textile Paper Builder\account-workspaces.json` maps `userId → 'legacy' | persist:account-<sha256[0..32]>`.

### 2.4 Online Windows Desktop Shell (`electron/online-main.cjs`)
Used by **1.1.0 / 1.1.1 / 1.1.2 Online Setup**.
- Pure remote-web Electron wrapper: **no preload script, no `window.textileAccount`, no local bundle, no `safeStorage`, no custom protocol/deep links**.
- Reads `online-config.json` (`{ accountUrl }`); rejects `*.replit.dev`, `localhost`, `127.0.0.1`, non-HTTPS.
- Separate data dir: `%APPDATA%\Textile Paper Builder Online` (`com.textilepaper.builder.online`).
- Loads `${origin}/sign-in` inside hardened `BrowserWindow` (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, `webviewTag: false`, all permission requests denied). External `https://` links open in system browser.
- Falls back to bundled `online-offline.html` with a "Try again" link on load failure.
- Supports **everything** the web app supports (Clerk, all staff roles, SSE, Designer sync, Yarn sync, Matching, Costing, Loom Shed).

### 2.5 Legacy Offline Local Profile (`design-files-client.ts`)
- Still contains `createLocalDesignFileUser` / `readLocalDesignFileUser` (`localStorage['textile-paper-offline-user-v1']`) and IndexedDB `textile-paper-offline-files-v1` fallback when `VITE_DESKTOP_MODE=true` and `!window.textileAccount`.
- Also contains legacy Replit Auth fallback `/api/login?returnTo=...` (`/api/auth/user`, `/api/auth/logout`) when both `getTeamContext()` and `mainAccount` are null.

---

## 3. Account Storage Isolation (`src/account-storage.ts`)

- Raw `localStorage['textile-main-account-workspaces-v1']` stores `{ legacyOwner?, accounts: Record<userId, "legacy" | "private"> }`.
- New web logins always use `"private"` → `activePrefix = "textile-account:${userId}:"`.
- Module staff use `module-staff:${ownerId}:${id}` private scope.
- Designers share `ownerId` private scope (`workspaceId: 'main'`).
- Unowned legacy keys (`loom-*`, `textile-paper-*`) stay untouched unless explicitly claimed.
- `bindAccountStorage()` pins the prefix so late async responses after account switch cannot write into the wrong account.
- Every `setItem`/`removeItem` emits `CustomEvent("textile-workspace-saved", { detail: { key, scope } })`.

---

## 4. Real-Time Sync Architecture

### 4.1 Shared Sync Primitives
- **3-Way Merge (`src/sync-merge.ts`):** Deterministic sorted-key JSON comparison.
  - `/documents/@<id>/updatedAt` chooses the newer ISO timestamp without conflict.
  - Plain objects merge key-by-key (deletions tracked via `removed` symbol).
  - Arrays of objects with unique string `.id` merge by ID; relative reorder emits `$order` conflict only if both sides reordered differently.
  - Concurrent scalar edits or arrays without IDs emit explicit conflict paths — **never silently overwritten**.
- **Draft Protection (`src/sync-drafts.ts`):** Tracks open forms (`profile`, `matching`, `costing`, `yarn-editor`, etc.). Blocks incoming writes if module draft is open, any `[role="dialog"]`/`[role="alertdialog"]` is open (outside `.workspace-connection-panel`), or an input/textarea/select/`contenteditable` is focused.
- **Navigation Canonicalization (`src/sync-navigation.ts`):** Pins `activeBeamId`, `activeTabId`, and `activeId` to index `0` in sync payloads so switching tabs on two PCs never creates false conflicts.
- **Hydration (`src/sync-hydration.ts`):** Dispatches `CustomEvent('textile-workspace-hydrated')` and synthetic `StorageEvent('storage')` for `loom-sales-*`.

### 4.2 Engine A: Designer Papers Sync (`src/team-sync.ts`, `team-sync-store.ts`, `team-files.ts`)
- **Scope (`sharedPaperKey` regex):** `loom-(paper-designs|sheet|quality-names|paper-quality-names|paper-choices|paper-quality-choices|workspace-tabs|workspace-beams|sales-pick-charges|sales-fabric-pricing)-v[12](:[a-zA-Z0-9_-]+)*`. Excludes yarn pricing, account settings, credentials, Loom Shed, Matching, Sales metres/global defaults.
- **Triggers:** Startup (auto-enabled), **SSE** `/api/team/workspaces/${workspaceId}/events`, **12s poll**, `online`, `focusout` (250ms), `textile-workspace-saved` (1000ms).
- **State Store:** IndexedDB `textile-team-sync-state-v1` (store `states`, key `${ownerId}:${workspaceId}`), keeping `baseSnapshot`, `revision`, SHA-256 `fingerprint`, and recovery copies (3 normal + unlimited `protected: true`).
- **Commit:** Uploads JSON snapshot blob (max 64 MB) in 3 steps (`reserve` → `XHR PUT` → `complete`), then `PUT /api/team/workspaces/main` with `expectedRevision`. HTTP `409` or conflict pauses in explicit conflict UI (`Open online copy` / `Upload my changes`, both backing up locally first).
- **Attachments (`team-files.ts`):** Same 3-step upload (max 150 MB), downloads via `/api/team/workspaces/main/assets/${assetId}`, soft-delete via `DELETE`.

### 4.3 Engine B: Single-Document Offline-First Engine (`LoomSyncEngine` / `OfflineDocumentSyncEngine`)
Shared across **4** synced modules, persisting state & up to 10 deduplicated recovery copies in IndexedDB `textile-company-loom-sync-v1`:

| Provider | Resource / Key | Roles (Read / Write) | Transport & Triggers |
|---|---|---|---|
| `LoomSyncProvider` | `loom-shed` (`${ownerId}:${scope}`, 4 MB max) | `admin`, `loom_manager` | Web: SSE `/api/team/updates/loom-shed/events` + 15s poll + 700ms debounce. Desktop: IPC `loom-shed:sync` (no SSE). |
| `CompanySyncProvider` | `matching` (`module:${ownerId}:matching:${scope}`, 4 MB) | `admin`, `matching_manager` | Web: SSE + 15s poll + 900ms debounce. Desktop: IPC `company-module:sync` (no SSE). |
| `CompanySyncProvider` | `costing` (`module:${ownerId}:costing:${scope}`, 4 MB) | `admin` only | Web: SSE + 15s poll + 900ms debounce. Desktop: IPC `company-module:sync` (no SSE). |
| `YarnSyncProvider` | `yarn-library` (`yarn-library:${ownerId}:${id}`) | Write: `admin`, `yarn_manager`. Read-only: `designer`, `matching_manager`, `loom_manager` | Web API only (no desktop IPC proxy). SSE + 15s poll + `online`/`focus`/`storage`. Local key: `textile-company-yarn-document:${ownerId}:${id}`. |

- **New-PC Safety:** A missing local key is treated as `newPC`, never as an intentional deletion of the cloud copy. `CompanySyncProvider` runs initial sync before mounting children.
- **Connection Indicator (`WorkspaceConnection.tsx`):** Single bottom-bar outline cloud icon; polls `/api/healthz` every 20s (5s timeout) and surfaces any sync error/conflict on click.

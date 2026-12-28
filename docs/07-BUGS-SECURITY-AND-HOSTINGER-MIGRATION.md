# 07 — Bugs, Security Audit, Env Vars & Hostinger Migration Guide

All findings below are code-verified against the extracted repository.

---

## 1. Security Vulnerabilities & Backend Bugs (`artifacts/api-server`)

| Severity | Issue | Location | Details |
|---|---|---|---|
| **HIGH** | Replayable desktop auth grant | `routes/account.ts:68-100`, `lib/desktop-proof.ts` | `desktop-grant` contains a `nonce`, but it is never stored or invalidated on exchange — reusable for its entire 90s TTL. |
| **HIGH** | Permissive CORS + missing origin checks | `app.ts:37`, `account.ts`, `loom-shed.ts`, `company-modules.ts`, `team-events.ts` | `cors({ credentials: true, origin: true })` reflects **any** `Origin` with credentials. `GET /account/me`, `GET /team/loom-shed`, `GET /team/modules/:id`, and both SSE endpoints lack `assertTeamOrigin`. |
| **HIGH** | `X-Forwarded-Host` spoofing & missing `trust proxy` | `clerkProxyMiddleware.ts:46-53`, `app.ts` | Trusts leftmost `x-forwarded-host` for CSRF origin check. Missing `app.set("trust proxy", 1)` breaks `req.ip` behind Nginx/OpenLiteSpeed, collapsing all users into one rate-limit bucket (and breaking `req.secure`). |
| **HIGH** | Yarn catalogue exposes prices to all roles | `routes/yarn-managers.ts:105` | `GET /team/yarn-catalogue` returns full prices, GST, transportation, shadeNo, and lotNo to `designer`, `matching_manager`, and `loom_manager` (contradicts OpenAPI spec; note memory doc `designer-team-accounts.md` explicitly allows designers full catalogue read-only, while OpenAPI was never updated). |
| **MED** | Uncaught `SESSION_SECRET` crash | `routes/loom-shed.ts:30` | `readDesktopProof` runs outside `try/catch`; missing/short `SESSION_SECRET` returns unhandled 500 HTML instead of 503 JSON on desktop sync routes. |
| **MED** | Sticky DB `LISTEN` client & double-release risk | `lib/team-events.ts:43-60` | Dedicated pool client is never released when `subscribers.size === 0` (holds 1/10 default pool slots forever). Double `client.release(true)` possible if `LISTEN` rejects and emits `error`. |
| **MED** | `PUT /team/yarn-names` silent no-op | `routes/team.ts:181,185` | Once `teamYarnCatalogues.revision >= 1`, `GET` ignores `teams.yarnNames`, yet `PUT` still succeeds with `200`. |
| **MED** | `PUT /team/yarn-catalogue` drops omitted `transportation` | `routes/yarn-managers.ts:135-140` | Preserves omitted `filament/tpm/color/shadeNo/lotNo` from prior item, but forgets `transportation`. |
| **MED** | Rate-limit growth & missing indexes | `routes/yarn-managers.ts:79-103`, `schema/team.ts` | `yarn-manager-login` never clears limits on success, never purges expired rows, and omits `Retry-After`. No indexes on `expires_at` in `teamLoginLimits`, `designerSessions`, `yarnManagerSessions`. |
| **MED** | Concurrent upload completion race | `routes/team-cloud.ts:104-139` | Two parallel `/complete` calls can both copy staging to separate `team-sealed/<uuid>` objects (orphaning one). Signed PUT URLs enforce no size/type limit on upload itself. |
| **MED** | Orphaned object storage blobs | `routes/team-cloud.ts:162` | Soft-deleted attachments, superseded snapshots, and abandoned reservations are never deleted from storage. |
| **MED** | Missing global Express error handler | `app.ts`, `team.ts:196` | Only `teamRouter` catches errors as JSON `503`. Errors in `loom-shed`, `company-modules`, `account`, `team-events`, or `express.json()` emit HTML 500s. |
| **LOW** | Stale-revision idempotency & duplicate SSE | `loom-shed.ts:58`, `company-modules.ts:32`, `team-cloud.ts:44` | Checks identical content/assetId *before* `expectedRevision`, returning `200` on stale `PUT` and still emitting SSE. |
| **LOW** | Missing SSE on yarn purchases | `routes/yarn-stock.ts:49` | `POST .../purchases` does not notify `yarn-library` subscribers. |
| **LOW** | `DELETE /team/yarn-managers/:id` returns `409` on missing ID | `routes/yarn-managers.ts:74-76` | Should return `404` for nonexistent/deleted records. |
| **LOW** | Active SSE streams ignore revocation | `routes/team-events.ts` | Disabled/logged-out users keep receiving `{ resource, revision }` pings until disconnect. |
| **LOW** | No graceful shutdown | `src/index.ts` | No `SIGTERM`/`SIGINT` handling for HTTP server, SSE streams, `LISTEN` client, or `pg.Pool`. |
| **LOW** | Schema integrity gaps | `lib/db/src/schema/*` | Missing FKs on 4 `company_*` tables; `textile_company_module_versions` mixes module JSON docs & raw yarn arrays; non-unique `textile_paper_versions` index; no `updated_at` on `textile_yarn_catalogues`; no SQL CHECK constraints on enum columns. |
| **LOW** | Unused deps & dead backend code | `api-server/` | `cookie-parser`, `google-auth-library`, `objectAcl.ts`, `getPublicObjectSearchPaths`, `searchPublicObject`, `downloadObject`, `trySetObjectEntityAclPolicy`, `canAccessObjectEntity`, `insert*Schema`, duplicate 5mb `json()` parser in `loom-shed.ts:49`. |

---

## 2. Frontend Bugs, Quirks, Dead Code & Placeholders (`artifacts/textile-paper`)

1. **Thumbnails/Exports hardcode `"Lino end's"`** (`PaperThumbnail.tsx:73` vs `App.tsx:797`) — edited `details.warpNote` never appears in thumbnails, JPGs, PDFs, or bulk print.
2. **Rounding & error-display mismatch** (`PaperThumbnail.tsx` vs `App.tsx`) — Average Pick shows `2 dp` in thumbnails/exports vs `3 dp` in editor & `synchronizeLoomPick`; thumbnails ignore `weftErrors` when showing `totalWpm`/`weight`; thumbnails don't clamp `swatchScale`/`swatchScaleY` to `maxX`/`maxY`; `.pd-preview-brand` omits `text-transform: uppercase`.
3. **Hardcoded `/api/` SSE URLs ignore `BASE_URL`** (`CompanySyncProvider.tsx:48`, `YarnSyncProvider.tsx:104`, `LoomSyncProvider.tsx:40`) — same issue for root paths in `public/sw.js`.
4. **Daily Backup misses 5 modules** (`workspace-backup.ts`) — only saves `sharedPaperKey`; omits Matching Center, Loom Shed, Yarn Library, Sales metres, and Sales global defaults.
5. **Mixed W.P/M rounding in costing** (`sales-yarn-cost.ts:22-24`) — warp/edge multiply rate by 3-dp rounded `row.wpm` while weft uses unrounded float; paise rounding happens per row, per subtotal/GST/total, and before multiplying by `metres`.
6. **Loose vs strict parsing** — `App.tsx`'s `number()` uses `parseFloat` while calculations enforce strict non-negative decimal regex.
7. **UTC default date** (`App.tsx:77,104`) — `new Date().toISOString().slice(0, 10)` can be off by one day in IST.
8. **Render-time perf quirk** (`App.tsx:502` → `sales-costing-store.ts:120`) — inline `pricing` object breaks `useMemo` every render, re-parsing other pages' `localStorage` archives on every keystroke.
9. **Design File PNG mismatch** (`design-files-client.ts:10-18,108`, `DesignFiles.tsx:222`) — swatch & local save accept PNG, but `DESIGN_FILE_EXTENSIONS` omits `png` and preview only renders `.bmp/.jpg/.jpeg`.
10. **Single vs Bulk JPG filenames differ** — Single uses `${designNo||'Untitled-design'}.jpg`; Bulk uses `Untitled-${weftCount}Weft` + ` (Copy)`.
11. **Auto-capture vs Apply-only** (`paper-workspace.ts:255`) — Warp/Title wait for explicit Apply, while `weftOneDefaults`/`weftDefaults` auto-capture when `sourceId === active.id`.
12. **`loom-matching-paper-numbers-v1` not synced** — missing from `company-sync/module-document.ts` allowlist (works anyway because `nextMatchingPaperNumber` scans surviving papers).
13. **`parseLoomShed` mutates input in place** (`loom-shed-model.ts:144,167`); Loom warp-color editor forbids custom non-library yarn names.
14. **Desktop hybrid (`main.cjs`) sync gap** — `DesktopWorkspace.tsx` omits `TeamSync` and `YarnSyncProvider`.
15. **URL revocation inconsistency** — `paper-export.ts` waits `60s`; sync download helpers revoke after `1s`.
16. **Unused / dead code** — `src/matching/matching-store.ts` (`useMatchingStore`, `loom-matching-center-v1`), `roundAveragePick`, `averagePickFromCard`, `cardFromAveragePick`, `calculateSheetFabricCost`, `useWorkspaceTabs`, `src/pages/not-found.tsx`, legacy `input.list` branches (`App.tsx`, `FillGuide.tsx`).
17. **Placeholder UI** — `LoomShedWorkspace.tsx` (`D.A. Pick` hardcoded `—`, `Machine History` stub); `SalesSettingsNotice.tsx` (`create-production-account`, `plan-bills`, `storage` not enabled).
18. **`AppUpdateNotice` uses raw `localStorage`** (not `accountStorage`).
19. **Catalog intentional spellings** — `"Chenill"`, `"Champing"`, `"Fdy"`, `"Nsy"`, `"Hsy"` preserved in names & IDs.
20. **Offline doc mismatch** — `WINDOWS-OFFLINE.md` describes `1.0.0` as no-login offline, whereas `main.cjs` gates it behind online login.
21. **Legacy `/api/login` fallback** — `design-files-client.ts:130` still references `/api/login?returnTo=...` and `/api/auth/{user,logout}`.

---

## 3. Complete Environment Variable Reference

No `.env` files exist in the archive and no raw secrets appear in source code.

| Variable | Package | Required? | Purpose |
|---|---|---|---|
| `DATABASE_URL` | `lib/db`, `api-server` | **Yes** (throws at import) | PostgreSQL 16 connection string |
| `PORT` | `api-server`, `textile-paper`, `mockup-sandbox` | **Yes** (`23593` web, `8080` API, `8081` mockup) | Listen port |
| `NODE_ENV` | `api-server`, `vite.config.ts` | Optional | `"production"` disables `pino-pretty`, forces `Secure` cookies, enables `/api/__clerk` proxy |
| `LOG_LEVEL` | `api-server` | Optional (`"info"`) | Pino log level |
| `CLERK_PUBLISHABLE_KEY` | `api-server` | **Yes** (for Clerk admin auth) | Fallback Clerk publishable key |
| `CLERK_SECRET_KEY` | `api-server` | **Yes** (for Clerk API + prod proxy) | Clerk backend API + enables `/api/__clerk` |
| `SESSION_SECRET` | `api-server` | **Yes** (`>=16` chars, checked lazily!) | HMAC-SHA256 signing for desktop proof/session |
| `PRIVATE_OBJECT_DIR` | `api-server` | **Yes** (for sync snapshots & files) | Replit App Storage private path (`/<bucket>/<prefix>`) |
| `PUBLIC_OBJECT_SEARCH_PATHS` | `api-server` | Dead code | Unused template helper |
| `VITE_CLERK_PUBLISHABLE_KEY` | `textile-paper` (build time) | **Yes** (throws if missing) | Clerk frontend key *(test key baked into existing `dist/public`!)* |
| `VITE_CLERK_PROXY_URL` | `textile-paper` (build time) | Optional | Clerk Frontend API proxy URL (e.g. `/api/__clerk`) |
| `VITE_DESKTOP_MODE` | `textile-paper` (build time) | Optional (`"true"`) | Selects `DesktopWorkspace` vs `WebAccountApp` |
| `VITE_APP_BUILD_ID` | `textile-paper` (auto) | Auto ISO timestamp | Powers `AppUpdateNotice` toast |
| `BASE_PATH` | `textile-paper`, `mockup-sandbox` | **Yes** (defaults `/` in desktop mode) | Vite base URL |
| `DESKTOP_ACCOUNT_URL` | Desktop build scripts | **Yes** for installers | Permanent HTTPS origin (rejects `.replit.dev`) |
| `REPL_ID` | `vite.config.ts` | Optional (Replit only) | Enables dev-only Replit Vite plugins |
| `FILL_GUIDE_BASE_URL` | Playwright config | For E2E test only | Target web server URL |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` | Playwright config | Optional | Custom Chromium binary path |

---

## 4. Replit vs Hostinger Compatibility Matrix

| Component | Status on Hostinger | Action Needed |
|---|---|---|
| Core textile editor, formulas, exports, backups | ✅ Works | Rebuild with clean env |
| Staff login (`designer`, `yarn_manager`, `matching_manager`, `loom_manager`) | ✅ Works | Configure `trust proxy` + HTTPS cookies |
| PostgreSQL 16 + Drizzle schema (15 tables) | ⚠️ Needs setup | Provision PG 16, check SSL, run `drizzle-kit push`, avoid PgBouncer transaction mode (`LISTEN/NOTIFY`) |
| Real-time SSE (`/events`) | ⚠️ Proxy config needed | Disable Nginx/OpenLiteSpeed buffering (`proxy_buffering off`), long read timeouts |
| **Admin Login (Clerk + `/api/__clerk`)** | ❌ **Replit-coupled** | Create standalone Clerk app (`pk_live_...` + DNS CNAME) OR replace Clerk with self-hosted admin auth (email/password + bcrypt/scrypt) |
| **File & Snapshot Storage (`objectStorage.ts`)** | ❌ **Replit-only (`127.0.0.1:1106`)** | Replace sidecar with S3 / Cloudflare R2 / MinIO / GCS service account / local VPS disk |
| **Online Windows Installer (`1.1.2`)** | ❌ **Hardcodes `.replit.app`** | Rebuild with `DESKTOP_ACCOUNT_URL=https://<your-domain>` |
| **`prepare-installer-download.mjs`** | ❌ **Replit-only** | Host installers directly on Hostinger / CDN / R2 |
| **`api-server` prod bundle (`build.mjs`)** | ⚠️ Ship `node_modules` | `@google-cloud/storage` is externalized; ship `dist/` (incl. Pino workers) + prod `node_modules` |
| **Local Windows dev (`pnpm install` / `zip`)** | ⚠️ Blocked as-is | Remove Linux-only overrides in `pnpm-workspace.yaml`; replace `zip` call in `export-source.mjs` |

---

## 5. Step-by-Step Hostinger Migration Checklist

1. **Choose Hosting Tier:** Use a **Hostinger VPS (Ubuntu + Node.js 24 + PostgreSQL 16 + Nginx/Caddy)** — shared hosting will struggle with persistent `LISTEN/NOTIFY` SSE connections and custom Node processes.
2. **Replace Object Storage (`artifacts/api-server/src/lib/objectStorage.ts`):** Swap Replit sidecar `127.0.0.1:1106` for **S3 / Cloudflare R2 / Backblaze B2** (presigned PUT/GET URLs with size/type limits) or direct VPS disk streaming, keeping `/api/team/workspaces/main/assets*` contract intact. Update `team-cloud.ts` to clean up staging/deleted blobs.
3. **Migrate Admin Auth (Critical Decision):**
   - **Option A — Standalone Clerk:** Create your own Clerk production instance, configure custom domain/DNS, set `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`, rebuild frontend so the baked Replit `pk_test_` key is gone, and decide whether to keep `/api/__clerk` proxy. Existing Replit-managed `owner_id` values must be migrated/mapped if preserving old data.
   - **Option B — Self-Hosted Auth (Zero Vendor Lock-in):** Replace Clerk in `app.ts`, `routes/account.ts`, `team-auth.ts`, and `src/account/AccountRoot.tsx` with your own email/password + email-verification (SMTP) + session-cookie tables (matching the pattern already built for staff accounts!).
4. **Harden Express & Reverse Proxy:**
   - Add `app.set("trust proxy", 1)`.
   - Tighten `cors()` to an explicit allowlist of your production domain(s).
   - Add global JSON error handler, `SIGTERM`/`SIGINT` shutdown, boot-time `SESSION_SECRET` (`>=32` bytes) validation, and `nonce` single-use tracking on `/api/desktop/exchange`.
   - Fix `team-events.ts` pool client lifecycle, `yarn-managers.ts` `transportation` preservation, and `teamLoginLimits` cleanup cron/indexes.
   - In Nginx: overwrite `X-Forwarded-Host`, set `proxy_buffering off;`, `proxy_read_timeout 3600s;`, `client_max_body_size 160m;`, and serve HTTPS (required for Service Worker & `Secure` cookies).
5. **Database Setup:** Create PostgreSQL 16 DB, set `DATABASE_URL`, run `pnpm --filter @workspace/db run push` (consider generating versioned SQL migrations via `drizzle-kit generate`). Do **not** put `LISTEN/NOTIFY` behind PgBouncer transaction pooling.
6. **Build & Run:** Run `pnpm run build` with production `VITE_CLERK_PUBLISHABLE_KEY` / `BASE_PATH=/` / `PORT=23593` (serving `artifacts/textile-paper/dist/public` statically via Nginx) and run `node --enable-source-maps artifacts/api-server/dist/index.mjs` under PM2 or systemd with `dist/` + production `node_modules` installed.
7. **Rebuild Windows Online Installer:** Once `https://<your-domain>/api/healthz` returns `{"status":"ok"}` and `/sign-in` renders, run `DESKTOP_ACCOUNT_URL=https://<your-domain> pnpm --filter @workspace/textile-paper run desktop:online-installer` and test on physical Windows 10/11 PCs (ideally code-sign the EXE to avoid SmartScreen warnings).
8. **Optional Windows Dev Fixes:** Remove non-Linux `"-"` exclusions in `pnpm-workspace.yaml` (if developing on Windows), replace POSIX `zip` in `export-source.mjs` (or use `archiver`/`jszip`), and make `api-server`'s `dev` script cross-platform (`cross-env`).

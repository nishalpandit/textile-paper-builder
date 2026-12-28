# 03 — Database Schema, OpenAPI & API Reference

## 1. PostgreSQL Schema (`lib/db`)

- **Engine:** PostgreSQL 16 via `pg` `Pool` (`new Pool({ connectionString: process.env.DATABASE_URL })`, default pool size 10, no explicit SSL/timeouts) + `drizzle-orm` (`drizzle(pool, { schema })`).
- **Migrations:** **None.** Uses `drizzle-kit push` (`lib/db/drizzle.config.ts`).
- **Important Drizzle Note:** `text(..., { enum: [...] })` creates **TypeScript unions only** — no PostgreSQL `CHECK` constraints are generated for enum columns.
- **Unused Helpers:** `insertDesignerSchema`, `insertCompanyModuleSchema`, and `insertCompanyLoomShedSchema` (`drizzle-zod`) are exported but unused by `api-server`.

### Complete Table Catalog (15 Tables)

#### Core Team & Staff Tables (`lib/db/src/schema/team.ts`)

| Table | PK | Columns (Type / Constraints / Default) | Indexes & Checks |
|---|---|---|---|
| `textile_teams` | `owner_id` (`text`) | `owner_id` text NN (Clerk user ID); `yarn_names` `text[]` NN default `'{}'`; `created_at` timestamptz NN default `now()` | PK only |
| `textile_designers` | `id` (`text`, UUID) | `id` text NN; `owner_id` text NN FK→`textile_teams`; `designer_number` int NULL; `login_id` text NN; `name` text NN; `work_location` text NULL (`"office"\|"home"`); `password_hash` text NN (`""` if deleted); `disabled` bool NN default `false`; `lifecycle` text NN default `'in_use'` (`"unused"\|"in_use"\|"deleted"`); `created_at` timestamptz NN | UQ `textile_designer_login_unique(login_id)`; UQ `textile_designer_owner_number_unique(owner_id, designer_number)`; IDX `textile_designer_owner(owner_id)` |
| `textile_designer_sessions` | `token_hash` (`text`, SHA-256 hex) | `token_hash` text NN; `designer_id` text NN FK→`textile_designers`; `expires_at` timestamptz NN | IDX `textile_session_designer(designer_id)` *(no idx on `expires_at`)* |
| `textile_login_limits` | `key` (`text`, SHA-256 hex) | `key` text NN (hashed `ip:*`, `login:*`, `manager-ip:*`, `manager:*`, `upload:*`); `count` int NN; `expires_at` timestamptz NN | PK only *(no idx on `expires_at`)* |
| `textile_team_assets` | `id` (`text`, UUID) | `id` text NN; `owner_id` text NN FK→`textile_teams`; `workspace_id` text NN (always `"main"`); `kind` text NN (`"snapshot"\|"attachment"`); `paper_id` text NULL; `name` text NN; `content_type` text NN; `size` int NN; `object_path` text NN (`/objects/uploads/<uuid>` → `/objects/team-sealed/<uuid>`); `complete` bool NN default `false`; `deleted_at` timestamptz NULL; `created_at` timestamptz NN | IDX `textile_assets_workspace(owner_id, workspace_id)` |
| `textile_team_workspaces` | `key` (`"${ownerId}:${workspaceId}"`) | `key` text NN; `owner_id` text NN FK→`textile_teams`; `workspace_id` text NN; `revision` int NN default `0`; `asset_id` text NULL FK→`textile_team_assets`; `updated_at` timestamptz NN | UQ `textile_workspace_owner_unique(owner_id, workspace_id)` |
| `textile_paper_versions` | `key` (`"${ownerId}:${workspaceId}:${revision}"`) | `key` text NN; `owner_id` text NN FK→`textile_teams`; `workspace_id` text NN; `revision` int NN; `asset_id` text NN FK→`textile_team_assets`; `updated_at` timestamptz NN | Non-unique IDX `textile_versions_workspace(owner_id, workspace_id, revision)` |
| `textile_yarn_managers` | `id` (`text`, UUID) | `id` text NN; `owner_id` text NN FK→`textile_teams`; `role` text NN default `'yarn_manager'` (`"yarn_manager"\|"matching_manager"\|"loom_manager"`); `manager_number` int NN (shared across 3 roles); `name` text NN; `login_id` text NN; `password_hash` text NN (`""` if deleted); `work_location` text NN (`"office"\|"home"`); `disabled` bool NN default `false`; `used` bool NN default `false`; `deleted` bool NN default `false`; `created_at` timestamptz NN | UQ `textile_manager_login_unique(login_id)`; UQ `textile_manager_number_unique(owner_id, manager_number)` |
| `textile_yarn_manager_sessions` | `token_hash` (`text`, SHA-256 hex) | `token_hash` text NN; `manager_id` text NN FK→`textile_yarn_managers`; `expires_at` timestamptz NN | IDX `textile_manager_session_member(manager_id)` *(no idx on `expires_at`)* |
| `textile_yarn_catalogues` | `owner_id` (`text`) | `owner_id` text NN FK→`textile_teams`; `revision` int NN default `0`; `yarns` `jsonb` NN default `'[]'::jsonb` *(no timestamps!)* | PK only |
| `textile_yarn_purchases` | `id` (`text`, UUID) | `id` text NN; `owner_id` text NN FK→`textile_teams`; `yarn_id` text NN *(no FK)*; `request_id` text NN (UUID idempotency); `quantity_grams` bigint (`mode:"number"`) NN; `purchased_on` date NN (`YYYY-MM-DD`); `note` text NN default `''`; `actor_id` text NN; `recorded_by` text NN; `recorded_role` text NN (`"admin"\|"yarn_manager"`); `created_at` timestamptz NN | UQ `textile_yarn_purchase_request(owner_id, request_id)`; IDX `textile_yarn_purchase_history(owner_id, yarn_id, created_at, id)`; CHECK `quantity_grams > 0 AND quantity_grams <= 1000000000` |

#### Company Modules & Loom Shed (`lib/db/src/schema/company-modules.ts`, `loom-shed.ts`)

| Table | PK | Columns | Notes |
|---|---|---|---|
| `textile_company_modules` | `(owner_id, module_id)` | `owner_id` text NN; `module_id` text NN (`"matching"\|"costing"`); `revision` int NN default `0`; `content` text NULL (max 4 MB JSON `{version:1, values:Record<string,string>}`); `updated_at` timestamptz NN | **No FK** to `textile_teams` |
| `textile_company_module_versions` | `(owner_id, module_id, revision)` | `owner_id` text NN; `module_id` text NN (`"matching"\|"costing"\|"yarn-library"`); `revision` int NN; `content` text NN; `updated_at` timestamptz NN | **No FK**; reused by `yarn-library` storing raw JSON array instead of `{version:1,values}` |
| `textile_company_loom_sheds` | `owner_id` | `owner_id` text NN; `revision` int NN default `0`; `content` text NULL (max 4 MB JSON `{version:1, rows:Row[]}`); `updated_at` timestamptz NN | **No FK** to `textile_teams` |
| `textile_company_loom_versions` | `(owner_id, revision)` | `owner_id` text NN; `revision` int NN; `content` text NN; `updated_at` timestamptz NN | **No FK** to `textile_teams` |

**`textile_yarn_catalogues.yarns` JSONB item shape** (max 10,000 items):
```json
{
  "id": "string (1..100)",
  "name": "string (1..200)",
  "denier": "number | null (0.01..1e9, <=2 dp)",
  "filament": "string? (<=100)",
  "tpm": "string? (<=100)",
  "rate": "number | null (0..1e9, <=2 dp)",
  "gstPercent": "number | null (0..100, <=2 dp)",
  "transportation": "number | null (0..1e9, <=2 dp)",
  "color": "string? (<=100)",
  "shadeNo": "string? (<=100)",
  "lotNo": "string? (<=100)"
}
```

---

## 2. OpenAPI & Codegen (`lib/api-spec`, `lib/api-zod`, `lib/api-client-react`)

- **`lib/api-spec/openapi.yaml`:** OpenAPI 3.1.0, `server: /api`, 815 lines, 41 operations across 29 paths.
- **`lib/api-spec/orval.config.ts`:** Orval `^8.41.0` generates:
  - `lib/api-client-react/src/generated/`: 41 fetch functions, **18 React Query hooks**, **23 mutation hooks**, URL/QueryKey/MutationKey helpers. Uses `custom-fetch.ts` (Bearer token getter, BOM stripping, `ApiError`/`ResponseParseError`, auto JSON/text/blob parsing, no explicit `credentials: "include"` — relies on same-origin default).
  - `lib/api-zod/src/generated/`: **82 PascalCase Zod v3 schemas** (225 `export const` total) + **39 type/enum files**. Explicitly pins Zod `version: 3`; `purchasedOn` intentionally kept as `string` + regex to avoid `Date` coercion timezone bugs.
- **Generator gotcha (`.agents/memory/openapi-generation.md`):** Combining path + query parameters on one operation can collide generated `Params` type names and cause TS2308 in the Zod barrel.

---

## 3. Express Middleware Order (`artifacts/api-server/src/app.ts`)

1. `pinoHttp` (strips query strings from logged URL; redacts `authorization`, `cookie`, `set-cookie`).
2. `app.use("/api/__clerk", clerkProxyMiddleware())` *(BEFORE `express.json()`; prod + `CLERK_SECRET_KEY` only)*.
3. `cors({ credentials: true, origin: true })` *(⚠️ reflects any Origin!)*.
4. `express.json({ limit: "5mb" })` on `/api/{team,desktop}/loom-shed`, `/api/{team,desktop}/modules`, `/api/team/yarn-catalogue`.
5. `express.json()` (100 KB default) + `express.urlencoded({ extended: true })`.
6. **Pre-Clerk native desktop routes:** `/api/desktop/exchange`, `/api/desktop/session`, `/api/desktop/loom-shed`, `/api/desktop/modules/:moduleId`.
7. `clerkMiddleware` using `publishableKeyFromHost(getClerkProxyHost(req) ?? "", process.env.CLERK_PUBLISHABLE_KEY)`.
8. `/api` router: `healthRouter`, `accountRouter`, `teamRouter` (`yarnManagerRouter` → `stockRouter`, `cloudRouter`), `loomShedRouter`, `companyModuleRouter`, `teamEventsRouter`.

*(Missing: `app.set("trust proxy", ...)`, global error handler, graceful shutdown handler.)*

---

## 4. Complete API Endpoint Catalog (44 Endpoints)

`[HDR!]` = `X-Textile-Team: <ownerId>` **required** on request (on all other `requireTeam` routes, checked if supplied — mismatch returns `409`).

### 4.1 Proxy, Health & Account (`routes/health.ts`, `routes/account.ts`)

| Method & Path | Auth | Request / Key Rules | Response / Status Codes |
|---|---|---|---|
| `ALL /api/__clerk/*` | Public (proxy) | Prod + `CLERK_SECRET_KEY` only. Proxies to `https://frontend-api.clerk.dev`, adds `Clerk-Proxy-Url`, `Clerk-Secret-Key`, `X-Forwarded-For`, buffers chunked responses. | Upstream response / `502` *(undocumented in OpenAPI)* |
| `GET /api/healthz` | Public | None (no DB query) | `200 { status: "ok" }` |
| `GET /api/account/me` | Clerk | Calls Clerk API (`sessions.getSession` + `users.getUser`) every request; requires verified primary email & active/unlocked/unbanned user | `200 { id, name, email }`, `401`, `503` |
| `POST /api/desktop/authorize` | Clerk + `assertTeamOrigin` | `{ challenge (43 b64url), port (1024..65535), state (43 b64url) }` | `200 { redirectUrl: "http://127.0.0.1:<port>/callback?state=...&code=..." }` (90s HMAC grant), `400/401/403/503` |
| `POST /api/desktop/exchange` | Public + PKCE + HMAC grant (pre-Clerk) | `{ code (1..4096), verifier (43 b64url) }`. Verifies SHA-256 + live Clerk session. **Nonce not tracked!** | `200 { user, token (30d), expiresAt, offlineUntil (+7d) }`, `400/401/503` |
| `GET /api/desktop/session` | `Bearer <desktop-session>` (pre-Clerk) | Re-checks live Clerk session | `200 { user, token, expiresAt, offlineUntil }`, `401/503` |

### 4.2 Team Auth, Designers & Yarn Names (`routes/team.ts`)
*(All set `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, run `assertTeamOrigin` when `Origin` present or non-GET/HEAD/OPTIONS, and have JSON `503` error handler.)*

| Method & Path | Auth | Request / Key Rules | Response / Side Effects / DB |
|---|---|---|---|
| `POST /api/team/designer-login` | Public (`409` if Clerk signed in) | `{ loginId (3..64), password (1..128) }`. Rate limit `100/15m IP`, `10/15m loginId` (`Retry-After: 900`). | Flips `unused→in_use`, creates 1y `textile_designer_session` cookie, clears login limit & purges expired rows. `200 TeamIdentity`, `400/401/409/429` |
| `POST /api/team/designer-logout` | Public (origin check) | Cookie | Deletes session token hash from both staff session tables, clears cookie. `204` |
| `GET /api/team/identity` | Any team role | Auto-creates `textile_teams` for admin; sliding renewal if staff `<30d` left | `200 TeamIdentity`, `401/409` |
| `GET /api/team/designers` | Admin | Filters out `lifecycle === 'deleted'`; resolves legacy null numbers & computes `canDelete` | `200 { designers, nextDesignerNumber }` |
| `POST /api/team/designers` | Admin | `{ name (2..80), password (8..128, letter+digit), workLocation: "office"\|"home" }`. Header `X-Textile-Designer-Lifecycle: 1` → `lifecycle:"unused"` | Locks `teams`, assigns next `designer_number`, tries 8 `pc<N><slug>[-<8hex>]` IDs. `201 TeamDesigner`, `400/401/403/409/503` |
| `PATCH /api/team/designers/:designerId` | Admin | `{ name?, password?, disabled? }` (non-empty) | Deletes all `designerSessions` on password change or disable. `200 TeamDesigner`, `400/404/409` |
| `POST /api/team/designers/:designerId/open-workspace` | Admin | Path `designerId` | Transitions `unused→in_use`. `204`, `404` |
| `DELETE /api/team/designers/:designerId` | Admin | Path `designerId` | Soft-deletes ONLY if `unused` & zero assets/workspaces/versions/sessions. Retains `designerNumber` & `loginId`. `204`, `404/409` |
| `GET /api/team/yarn-names` | Any team role | Returns unique names from `teamYarnCatalogues` if `revision >= 1`, else `teams.yarnNames` | `200 string[]` |
| `PUT /api/team/yarn-names` | Admin | `{ names (<=10,000, each 1..200) }` | Updates `teams.yarnNames` *(silent no-op for GET once catalogue exists!)*. `200 string[]` |

### 4.3 Staff Managers, Yarn Catalogue & Stock (`routes/yarn-managers.ts`, `routes/yarn-stock.ts`)

| Method & Path | Auth | Request / Key Rules | Response / Side Effects / SSE |
|---|---|---|---|
| `GET /api/team/yarn-managers` | Admin | Query `?role=yarn_manager\|matching_manager\|loom_manager` (default `yarn_manager`) | `200 { managers, nextManagerNumber }` (global max across all 3 roles + 1) |
| `POST /api/team/yarn-managers` | Admin | `{ name, password, workLocation, role? }`. Prefixes: `ym`/`mc`/`lm` | Locks `teams`, assigns next `managerNumber`, 8 collision retries. `201 YarnManager` |
| `PATCH /api/team/yarn-managers/:managerId` | Admin | `{ name?, password?, disabled? }` | Deletes `yarnManagerSessions` on password/disable. `200 YarnManager`, `404` |
| `DELETE /api/team/yarn-managers/:managerId` | Admin | Path `managerId` | Soft-deletes ONLY if `!deleted && !used`. Returns `409` for BOTH used & nonexistent IDs! `204/409` |
| `POST /api/team/yarn-manager-login` | Public (`409` if Clerk signed in) | `{ loginId, password, role? }`. Rate limit `100/15m IP`, `10/15m loginId` *(no Retry-After, no cleanup!)* | Flips `used:true`, checks exact `role`, creates 1y cookie session. `200 TeamIdentity` |
| `GET /api/team/yarn-catalogue` | **Any team role** *(incl. designer/matching/loom!)* | None | `200 { revision, yarns }` (full prices, GST, transport, shade, lot!) |
| `PUT /api/team/yarn-catalogue` | Admin or `yarn_manager` `[HDR!]` | `{ expectedRevision, yarns (<=10,000) }`, 5 MB limit, unique `id` & `(lower(name), denier)` | Blocks removing purchased yarns (`409`); preserves omitted attrs except `transportation`; writes snapshot to `companyModuleVersions("yarn-library")`; syncs `teams.yarnNames`; **SSE:** `yarn-library`. `200/409` |
| `GET /api/team/yarn-stock` | Admin or `yarn_manager` | None | `200 { items: [{ yarnId, purchasedKg, usedKg: 0, availableKg, entryCount }] }` |
| `GET /api/team/yarns/:stockYarnId/purchases/history/:historyPage` | Admin or `yarn_manager` | `historyPage` int `1..1e6`; 50 rows/page DESC | `200 { entries, hasMore, page, stock }`, `404` if yarn missing |
| `POST /api/team/yarns/:stockYarnId/purchases` | Admin or `yarn_manager` `[HDR!]` | `{ quantityKg (0.001..1e6, <=3dp), purchasedOn (YYYY-MM-DD), note? (<=300), requestId (UUID) }` | Locks catalogue `FOR UPDATE`; idempotent on `(ownerId, requestId)` (`409` if payload differs); max `1e12` g cumulative; **no SSE emitted**. `201 { entry, stock }` |

### 4.4 Shared Designer Papers & Attachments (`routes/team-cloud.ts`)
*(Auth: `admin` or `designer` only; `workspaceId` MUST be literal `"main"` else `404`; non-GET requires `[HDR!]`.)*

| Method & Path | Req / Key Rules | Response / Side Effects / SSE |
|---|---|---|
| `GET /api/team/workspaces/:workspaceId` | None | `200 { revision, assetId, updatedAt }` |
| `PUT /api/team/workspaces/:workspaceId` `[HDR!]` | `{ expectedRevision, assetId }` (must be completed `snapshot`) | Idempotent if same `assetId` (checked *before* `expectedRevision`!); appends `teamVersions`; **SSE:** `papers`. `200/409` |
| `GET /api/team/workspaces/:workspaceId/versions` | None | Latest **50** revisions DESC (`CloudWorkspace[]`) |
| `GET /api/team/workspaces/:workspaceId/assets` | None | Completed, non-deleted `attachment` rows DESC (`TeamFile[]`) |
| `POST /api/team/workspaces/:workspaceId/assets` `[HDR!]` | `{ kind, paperId?, name, size (<=150 MiB; snapshot <=64 MiB), contentType }`. Limit `300/15m` | Calls Replit sidecar for 900s signed PUT URL, inserts incomplete row. `201 { id, uploadUrl }` |
| `POST /api/team/workspaces/:workspaceId/assets/:assetId/complete` `[HDR!]` | None | Verifies GCS size & pins generation; validates snapshot JSON keys/version; copies to `/objects/team-sealed/<uuid>` (`ifGenerationMatch:0`); marks `complete=true`; deletes staging best-effort. `200 TeamFile` |
| `GET /api/team/workspaces/:workspaceId/assets/:assetId` | None | Streams blob from GCS with `nosniff`, `CSP: default-src 'none'; sandbox`, `private, no-store`. `200/404/503` |
| `DELETE /api/team/workspaces/:workspaceId/assets/:assetId` `[HDR!]` | None | Soft-deletes `attachment` only (`deletedAt=now()`; **GCS blob never deleted!**). `204/404` |

### 4.5 Loom Shed, Company Modules & SSE (`routes/loom-shed.ts`, `routes/company-modules.ts`, `routes/team-events.ts`)
*(Mounted directly on `router`, NOT under `teamRouter` — no `Referrer-Policy`, no `teamRouter` 503 handler.)*

| Method & Path | Auth | Key Rules / SSE |
|---|---|---|
| `GET /api/team/loom-shed` | `admin`, `loom_manager` *(no origin check)* | `200 LoomShedCloudCopy` |
| `PUT /api/team/loom-shed` `[HDR!]` | `admin`, `loom_manager` + `assertTeamOrigin` | 5 MB limit; `validateLoomContent` (<=100 rows, <=100 lines/row, <=2000 machines, unique global IDs); identical content returns `200` even if stale; mismatch `409 code:"LOOM_REVISION_CONFLICT"`; **SSE:** `loom-shed` |
| `GET/PUT /api/desktop/loom-shed` | `Bearer <desktop-session>` (pre-Clerk) | Same logic, no origin/`X-Textile-Team`. *(Uncaught `SESSION_SECRET` throw → 500 HTML!)* |
| `GET /api/team/modules/:moduleId` | `admin` (`matching`,`costing`), `matching_manager` (`matching`) | Invalid ID → `403` (non-admin) or `404` (admin). No origin check |
| `PUT /api/team/modules/:moduleId` `[HDR!]` | Same + `assertTeamOrigin` `[HDR!]` | 5 MB limit; `validateCompanyModule` (<=4 MB, rejects `data:` media URLs, <=4000 keys, key regex whitelist); **SSE:** `matching` / `costing` |
| `GET/PUT /api/desktop/modules/:moduleId` | `Bearer <desktop-session>` (pre-Clerk) | Admin only; same logic & uncaught `SESSION_SECRET` bug |
| `GET /api/team/workspaces/:workspaceId/events` | `admin`, `designer` (`"main"`) | SSE stream for `papers` *(undocumented in OpenAPI)* |
| `GET /api/team/updates/:resource/events` | `requireTeam`; `yarn-library` allows **all roles**, others checked by `canOpenCompanyModule` | SSE stream: `retry: 3000`, `: keepalive` every 20s, `data: {"resource":"...","revision":N}`. Does **not** disconnect on session revocation |

---

## 5. Server Business Rules (`artifacts/api-server/src/lib/`)

- **Designer Numbering (`designer-numbering.ts`):** Never alters existing numbers; legacy `null` rows fill lowest unused integers starting at `1`; `next = max + 1`.
- **Designer Lifecycle (`designer-lifecycle.ts`):** `hasNoDesignerWork` requires 0 rows across `teamAssets` (incl. soft-deleted/incomplete), `teamWorkspaces`, `teamVersions`, and `designerSessions`. `deleteUnusedDesigner` locks `FOR UPDATE` and soft-deletes.
- **Login ID Generation (`designer-login-id.ts`):** NFKD-normalized lowercase ASCII alphanumeric slug (fallback `"designer"`), stem `pc<N><slug>`, 8 retries appending `-<8hex>`, capped at 64 chars (`ON CONFLICT DO NOTHING`).
- **Yarn Stock (`yarn-stock.ts`):** Exact integer grams (`Math.round(kg*1000)`), entry `0.001..1,000,000 kg` (max 3 dp), cumulative max `1e12 g`, strict UTC round-trip date `1900-01-01..9999-12-31`, `usedKg` hardcoded `0`.
- **Module Validation (`company-module-content.ts`):** Max 4,000,000 chars, rejects `data:(image|application|video|audio)/`, `{ version: 1, values }` (<=4000 JSON-string entries). Allowlist:
  - `matching`: `loom-matching-workspace-beams-v1`, `loom-matching-center-v1`, `^loom-matching:loom-(?:paper-designs|sheet|paper-quality-names|paper-choices|sales-pick-charges|sales-fabric-pricing)-v[12]:matching-[a-zA-Z0-9_-]+$`.
  - `costing`: `^loom-sales-(?:metres|global-pick-default|global-gst-default)-v1$`.
- **Loom Validation (`loom-shed-content.ts`):** `{ version: 1, rows }`, <=100 rows, <=100 lines/row (`lines[0]` matches row `id`/`orientation`), <=2000 machines, unique global IDs (<=200 chars). *Does not validate `stops` item schema or `data:` URLs.*
- **SSE Pub/Sub (`team-events.ts`):** Single Postgres `LISTEN textile_team_changes` client per Node process; `pg_notify` carries only `{ ownerId, workspaceId, resource, revision }`. Reconnects every 2s on error.

---

## 6. OpenAPI (`openapi.yaml`) vs Express Discrepancies

1. **Missing routes:** `GET /team/workspaces/:id/events`, `GET /team/updates/:resource/events`, `ALL /api/__clerk/*`.
2. **Wrong role docs:** `GET /team/yarn-catalogue` (says admin/yarn_manager, actually **all** roles), `/team/modules/*` (says admin-only, actually allows `matching_manager`), `/team/loom-shed` (says admin-only, actually allows `loom_manager`), `/team/yarn-managers*` (actually all 3 staff roles), `/team/yarn-names` says "never prices" while same roles can read prices via `/yarn-catalogue`.
3. **Missing headers/codes:** `X-Textile-Team`, `X-Textile-Designer-Lifecycle: 1`, `LOOM_REVISION_CONFLICT`, `400/401/403/404/409/413/429/503` on multiple endpoints.
4. **Constraint mismatches:** `workspaceId` allows `1..100` in spec (only `"main"` in code); `TeamUploadInput.size` says 150 MiB (snapshots capped at 64 MiB); `paperId` optional in spec (required for attachments); 50-row cap on `/versions` undocumented; `YarnManager.role` missing from `required`.

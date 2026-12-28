# Textile Paper Builder — Complete Documentation

> **Product / Studio:** Textile Paper Builder by **KING DESIGN STUDIO**  
> **Repository state audited:** Git commit `ecff5f6` (124 commits, `2026-11-11` → `2026-12-22`; plus `textile-paper-source.zip` regenerated `2026-12-24`)  
> **Archive origin:** `Textile-Paper-Builder-Hostinger-Migration-IS-WORK-online but login setup replit ka.zip`  
> **Tech stack:** pnpm workspaces · Node.js 24 · TypeScript 5.9 · React 19 · Vite 7 · Tailwind CSS v4 · Express 5 · PostgreSQL 16 + Drizzle ORM · OpenAPI 3.1 + Orval · Electron 45.3.2 + NSIS · Clerk Auth · Replit Object Storage (GCS sidecar)

---

## What This Project Is

**Textile Paper Builder** is a full-stack web and Windows 10/11 desktop studio suite for textile / Jacquard fabric manufacturing businesses. It digitizes fabric specification sheets ("Textile Papers"), calculates warp/weft/W.P/M/fabric weight/costing in real time, manages company yarn libraries & kilogram purchase ledgers, tracks loom-shed factory layouts and machine beams, supports numbered Matching Center job cards, and syncs authorized modules across multiple PCs with offline-first queuing and 3-way conflict merging.

### Why the Archive Has That Name

*"Hostinger-Migration-IS-WORK-online but login setup replit ka"* accurately describes the exact state of this codebase:

- **What already works independently / online:** The React frontend editor, all textile calculation engines, Express 5 API routes, PostgreSQL + Drizzle schema, staff subaccount login (`designer`, `yarn_manager`, `matching_manager`, `loom_manager` using `scrypt` + HTTP-only cookies), real-time SSE + 3-way merge sync engines, and Electron shells (accepting any permanent HTTPS `DESKTOP_ACCOUNT_URL`).
- **What is still coupled to Replit (and blocks a pure Hostinger deployment today):**
  1. **Admin Login (`Clerk`):** Main admin auth, registration, email verification, profile metadata, and `/desktop-connect` depend on Replit-managed Clerk (`@clerk/react`, `@clerk/express`, `/api/__clerk` proxy). The prebuilt `dist/public` bundle even bakes a **Clerk test key** (`pk_test_[REDACTED]`).
  2. **File & Snapshot Storage:** `artifacts/api-server/src/lib/objectStorage.ts` is hardcoded to the **Replit Object Storage sidecar** (`http://127.0.0.1:1106`) + GCS generation pinning — without replacing it, Designer paper sync and file attachments fail completely outside Replit.
  3. **Online Desktop Installers:** Generated Windows Online installers (`1.1.0`–`1.1.2`) hardcode `https://textile-paper-builder-hostinger-migration-is-work.replit.app`.
  4. **Windows / Hostinger Build & Ops Details:** `pnpm-workspace.yaml` excludes non-`linux-x64` native binaries; `export-source.mjs` invokes POSIX `zip`; reverse-proxy `trust proxy`, `X-Forwarded-Host`, CORS, and SSE buffering must be configured.

See [07-BUGS-SECURITY-AND-HOSTINGER-MIGRATION.md](docs/07-BUGS-SECURITY-AND-HOSTINGER-MIGRATION.md) for the full blocker list and step-by-step migration plan.

---

## Documentation Index

| Document | Contents |
|---|---|
| [01-OVERVIEW-AND-PRODUCT-RULES.md](docs/01-OVERVIEW-AND-PRODUCT-RULES.md) | Product identity, 5 work areas & roles, all business rules from `.agents/memory/`, deferred features, welcome page & 12 Jacquard samples, git timeline, disk usage, and asset inventory. |
| [02-ARCHITECTURE-AND-REPO-MAP.md](docs/02-ARCHITECTURE-AND-REPO-MAP.md) | Complete monorepo layout, root configs, package dependencies, `pnpm-workspace.yaml` Linux-only overrides, `mockup-sandbox`, PWA service worker, and snapshot comparisons (`textile-paper-complete-source` & `textile-paper-source`). |
| [03-DATABASE-AND-API.md](docs/03-DATABASE-AND-API.md) | All 15 PostgreSQL tables (columns, types, PK/FK, indexes, checks, JSONB shapes), OpenAPI 3.1 + Orval codegen (`lib/api-spec`, `lib/api-zod`, `lib/api-client-react`), all 44 endpoints, server business rules, and OpenAPI-vs-Express discrepancies. |
| [04-AUTH-ACCOUNTS-AND-SYNC.md](docs/04-AUTH-ACCOUNTS-AND-SYNC.md) | Admin (Clerk), staff (scrypt + persistent cookie), desktop PKCE+HMAC protocol, online Electron shell, sequence diagrams, Designer `TeamSync`, `OfflineDocumentSyncEngine` (Loom Shed, Matching, Costing, Yarn Library), 3-way merge, draft protection, and account storage isolation. |
| [05-FRONTEND-AND-FORMULAS.md](docs/05-FRONTEND-AND-FORMULAS.md) | Frontend module map, **every mathematical formula verbatim**, TypeScript data structures, complete `localStorage` & `IndexedDB` key inventory, migrations, shortcuts, Damerau-Levenshtein yarn search, exports (Print/PDF/JPG/ZIP), Daily Backup, all 91 default yarns, Fill Guide, and How To Use. |
| [06-ELECTRON-PACKAGING-AND-TESTING.md](docs/06-ELECTRON-PACKAGING-AND-TESTING.md) | Offline/hybrid `1.0.0` vs Online `1.1.0`–`1.1.2` installers, Wine-free NSIS builds, build scripts, SHA-256 checksums, `public/downloads/` vs `dist/public/downloads/` drift, all 48 frontend check scripts, 3 API check scripts, and Playwright E2E tests. |
| [07-BUGS-SECURITY-AND-HOSTINGER-MIGRATION.md](docs/07-BUGS-SECURITY-AND-HOSTINGER-MIGRATION.md) | Prioritized security findings, backend & frontend bugs, dead code, placeholder UI, complete env var reference, Replit-vs-Hostinger matrix, and concrete Hostinger migration checklist. |

---

## High-Level Architecture

```mermaid
flowchart LR
    subgraph Clients["Clients"]
        Web["Web Browser (React 19 + Vite 7)"]
        WinOnline["Windows Online App (online-main.cjs)"]
        WinHybrid["Windows Hybrid/Offline App (main.cjs)"]
    end

    subgraph API["Express 5 API Server (artifacts/api-server)"]
        ClerkProxy["/api/__clerk/* Proxy (prod only)"]
        Auth["Clerk Admin Auth + Staff scrypt Cookies + Desktop PKCE/HMAC"]
        Routes["REST API (/api/*) + SSE (/events)"]
    end

    subgraph Data["Data & External Services"]
        PG["PostgreSQL 16 (15 tables + LISTEN/NOTIFY)"]
        Clerk["Clerk Identity Service"]
        ObjStore["Replit Object Storage Sidecar (127.0.0.1:1106) -> GCS"]
    end

    Web --> Routes
    Web --> ClerkProxy
    WinOnline -- "Loads remote /sign-in" --> Web
    WinHybrid -- "IPC -> Bearer token" --> Routes
    ClerkProxy --> Clerk
    Auth --> Clerk
    Auth --> PG
    Routes --> PG
    Routes --> ObjStore
```

---

## Workspace Size Breakdown

Total extracted size (excluding `node_modules`, not present in archive): **~1.93 GB** (1,458 files, 203 directories).

| Folder | Size (MB) | Notes |
|---|---:|---|
| `generated-artifacts/` | 1,460.56 | Unpacked Electron builds (758 MB), installers (`.exe`/`.7z`), source snapshots, artwork |
| `artifacts/` | 478.24 | Live `api-server`, `textile-paper` (incl. 459 MB of EXEs in `dist/public/downloads/`), `mockup-sandbox` |
| `.git/` | 24.81 | 124 commits (`main`, `replit-agent`, remote `gitsafe-backup`) |
| `attached_assets/` | 10.17 | 39 reference screenshots/images (untracked) |
| `lib/` | 0.74 | `db`, `api-spec`, `api-zod`, `api-client-react` |
| `.agents/` | 0.04 | 13 product-decision memory docs + asset metadata |
| `scripts/` | 0.04 | Root `post-merge.sh` and `hello.ts` |

---

## Key Commands (Reference Only — See Windows Caveats Below)

```bash
# Typecheck all packages
pnpm run typecheck

# Full build (libs + api-server + textile-paper + mockup-sandbox)
pnpm run build

# Regenerate Zod schemas & React Query hooks from lib/api-spec/openapi.yaml
pnpm --filter @workspace/api-spec run codegen

# Push Drizzle schema to PostgreSQL (dev only; no migrations/ dir exists)
pnpm --filter @workspace/db run push

# Run API server (default port via PORT env var)
pnpm --filter @workspace/api-server run dev

# Run a single verification script (no DB required)
node artifacts/textile-paper/scripts/check-paper-workspace.mjs
node artifacts/api-server/scripts/check-yarn-stock.mjs

# Run Fill Guide Playwright E2E test (requires running web server)
FILL_GUIDE_BASE_URL=http://localhost:23593 pnpm --filter @workspace/textile-paper run test:fill-guide

# Build Windows installers (requires DESKTOP_ACCOUNT_URL + makensis)
DESKTOP_ACCOUNT_URL=https://your-domain.example pnpm --filter @workspace/textile-paper run desktop:installer
DESKTOP_ACCOUNT_URL=https://your-domain.example pnpm --filter @workspace/textile-paper run desktop:online-installer
```

> **Windows Setup Warnings:**
> 1. `pnpm-workspace.yaml` excludes all non-`linux-x64` optional native binaries (`esbuild`, `lightningcss`, `@tailwindcss/oxide`, `rollup`, `@expo/ngrok-bin`). Running `pnpm install` directly on Windows will break until those overrides are removed/adjusted.
> 2. `artifacts/textile-paper/package.json` runs `node scripts/export-source.mjs` on `predev` and `prebuild`, which shells out to POSIX `zip` (fails on Windows without `zip` on `PATH`).
> 3. `artifacts/api-server/package.json`'s `dev` script uses POSIX `export NODE_ENV=development && ...`.
> 4. Existing `.env` files are **not** included in this archive.

---

## Important Note on Repository Cleanliness

- `git status` shows 1 modified tracked file (`artifacts/textile-paper/public/downloads/textile-paper-source.zip`, identical 106,891 B size, regenerated `2026-12-24`) and 3 untracked directories (`.config/`, `.vscode/`, `attached_assets/`).
- No live API keys or database credentials are stored in source code. A **Clerk public test publishable key** (`pk_test_...`) is baked into the prebuilt bundle `artifacts/textile-paper/dist/public/assets/WebAccountApp-BL036Jqp.js`, and a signed GCS URL in `generated-artifacts/windows-online/download-verified.html` expired on **`2026-12-04T14:43:16Z`**.

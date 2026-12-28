# 02 — Architecture & Repository Map

## 1. Monorepo Layout

```text
Textile-Paper-Builder/
├── .agents/                         # 13 product-decision memory docs + agent_assets_metadata.toml
├── .config/electron-builder.json    # Local update-check timestamp JSON (untracked)
├── .conversation/                   # Empty dir
├── .git/                            # 124 commits (24.81 MB)
├── .vscode/settings.json            # Purple theme customization (preserved from workspace, untracked)
├── .gitignore                       # Ignores dist, generated-artifacts/, online-config.json, *Setup*.exe, node_modules
├── .npmrc                           # auto-install-peers=false, strict-peer-dependencies=false
├── .replit                          # Replit runtime (nodejs-24, python-base-3.13, postgresql-16, wine, nsis)
├── .replitignore                    # Deployment exclusions (.local, generated-artifacts, *Setup*.exe)
├── package.json                     # Workspace root (@replit/connectors-sdk, prettier, typescript ~5.9.3)
├── pnpm-lock.yaml                   # Lockfile (282 KB)
├── pnpm-workspace.yaml              # Workspace globs, catalog versions, security age gate, Linux-only overrides
├── replit.md                        # Unfilled Replit template boilerplate
├── tsconfig.base.json               # Strict TS 2022, bundler resolution, customConditions: ["workspace"]
├── tsconfig.json                    # Project references: lib/db, lib/api-client-react, lib/api-zod
├── artifacts/
│   ├── api-server/                  # Express 5 API + SSE + Clerk proxy + GCS/sidecar storage (port 8080)
│   ├── mockup-sandbox/              # Isolated Replit Canvas preview server (/__mockup, port 8081)
│   └── textile-paper/               # Main React 19 + Vite 7 + Tailwind v4 app + Electron + NSIS (port 23593)
├── attached_assets/                 # 39 user-supplied screenshots/reference images (untracked)
├── generated-artifacts/             # 1.46 GB: EXEs, win-unpacked/, source snapshots, download HTMLs, JPGs
├── lib/
│   ├── api-spec/                    # OpenAPI 3.1.0 spec (openapi.yaml) + Orval 8.41 config
│   ├── api-zod/                     # Generated Zod v3 schemas (82 schemas) + 39 TS type/enum files
│   ├── api-client-react/            # Generated React Query v5 hooks (18 queries, 23 mutations) + custom-fetch
│   └── db/                          # Drizzle ORM + pg Pool + 15 PostgreSQL table definitions
└── scripts/                         # @workspace/scripts (post-merge.sh, hello.ts)
```

---

## 2. Root Configs & Critical Gotchas

- **`package.json`:** Enforces `pnpm` via `preinstall` (deletes `package-lock.json`/`yarn.lock` and exits 1 if not invoked via `pnpm`). Root scripts: `build` (`typecheck` then `-r build`), `typecheck:libs` (`tsc --build`), `typecheck`.
- **`pnpm-workspace.yaml`:**
  - `minimumReleaseAge: 1440` (24-hour supply-chain defense; excludes `@replit/*` and `stripe-replit-sync`).
  - `packages`: `artifacts/*`, `lib/*`, `lib/integrations/*`, `scripts`.
  - Shared `catalog:` pins `react: 19.1.4`, `react-dom: 19.1.4`, `vite: ^7.3.2`, `tailwindcss: ^4.1.14`, `drizzle-orm: ^0.45.2`, `zod: ^3.25.76`, `wouter: ^3.3.5`, `@tanstack/react-query: ^5.90.21`, `lucide-react: ^0.545.0`, `framer-motion: ^12.23.24`, `tsx: ^4.21.0`, `typescript` (`~5.9.3` in root).
  - Security overrides: `proxy-addr`, `source-map-js`, `fast-uri`, `brace-expansion`, `esbuild: 0.28.2`, `js-yaml: 4.3.2`, `@esbuild-kit/esm-loader: npm:tsx@^4.21.0`.
  - **Windows / macOS blocker:** Lines 77–160 exclude (`"-"`) **all non-`linux-x64` optional native binaries** for `esbuild`, `lightningcss`, `@tailwindcss/oxide`, `rollup`, and `@expo/ngrok-bin` (even `win32-x64` and `darwin-arm64` are disabled!).
  - `onlyBuiltDependencies`: `@swc/core`, `esbuild`, `msw`, `unrs-resolver`.
- **`.replit`:**
  - Modules: `nodejs-24`, `python-base-3.13`, `postgresql-16`.
  - Nix (`stable-25_05`): `wineWowPackages.stable`, `nsis`.
  - Shared env: `GOOGLE_CLOUD_PROJECT = "replit-object-storage"`, `DESKTOP_ACCOUNT_URL = "https://textile-paper-builder-hostinger-migration-is-work.replit.app"`.
  - Default object storage bucket: `replit-objstore-b7c23f5f-cff0-414b-bf38-d57fa5b1618b`.
  - Deployment target: `autoscale`, `postBuild: pnpm store prune`.
- **`tsconfig.base.json`:** `target: es2022`, `module: esnext`, `moduleResolution: bundler`, `strictNullChecks: true`, `noImplicitAny: true`, `noImplicitReturns: true`, `isolatedModules: true`, `incremental: true`, `types: []`, `customConditions: ["workspace"]`.
- **Root `scripts/`:**
  - `scripts/package.json` (`@workspace/scripts`), `src/hello.ts` (stub log), `tsconfig.json`.
  - `scripts/post-merge.sh`: `pnpm install --frozen-lockfile && pnpm --filter db push` (note: package name is `@workspace/db`, though pnpm filter may need checking).

---

## 3. Workspace Packages Summary

| Package | Location | Key Deps | Purpose |
|---|---|---|---|
| `@workspace/db` | `lib/db` | `drizzle-orm`, `drizzle-zod`, `pg`, `zod` | PostgreSQL pool + 15-table Drizzle schema |
| `@workspace/api-spec` | `lib/api-spec` | `orval ^8.41.0` | OpenAPI 3.1.0 contract + codegen config |
| `@workspace/api-zod` | `lib/api-zod` | `zod` | Auto-generated Zod v3 schemas & TS types |
| `@workspace/api-client-react` | `lib/api-client-react` | `@tanstack/react-query` | Auto-generated React Query v5 hooks + `customFetch` |
| `@workspace/api-server` | `artifacts/api-server` | `express ^5.3`, `@clerk/express`, `@google-cloud/storage`, `http-proxy-middleware`, `cors`, `pino`, `drizzle-orm` | REST API, SSE events, Clerk proxy, desktop auth, object storage |
| `@workspace/textile-paper` | `artifacts/textile-paper` | `react 19.1.4`, `vite 7.3`, `@clerk/react ^6.19`, `@clerk/themes`, `html-to-image`, `jspdf`, `jszip`, `electron 45.3.2`, `electron-builder 26.18.0`, `@playwright/test` | Web app + Electron desktop shells + NSIS builders |
| `@workspace/mockup-sandbox` | `artifacts/mockup-sandbox` | React, Vite, Tailwind, 55 shadcn/ui primitives, `chokidar`, `fast-glob` | Replit Canvas UI prototype previewer |
| `@workspace/scripts` | `scripts` | `tsx`, `@types/node` | Workspace helper scripts |

---

## 4. `artifacts/mockup-sandbox/`

Isolated Replit Canvas UI prototyping server (`localPort = 8081`, `BASE_PATH = "/__mockup"`).

- **`vite.config.ts`:** Requires `PORT` and `BASE_PATH` env vars; loads `mockupPreviewPlugin()`, `react()`, `tailwindcss()`, `runtimeErrorOverlay()`, and dev-only Replit `cartographer`.
- **`mockupPreviewPlugin.ts`:** Custom `enforce: "pre"` Vite plugin that scans `src/components/mockups/**/*.tsx` (ignoring `_*` files/dirs), auto-generates `src/.generated/mockup-components.ts`, watches via `chokidar`, and intercepts 404s to rescan.
- **`src/App.tsx`:** Resolves `/preview/<ComponentName>` dynamically.
- **3 Active Previews:**
  1. `account-entry/Current.tsx` — Pre-redesign Hindi account entry baseline (inert links; references local-only storage).
  2. `registration-style/Current.tsx` — Legal Terms & Conditions card preview.
  3. `registration-style/UpdatedForm.tsx` — Stateful 2-step Registration form (`Details` + `Verify` 6-digit email code) with `#clerk-captcha`, matching live model (`LEGAL_VERSION = '2026-11-23'`). Note: still uses Hinglish placeholders (`Other (manual type karein)`).
- Contains its own full copy of **55 shadcn/ui primitives** under `src/components/ui/`.

---

## 5. PWA & Service Worker (`artifacts/textile-paper/public/sw.js`)

- Registered in `src/main.tsx` **only** when `window.location.protocol === 'https:'` (never HTTP or `file://`).
- Cache name: `textile-paper-static-v1`. Pre-caches `SHELL_PATH = "/sign-in"`.
- **Navigation requests** (same-origin, non-`/api/`): Network-first; caches OK `basic` response under `/sign-in`; falls back to cached match → `/sign-in` → `503` offline message.
- **Static assets** (GET only): Cache-first for `/assets/*.(js|css|svg|woff2?|ttf|png|webp|ico)`, `/account-logo.svg`, `/favicon.svg`, and `/api/__clerk/npm/*.js`. Skips responses with `set-cookie`. Never caches other `/api/*` endpoints.
- **Caveat:** Root-relative paths ignore non-root `BASE_PATH`.

---

## 6. Source Snapshots Inside `generated-artifacts/`

| Snapshot | Files | Relationship to Live Workspace |
|---|---:|---|
| `generated-artifacts/textile-paper-complete-source/` | 415 | **414/415 SHA-256 identical** to live workspace (`artifacts/api-server`, `artifacts/textile-paper`, `lib`, `scripts`). Excludes `mockup-sandbox`, `.agents`, `.config`, `.git`, `.vscode`, `attached_assets`, `generated-artifacts`, `dist`, `downloads`, `node_modules`, `.tsbuildinfo`. Only extra file: `README-SOURCE-DELIVERY.md`. |
| `generated-artifacts/Textile-Paper-Builder-Source-Code.zip` | 452 entries | 3.47 MB (`3,640,254 B`), SHA-256 `e78dce6c8c9b48fb922501d20de2332300b19b85622acc7fa58e3e5073fa8c72`, created `2026-12-22`. Complete source delivery archive. |
| `generated-artifacts/textile-paper-source/` | 46 | Standalone frontend-only staging dir generated by `export-source.mjs` (`2026-12-24`). 42 `src/*` files (41 identical to live, `main.tsx` replaced with standalone wrapper mounting `App` directly) + synthetic `package.json`, `index.html`, `vite.config.js`, `README.md`. **Excludes** `src/account/*`, all sync modules, `loom-shed/*`, `electron/*`, `api-server`, `lib/db`. |
| `artifacts/textile-paper/public/downloads/textile-paper-source.zip` | 47 entries | 106,891 B, SHA-256 `b78ab874...` (`2026-12-24`), zipped from `textile-paper-source/`. |
| `artifacts/textile-paper/dist/public/downloads/textile-paper-source.zip` | 47 entries | **Stale** 106,673 B, SHA-256 `e0dc2233...` (`2026-11-27`). Differs in `App.tsx`, `paper-workspace.ts`, `yarn-library-store.ts`. |

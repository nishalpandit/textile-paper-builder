# 06 — Electron Packaging, Windows Installers & Verification Suite

## 1. Two Windows Installer Tracks

All Windows installers are built **without Wine** on Linux using `electron-builder --win --x64 --dir` followed by direct `makensis` compilation (`electron/*.nsi`), because Nix's 32-bit `wine` launcher fails with `ENOEXEC`. All installers target **Windows 10/11 x64 only**, are **unsigned**, and have **not** yet been smoke-tested on physical Windows hardware.

| Aspect | Track 1: Local-Bundle / Hybrid (`1.0.0`) | Track 2: Online Remote Shell (`1.1.0`–`1.1.2`) |
|---|---|---|
| **App Name / App ID** | `Textile Paper Builder` (`com.textilepaper.builder`) | `Textile Paper Builder Online` (`com.textilepaper.builder.online`) |
| **Main Entry** | `electron/main.cjs` + `desktop-account.cjs` + `preload.cjs` | `electron/online-main.cjs` (no preload, no IPC) |
| **NSIS Script** | `electron/installer.nsi` (zlib) | `electron/online-installer.nsi` (solid LZMA, dict 32) |
| **Build Script** | `scripts/build-desktop.mjs` + `package-windows.mjs` | `scripts/build-online-windows.mjs` (hardcoded `1.1.2`) |
| **Data Directory** | `%APPDATA%\Textile Paper Builder` | `%APPDATA%\Textile Paper Builder Online` |
| **Install Directory** | `%LOCALAPPDATA%\Programs\Textile Paper Builder` | `%LOCALAPPDATA%\Programs\Textile Paper Builder Online` |
| **Uninstall Behavior** | Preserves `%APPDATA%` user data | Preserves `%APPDATA%` user data |
| **Bundled Content** | Full `dist/public` (`app.asar` ~44.5 MB) | Only 4 tiny files (`app.asar` = 6,264 B) |
| **Offline Capability** | Local editor + 7-day encrypted offline lease | Online only (`online-offline.html` retry screen) |
| **Sync Coverage** | Loom Shed + Matching + Costing via IPC (**no TeamSync/YarnSync!**) | Full web app parity (all modules + SSE + Yarn + Papers) |

> **Doc-vs-Code Discrepancy:** `WINDOWS-OFFLINE.md` and `windows-installer/INSTALL-HINDI.txt` describe `1.0.0` as completely offline with no login/internet. However, current `electron/main.cjs` + `scripts/build-desktop.mjs` **actually require `DESKTOP_ACCOUNT_URL`** and gate the local editor behind an online Clerk-via-PKCE login!

---

## 2. Generated Binaries, Checksums & Location Drift

| Artifact Path | Size | SHA-256 | Status / Notes |
|---|---:|---|---|
| `generated-artifacts/windows-installer/Textile-Paper-Builder-Setup-1.0.0-x64.exe` | 157.70 MB (`165,355,551 B`) | `d79428564815b8280e8b5c34a442581513674c865a32d62d60866f8465d91799` | Matches `SHA256SUMS.txt` (`2026-11-16`). Also duplicated in `dist/public/downloads/`. |
| `generated-artifacts/windows-installer/Textile Paper Builder Setup 0.0.0.exe` | 0.18 MB (`189,869 B`) | `582f841bdabd9e30ff52b41a35b0f9719c04d095aa6c3aacc27eb5dd61cd2f2e` | Stray partial stub from failed stock electron-builder NSIS run. |
| `generated-artifacts/windows-installer/@workspacetextile-paper-0.0.0-x64.nsis.7z` | 120.14 MB (`125,972,098 B`) | `c5e3c5d146c0dd05a10327f068f663d2789e2a96aca66b0fa17a8cdb249b2a7c` | Intermediate NSIS archive. |
| `generated-artifacts/windows-installer/win-unpacked/Textile Paper Builder.exe` | 238.47 MB (`250,056,704 B`) | — | Unpacked Electron 45.3.2 (`resources/app.asar` = 44.5 MB). |
| `generated-artifacts/windows-online/Textile-Paper-Builder-Online-Setup-1.1.0-x64.exe` | 150.55 MB (`157,859,955 B`) | `9d94c4a62c699f882feb0a9fe6d247b4e109d001fd88ea3e0cf8faabbdc62bf4` | Also duplicated in `dist/public/downloads/`. Stale `download.html` points here. |
| `generated-artifacts/windows-online/Textile-Paper-Builder-Online-Setup-1.1.1-x64.exe` | 150.55 MB (`157,859,974 B`) | `62d4ab59b91af8b9c04b3edd8190cc496f283e5f8f3f150d8efce110db9c3caf` | Also duplicated in `dist/public/downloads/`. |
| `generated-artifacts/windows-online/Textile-Paper-Builder-Online-Setup-1.1.2-x64.exe` | 107.69 MB (`112,919,300 B`) | `707faebecbf0a31105dc300cb52ebc6f0041db2d4588f6787fc52f3ce4b3ee40` | Matches `SHA256SUMS.txt` (`2026-11-27`). **Missing** from `dist/public/downloads/`! |
| `generated-artifacts/windows-online/win-unpacked/Textile Paper Builder Online.exe` | 238.47 MB (`250,056,704 B`) | — | Unpacked Electron 45.3.2 (`resources/app.asar` = 6,264 B). |
| `generated-artifacts/Textile-Paper-Builder-Source-Code.zip` | 3.47 MB (`3,640,254 B`) | `e78dce6c8c9b48fb922501d20de2332300b19b85622acc7fa58e3e5073fa8c72` | 452 entries (`2026-12-22`). |
| `artifacts/textile-paper/public/downloads/textile-paper-source.zip` | 106,891 B | `b78ab8743a4a4c85828874dd52598d4139537eaf4cef5eaf4a0610d5785e40d1` | Latest frontend-only export (`2026-12-24`). No EXEs in `public/downloads/`. |
| `artifacts/textile-paper/dist/public/downloads/textile-paper-source.zip` | 106,673 B | `e0dc223394cae51bafcf377b219ab2d15bd4a71fb64d05b7e3ed63f53cda2ba3` | Stale (`2026-11-27`). |

- **Expired download link:** `generated-artifacts/windows-online/download-verified.html` points to a signed GCS URL in `replit-objstore-b7c23f5f-cff0-414b-bf38-d57fa5b1618b/.private/uploads/9d91aca8-8640-4b38-9a7e-cd68011c45b0` that expired **`2026-12-04T14:43:16Z`** (credentials/signature redacted).
- **Hardcoded Replit target in `windows-online/app/`:** `online-config.json` and `online-offline.html` hardcode `https://textile-paper-builder-hostinger-migration-is-work.replit.app`. `builder.json` references `/home/runner/workspace/generated-artifacts/windows-online`.
- **Note:** `artifacts/textile-paper/electron/online-config.json` is gitignored and **not present** in source (generated at build time).

---

## 3. Build & Packaging Helper Scripts (`artifacts/textile-paper/scripts/`)

| Script | Role |
|---|---|
| `build-desktop.mjs` | Validates permanent HTTPS `DESKTOP_ACCOUNT_URL` (no `.replit.dev`), writes `electron/online-config.json`, builds Vite with `VITE_DESKTOP_MODE=true`. |
| `build-online-windows.mjs` | Hardcodes `1.1.2`. Validates URL, live-fetches `/api/healthz` & `/sign-in`, stages 4 files into `generated-artifacts/windows-online/app`, runs `electron-builder --dir` + `makensis` (checks ≥50 MB), emits `SHA256SUMS.txt` & `INSTALL-HINDI.txt`, symlinks into `public/downloads/`. |
| `package-windows.mjs` | Runs `makensis` on `electron/installer.nsi` for `1.0.0` (checks ≥50 MB). |
| `prepare-installer-download.mjs` | **Replit-only.** Bundles `objectStorage.ts` into `storage-client.cjs`, uploads EXE via `http://127.0.0.1:1106` sidecar, signs 7-day GET URL, re-downloads & verifies SHA-256, writes `download-verified.html`. |
| `export-source.mjs` | Auto-runs on `predev`/`prebuild`. Stages 42 core frontend files into `generated-artifacts/textile-paper-source/` and runs POSIX `zip -qr` → `public/downloads/textile-paper-source.zip`. *(Oddly lists `@clerk/themes` in synthetic `package.json` without `@clerk/react`.)* |

---

## 4. Verification Scripts & Tests

Only **2** scripts are wired into `package.json` (`check:fill-guide`, `test:fill-guide`); all others are standalone Node ESM scripts using `node:assert/strict` (bundling TS/TSX via Vite's `esbuild` into `.cache/*.cjs`, except file/VM checks).

### 4.1 API Server Unit Scripts (`artifacts/api-server/scripts/` — 3 scripts, no DB needed)
- `check-designer-numbering.mjs` — Legacy null backfilling, `CreateTeamDesignerBody`/`LoginDesignerBody` Zod rules, `pc<N><slug>` login ID slugification, Devanagari fallback, collision suffixing.
- `check-desktop-proof.mjs` — HMAC signing/verification, purpose separation, tamper/expiry rejection, PKCE SHA-256 binding, missing `SESSION_SECRET` guard.
- `check-yarn-stock.mjs` — Catalogue schemas, gram precision (`0.001..1,000,000 kg`), `usedKg: 0`, strict leap-year calendar validation, UUID idempotency, `samePurchase`.

### 4.2 Frontend Check Scripts (`artifacts/textile-paper/scripts/check-*.mjs` — 48 scripts)

| Category | Scripts |
|---|---|
| **Auth, Accounts & Roles (7)** | `check-registration`, `check-admin-profile`, `check-admin-settings`, `check-offline-identity`, `check-offline-profile`, `check-staff-session-resume`, `check-workspace-roles` |
| **Desktop & Connection (4)** | `check-online-windows` (`vm` + NSIS regex), `check-loom-native-sync` (`vm`), `check-workspace-connection`, `check-app-update-notice` |
| **Sync & Storage Boundaries (5)** | `check-account-storage`, `check-company-sync`, `check-loom-sync`, `check-sync-merge`, `check-team-boundaries` |
| **Core Paper, Beams & Tabs (10)** | `check-paper-workspace` *(largest: 725 lines, 52 KB)*, `check-paper-choices`, `check-paper-navigation`, `check-paper-viewport`, `check-paper-export`, `check-workspace-beams`, `check-workspace-tabs`, `check-beam-file-cleanup`, `check-design-clipboard`, `check-formatting` |
| **Calculations & Costing (5)** | `check-warp-calculations`, `check-weft-calculations`, `check-wpm-calculations`, `check-sales-costing`, `check-sales-yarn-cost` |
| **Yarn Library & Spelling (3)** | `check-default-yarns`, `check-yarn-library`, `check-yarn-spelling` |
| **Matching Center (4)** | `check-matching-center`, `check-matching-paper-layout`, `check-matching-paper-numbers`, `check-matching-paper-workspace` |
| **Loom Shed (4)** | `check-loom-shed`, `check-loom-card-layout`, `check-loom-department-lines`, `check-loom-facing-layout`, `check-loom-warp-colors` *(5 scripts total!)* |
| **UX, Nav, Public & Policy (5)** | `check-fill-guide`, `check-spreadsheet-navigation`, `check-workspace-zoom`, `check-public-sample`, `check-ui-language` |

*(Count check: 7 + 4 + 5 + 10 + 5 + 3 + 4 + 5 + 5 = **48 scripts**.)*

### 4.3 Playwright E2E Suite (`artifacts/textile-paper/scripts/browser/`)
- `playwright.config.mjs`: Headless Chromium (`1440x1000`, `reducedMotion: 'reduce'`, `workers: 1`, `retries: 0`, `serviceWorkers: 'block'`), requires `FILL_GUIDE_BASE_URL`. Outputs artifacts to `generated-artifacts/fill-guide-browser/`.
- `fill-guide.spec.mjs`: End-to-end test covering initial `Design No.` focus, `Enter`/`Shift+Enter`/Next/Back/Skip, add/delete warp & weft rows preserving focus/identity, `Escape` closing back to normal spreadsheet nav, reload persistence (`loom-sheet-v2`), and Cancel Reset recovery.

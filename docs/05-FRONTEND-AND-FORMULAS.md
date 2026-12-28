# 05 — Frontend Workspace, Formulas, Storage & Features

Complete technical reference for `artifacts/textile-paper/src/` (excluding `src/account/` and sync engines, covered in [04-AUTH-ACCOUNTS-AND-SYNC.md](04-AUTH-ACCOUNTS-AND-SYNC.md)).

---

## 1. UI Stack, Theme & Print Layout

- **Framework:** React `19.1.4`, Vite `7.3.2`, Tailwind CSS `v4.1.14`, `@clerk/themes/shadcn.css`, `tw-animate-css`.
- **Section Routing:** `App.tsx` switches via React state `WorkspaceSection = 'designer' | 'yarn' | 'sales' | 'matching' | 'loom-shed'` (does NOT use `wouter`). `src/pages/not-found.tsx` is unused.
- **Fonts:** `--app-font-sans`, `--app-font-serif`, `--app-font-mono` are all `Cambria, Georgia, serif` (except `AppUpdateNotice` uses `system-ui`).
- **Palette (`src/index.css`):** Background `230 45% 98%`, Foreground `232 27% 18%`, Primary `244 65% 54%`, Accent `27 96% 51%`, Destructive `2 58% 48%`, Sidebar `214 32% 24%`.
- **Layout Dimensions:** Tabbar `84px`, Pagebar `42px`, Beambar `42px` (`84px` in `.is-sales-designer`), Sidebar `124px` (`104px` on `<=600px`).
- **Print CSS (`@page`):** A4 portrait, `9mm` margin, hides `.no-print`, resets `.paper` `zoom: 1`, swaps real `<input>`/`<textarea>` for `.paper-field-value`/`.design-title-copy`, `print-color-adjust: exact`.
- **shadcn/ui primitives:** 55 standard files in `src/components/ui/` (core editor mainly uses `@radix-ui/react-alert-dialog`, `@radix-ui/react-dialog`, `dropdown-menu.tsx`, `lucide-react`, and custom CSS modules).

---

## 2. Verbatim Mathematical Formulas

### 2.1 Warp & Edge (`src/warp-calculations.ts`, `src/wpm-calculations.ts`)
- Constant: `wpmLengthWeightagePercent = 10` (10% length allowance; Denier = g/9,000 m → kg/m = `denier / 9_000_000`).
- **Warp Card** (`width > 0`, `rxp >= 0`):
  ```ts
  String(Math.round(widthValue * rxpValue))
  ```
- **W. P/M** (`rxp >= 0`, `denier >= 0`, `width > 0`):
  ```ts
  const weight = averagePick * yarnDenier * fabricWidth *
    (1 + wpmLengthWeightagePercent / 100) / 9_000_000;
  return (Math.round((weight + Number.EPSILON) * 1000) / 1000).toFixed(3);
  ```
- **Selvedge & Lino (`syncSelvedge`):** Total ends are entered in `card`, so `rxp = row.card` and `width = '1'`:
  ```ts
  card * denier * 1 * 1.10 / 9_000_000   // rounded to 3 decimals
  ```
- **Next Warp Marker:** `String(Math.max(markers.length, ...numericMarkers) + 1)`. Legacy `'0'` migrates to `'1'`.

### 2.2 Weft (`src/weft-calculations.ts`)
- Strict regex: `/^(?:\d+(?:\.\d*)?|\.\d+)$/`. Default `weftWastage = '10'`.
- **Average Pick** (`card >= 0`, `height > 0`):
  ```ts
  const value = card / height;
  ```
- **Weft W. P/M** (`card >= 0`, `height > 0`, `denier > 0`, `width > 0`, `wastage >= 0`):
  ```ts
  const averagePick = card / height;
  const wpm = averagePick * denier * width * (1 + wastage / 100) / 9_000_000; // unrounded float
  ```
- **Auto On Loom Pick (`synchronizeLoomPick`):**
  ```ts
  const pick = calculateAveragePick(sheet.weftRows[0]?.card ?? '', sheet.details.designHeight).value;
  const onLoomPick = pick === null ? '' : String(Number(pick.toFixed(3)));
  ```
  (Preserved when `onLoomPickManual && onLoomPick.trim()`.)
- **Legacy Card Migration (`migrateWeftCard`):** `Math.round(pick * height)` when `weftFormulaVersion !== 1` and `card` is blank.

### 2.3 Sheet Totals (`src/App.tsx`, `src/PaperThumbnail.tsx`)
- `warpTotals` = sum of `rxp`, `wpm`, `warpCardDisplay(...)` over `warpRows` + `edgeRows`.
- `weftTotals` = sum of `averagePick`, `wpm`, `card` over `weftRows`.
- `totalWpm = warpTotals.wpm + weftTotals.wpm`.
- **Total Fabric Weight (kg)** (default `totalMeters = '100'`, 6% factor `0.94`):
  ```ts
  const weight = (sheet.details.referenceWpm.trim() ? number(sheet.details.referenceWpm) : totalWpm)
    * number(sheet.details.totalMeters) * 0.94;
  ```
- `displayedTotalCard = sheet.details.weftTotalCard ?? fmt(weftTotals.card)`.
- `totalAveragePick = calculateAveragePick(displayedTotalCard, sheet.details.designHeight)`.

### 2.4 Hourly Production & Loom Shed (`src/hourly-production.ts`, `src/loom-shed/loom-shed-model.ts`)
- **Sales Continuous Rate (m/hr, 100% eff., `0.0254 m/in`):**
  ```ts
  const metres = speed * 60 / averagePick * 0.0254;   // .toFixed(2)
  ```
- **Loom Shed Rate (`estimateProduction`):**
  ```ts
  const metersPerHour = rpm * 60 * (efficiency / 100) / (picks / 0.0254);
  const remainingRunHours = Number(machine.pendingMeters) / metersPerHour;
  ```
- **Downtime Minutes:** `sum(max(0, (endedAt ?? now) - startedAt) / 60000)`.
- **Projected Completion** (`status === 'running'`, `0 < hoursPerDay <= 24`, `pendingMeters <= beamRemaining`):
  ```ts
  const completion = checkpoint + remainingRunHours * (24 / dailyHours) * 3600000 + stopDelay;
  ```
- **Warp Color Bands (`getLoomWarpBands`):** If all colors have integer `ends` in `[1, 1e9]`, proportional `weights[i] / total * 100`; else equal weights.

### 2.5 Yarn Pricing & Sales Costing (`yarn-library-store.ts`, `sales-*.ts`)
- **Total Yarn Rate (₹/kg)** — GST applies ONLY to `rate`, NOT `transportation`:
  ```ts
  (Math.round(Math.round(rate * 100) * (10_000 + Math.round(gstPercent * 100)) / 10_000)
    + Math.round((transportation ?? 0) * 100)) / 100
  ```
  Limits: `denier ∈ (0, 1e9]` (≤2 dp), `rate`/`transportation ∈ [0, 1e9]` (≤2 dp), `gstPercent ∈ [0, 100]` (≤2 dp).
- **Row Yarn Cost (₹/m):** `totalYarnRate * weight` (must match **exactly 1** library record by `lower(normalize(name))` + `denier`). Warp/edge use 3-dp stored `row.wpm`; weft uses unrounded `calculateWeft().wpm`.
- **Total Paper Yarn Cost (₹/m):** Sums each row's displayed **2-dp** cost in integer paise: `paise += Math.round(Number(cost.value.toFixed(2)) * 100)`.
- **Weaving / Pick Charge (₹/m):** `Number(rate) * averagePick` (rate up to 6 dp, `<= 1e9`). Precedence: per-paper → page weft-count default → global default → `''`.
- **Fabric Cost & GST (₹/m)** (`defaultFabricGst = '5'`):
  ```ts
  const subtotal = Number((Number(yarnCost.toFixed(2)) + Number(weavingCost.toFixed(2))).toFixed(2));
  const gstAmount = Number((subtotal * Number(gst) / 100).toFixed(2));
  const total = Number((subtotal + gstAmount).toFixed(2));
  ```
- **Sales Total Cost (₹):** `Math.round(Math.round(rate * 100) * quantity) / 100` (uses `weftTotalCard` / sum of `row.card`, never `onLoomPickManual`).

---

## 3. Data Structures & Storage Key Inventory

### 3.1 Scoped `accountStorage` Keys (prefixed `textile-account:${userId}:` in private mode)
- Beams & Tabs: `loom-workspace-beams-v1` (default `beam-main` / `'Beam 1'`), `loom-workspace-tabs-v1` (legacy, default `'main'` / `'Page 1'`).
- Per-page keys (`scope = tabId.startsWith('matching-') ? 'loom-matching:' : ''`, `suffix = tabId === 'main' ? '' : ':' + tabId`):
  - `${scope}loom-paper-designs-v1${suffix}` — `PaperArchive { version: 1, documents, activeId, sharedWarp?, weftOneDefaults?, weftDefaults?, sharedHeading? }`
  - `${scope}loom-sheet-v2${suffix}` — active `SavedSheet` cache
  - `${scope}loom-paper-quality-names-v1${suffix}` — `M1..M12` (Matching) or `""` (Designer)
  - `${scope}loom-paper-choices-v2${suffix}` — enabled Weft counts (default `1..12`)
  - `${scope}loom-sales-pick-charges-v1${suffix}` — per-paper pick rates
  - `${scope}loom-sales-fabric-pricing-v1${suffix}` — `{ version: 1, gst, weftDefaults, gstWeftDefaults?, rpm? }`
- Sales globals: `loom-sales-metres-v1` (keyed `JSON.stringify([beamId, pageId, documentId])`), `loom-sales-global-pick-default-v1`, `loom-sales-global-gst-default-v1`.
- Yarn Library: `loom-yarn-library-v1`, seed flags `loom-yarn-catalog-seeded-v1`, `loom-yarn-spun-catalog-seeded-v1`, `loom-yarn-chenill-catalog-seeded-v1`.
- Matching Center: `loom-matching-workspace-beams-v1`, `loom-matching-paper-numbers-v1` *(not in sync allowlist!)*, `loom-matching-center-v1` *(unused store)*.
- Loom Shed: `loom-shed-v1` (`{ version: 1, rows }`).
- Preferences: `loom-fill-guide` (`'off'` disables auto-open), `textile-paper-offline-user-v1`.

### 3.2 Raw `localStorage` Keys (NOT prefixed)
- `textile-main-account-workspaces-v1` — account workspace mode map
- `textile-offline-team-identity-v1` — cached offline identity tuple
- `textile-app-last-seen-build-v1` — ISO build ID for update banner
- `textile-company-yarn-document:${ownerId}:${id}` — synced yarn doc cache
- `loom-team-yarn-names-v1` — legacy shared yarn names cache
- `sessionStorage['textile-paper.desktop-connect']` — temporary desktop PKCE handoff params

### 3.3 IndexedDB Databases
- `textile-paper-offline-files-v1` (store `files`, index `paperId`) — desktop offline attachments (max 20/paper, 150 MB).
- `textile-team-sync-state-v1` (store `states`) — Designer paper sync baseline + recovery copies.
- `textile-company-loom-sync-v1` (store `states`) — Loom Shed, Matching, Costing, Yarn Library sync baseline + up to 10 recovery copies.

### 3.4 Fail-Closed Safeguards
- Full archive key is always written **before** `loom-sheet-v2` cache.
- Invalid JSON triggers in-tab read-only lock across Papers, Yarn Library, Sales, Loom Shed, and Matching so corrupt data is never overwritten.
- `cleanupBeamFiles` verifies every archive and file ownership before deleting any attachment; beam removal snapshots keys and rolls back best-effort on quota errors.

---

## 4. Key Features, Shortcuts, Exports & Backup

- **Spreadsheet Navigation (`spreadsheet-navigation.ts`):** `Enter`, `ArrowUp`, `ArrowDown`, `ArrowLeft`/`ArrowRight` (boundary-only, wraps prev/next rows), honoring `colSpan`.
- **History Navigation:** `ArrowUp`/`ArrowDown` in `.pd-history`.
- **Yarn Picker & Fuzzy Spelling (`YarnInput.tsx`, `yarn-search.ts`):** Portal combobox (`D / F / TPM | Yarn Name`); NFKC + restricted **Damerau-Levenshtein** (active when `length >= 3` and no digits; max distance `2` if `min >= 7` else `1`); flags up to 5 potential duplicates matching denier/filament/tpm + fuzzy name.
- **Fill Guide (`FillGuide.tsx`, `fill-guide-steps.ts`):** `2 + 2*warpCount + 4 + 1 + 2*weftCount` steps (Design No. → Width → Warp rows → Selvedge → Lino → Design Height → Weft rows). `Enter`/`Shift+Enter`/`Escape`.
- **Cell Formatting (`cell-formatting.tsx`):** Right-click / `Shift+F10` / `ContextMenu` → 16 preset swatches, custom color picker, `No Fill`, `Default Text Color`, `Restore Original Colors`.
- **Swatch Resize (`ResizableSwatch.tsx`):** 8 drag handles (corners proportional, edges single-axis), arrow keys `1%` (`Shift` `10%`), accepts `.jpg/.jpeg/.png/.bmp`.
- **Zoom & Dock (`workspace-zoom.tsx`, `PaperEditorViewport.tsx`):** Bottom dock with slider (`10%–300%`), `−`/`+` (10% step), `Fit screen`, `{N} Weft` badge, and cloud connection icon.
- **Design Clipboard (`design-clipboard.ts`):** Session-only React state; copies `weftCount`, `designNo`, `onLoomPick`, `designHeight`, `weftTotalCard`, weft `{denier, yarn, card}[]`, swatch/scales. Paste requires identical `weftCount`; preserves target Warp, title, formatting, costing, and Design Files.
- **Single & Bulk Export (`paper-export.ts`, `SinglePaperExport.tsx`, `BulkPaperExport.tsx`):**
  - `html-to-image` `toJpeg` (`quality: 0.98`, `pixelRatio: 2`, `width: 720`, `height: matching ? scrollHeight : max(1040, scrollHeight)`, `skipFonts: true`).
  - Safe filenames: NFC, strips invalid chars, max 120 chars, prefixes Windows reserved names (`CON`, `PRN`, `AUX`, `NUL`, `COM1-9`, `LPT1-9`) with `_`.
  - Bulk: **Print All** (hidden A4 iframe), **PDF All** (`jspdf`, A4 portrait for Designer, dynamic ratio for Matching), **JPG All** (File System Access API folder picker or `jszip` fallback `${beam}-${page}-JPG.zip`).
- **Design Files (`design-files-client.ts`):** **56 allowed extensions** including CAD/Jacquard formats (`bmp, jpg, jpeg, des, pdc, ep, 01, 1344..15360, jcs, jc5, j5c, j01, zc5, z01, dat, bin, s01, wea, wbf, wb, pat, ds, omni, omnip, at2, cgs, upt, vpn, gz, ncc, crd, c01, nvl, tif, sta, st4, cmp, 11`). Max 20 files/paper, 150 MB.
- **Daily Backup (`workspace-backup.ts`):** `Textile-Paper-Backup-YYYY-MM-DD.zip` (max **384 MiB**), containing `papers.json`, `attachments/<n>/<safeName>`, and `backup-info.json`. *(⚠️ Only backs up `sharedPaperKey` — omits Matching, Loom Shed, Yarn Library, Sales metres & global defaults!)*
- **How To Use (`HowToUse.tsx`):** 10 topics covering beams/pages, Weft qualities, paper entry, required fields, calculations/Fill guide, shared details, copy/create, images/source files, print/export, zoom & protection.

---

## 5. Default Yarn Catalogue (`src/default-yarns.ts` — 91 Yarns)

Every default yarn ships with **`rate: 150`, `gstPercent: 7.5`, `transportation: null`**, ID `catalog-${denier}-${slug}`, seeded once per batch flag:

- **Filament batch (60 yarns — `loom-yarn-catalog-seeded-v1`):**
  - `Mono`: 20, 30, 40 (3)
  - `Bright`: 50, 60, 75, 100, 110, 150 (6)
  - `Semi Dull`: 50 (1)
  - `Roto`: 75, 100, 150 (3)
  - `Kota`: 50, 75, 100 (3)
  - `Lichi {Colour}` × 5 deniers (`50, 75, 110, 150, 300`) × 8 colors (`Red, Green, Rani, Rama, Mustard, Navy Blue, Black, Yellow`) (40)
  - `220 Nsy`, `220 Hsy`, `300 Hsy`, `300 Nsy` (4)
- **Spun batch (22 yarns — `loom-yarn-spun-catalog-seeded-v1`, Ne→Denier `5315/Ne`):**
  - `Cotton` & `Viscose` × `8s` (664.38), `10s` (531.50), `20s` (265.75), `2/20s` (531.50), `30s` (177.17), `2/30s` (354.33), `40s` (132.88), `2/40s` (265.75) (16)
  - `PC (Polyester Cotton)` & `PV (Polyester Viscose)` × `20s`, `30s`, `40s` (6)
- **Chenill batch (9 yarns — `loom-yarn-chenill-catalog-seeded-v1`):**
  - `220 Champing`, `300 Champing`, `300 Fdy`, `2572 3.5nm Chenill`, `2572 3.5nm Big Pile Chenill`, `1800 5nm Chenill`, `1800 5nm Big Pile Chenill`, `1285 7nm Chenill`, `1285 7nm Big Pile Chenill`.

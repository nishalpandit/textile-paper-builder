# 01 — Overview, Brand & Product Rules

This document consolidates the product vision, branding, role model, business decisions, and deferred requirements recorded in `.agents/memory/*.md`, `.agents/agent_assets_metadata.toml`, git history, and the live application.

---

## 1. Product Identity & Visual Direction

- **Product Name:** Textile Paper Builder
- **Studio / Copyright Owner:** **KING DESIGN STUDIO**
- **Target Platform Priority:** Installed Windows 10/11 (x64) desktop software is the primary target ("Filmora-style" studio workflow); Windows 7/8 are intentionally unsupported because older Electron runtimes lack security updates. Project is explicitly still in **development mode**.
- **Interface Language Policy (`app-interface-language.md`):**
  - **100% English** for all app-owned navigation, labels, help, accessibility attributes, validation, and server error messages.
  - Enforced automatically by `artifacts/textile-paper/scripts/check-ui-language.mjs` (scans for Devanagari Unicode, `lang="hi"`, `\bkarein\b`, `\bapna\b`).
  - User-entered content (paper names, yarn names, uploaded filenames) is always preserved verbatim.
  - *Note:* Early `mockup-sandbox` prototypes and `INSTALL-HINDI.txt` / `generated-artifacts/*/download.html` intentionally remain Hindi/Hinglish as reference/user-guide artifacts.
- **Welcome Page Design (`entry-page-design.md`):**
  - Thin blue announcement strip, slim nav, pale-blue/lavender hero, large brand title with moving sky-blue shimmer effect (**6s** bidirectional pass, honors `prefers-reduced-motion`).
  - Small **KING DESIGN STUDIO** label above main title and in footer copyright.
  - **"Warp · Weft · Yarn · Costing"** sits directly *below* the sample paper preview (not under the title).
  - Real paper renderer displays **12 bright, original ornamental Jacquard sample papers** in non-repeating shuffled order, **7s** interval with soft **1.2s** fade, **no hover pause**, **no slide counter**, and **no playback buttons** (design name only below preview).
  - Shared welcome palette carries consistently into Registration, Terms & Conditions, and Privacy Policy.

---

## 2. Workspaces & Role Model

Five distinct workspace entry choices appear on the Sign In screen (vertical radio list *below* Account ID & Password). Selecting a choice **never** grants or elevates permissions — the server enforces the stored role.

| Role (Exact Code Value) | Sign-In Route | Workspace Scope | Visible Work Areas |
|---|---|---|---|
| `admin` (Main Owner) | `/sign-in` (Clerk) | `main` (owns all modules) | **All:** Designer, Yarn Library, Sales/Costing, Matching Center, Loom Shed, User Admin → Settings |
| `designer` | `/designer-sign-in` | `main` (company Designer papers) | **Designer only** + read-only company Yarn Catalogue (no Yarn Library management, no Admin buttons) |
| `yarn_manager` | `/yarn-manager-sign-in` | `yarn-library` | **Yarn Library only** (full CRUD + kilogram purchase entries & history) |
| `matching_manager` | `/matching-sign-in` | `matching` | **Matching Center only** (private `localStorage` scope + synced `matching` module) |
| `loom_manager` | `/loom-sign-in` | `loom-shed` | **Loom Shed only** (private `localStorage` scope + synced `loom-shed` module) |

> **Critical gap check:** There is **no `sales` staff role** anywhere in the database, API, or frontend. Sales/Costing is currently **Admin-only**. Production accounts are also deferred (placeholder page only).

### Key Role & Owner Rules (`designer-team-accounts.md`, `team-auth-and-sync-decisions.md`)
- Admin **owns** all staff work and sees company papers, yarns, matchings, and looms directly on their normal module pages (no mandatory "switch to employee workspace" step).
- Irrelevant workspace buttons for staff must be **completely absent** (not disabled).
- Admin-created staff accounts use **persistent, renewing sessions** across app closes until explicit logout, disable, or password reset. Admin login behavior is intentionally kept separate (Clerk).
- **Designer Accounts:**
  - Auto-numbered `PC No.` `1, 2, 3…` per Admin (`designer_number`).
  - Work location required: `office` or `home` (`PC Name` = `Office PC N` / `Home PC N`).
  - Auto-generated Login ID pattern: `pc<N><slug>` (e.g., PC No. 3 + "Kavita" → `pc3kavita`; suffix `-<8hex>` only on collision). Editing name never changes Login ID.
  - Password shown while typing on creation (with eye toggle); never revealed afterward.
  - Navigation: **User Admin → Settings → Create Designer** (compact newest-first cards, form closed by default, Pause/Resume & Edit visible, Reset Password behind `...` menu).
  - Deletion allowed **only** when `lifecycle === 'unused'` AND zero assets/versions/sessions exist. Deleted PC numbers and login IDs are never reused.
- **Staff Managers (`yarn_manager`, `matching_manager`, `loom_manager`):**
  - Stored in `textile_yarn_managers` with a **shared** `manager_number` sequence (`1, 2, 3…`, called **Manager No.**, never PC No.) per Admin across all three roles.
  - Login ID prefixes: `ym` (yarn), `mc` (matching), `lm` (loom).
- **User Admin → Settings Top Bar (6 pages):**
  1. Profile (summary + Edit Profile; email locked; contact & billing editable)
  2. Create Designer (+ Yarn/Matching/Loom Manager management)
  3. Create Production Account *(placeholder — permissions undecided)*
  4. Plan & Bills *(placeholder — app subscription distinct from Replit billing, pricing undecided)*
  5. Storage *(placeholder — planned 3D circular purchased/used/remaining GB chart)*
  6. Daily Backup (downloads dated ZIP to local PC; distinct from cloud sync)

---

## 3. Core Module Rules

### 3.1 Online Main Account & Registration (`online-main-account.md`)
- Journey: **Get Started → Terms & Conditions → Continue → Create your account → Verify**.
- Fields: Full Name, Email, Phone, Company / Designer, GST Number (optional), Billing Address, City, State (with manual `Other`), Pincode, Country (with manual `Other`), Password (8+ chars, letter + digit), Confirm Password, explicit consent to **both** Terms & Conditions and Privacy Policy (`LEGAL_VERSION = '2026-11-23'`).
- Stored as Clerk `unsafeMetadata` (app profile data, never used for roles/permissions/verified-phone claims).
- Web login never shows a local-workspace selection page; opens a fresh private account-scoped workspace while leaving legacy browser keys untouched.
- **Deferred verification note:** User requested a choice between **Email** and **WhatsApp** OTP verification. Only **Email** (via Clerk) is implemented because WhatsApp delivery + server-side verification is not integrated.

### 3.2 Yarn Library, Spelling Policy & Stock Rules
- **Sample Catalog:** 91 default yarns (60 filament, 22 spun, 9 chenill/champing/fdy) seeded once; `Reset Library` leaves it empty and never re-seeds defaults.
- **Full Company Sharing (`designer-team-accounts.md`):** Designers receive the **full** company yarn catalogue read-only (replacing an earlier names-only rule).
- **Spelling Policy (`yarn-spelling-policy.md`):** Suggest existing catalogue matches (fuzzy Damerau-Levenshtein) and warn on possible duplicates comparing Denier, Filament, and TPM. **Never** silently autocorrect technical textile names or auto-merge records.
- **Kilogram Stock Ledger (`yarn-stock-rules.md`):**
  - Purchases are **append-only entries** adding grams (converted from kg) to stock.
  - Each yarn has its own **Yarn History** view.
  - **Deferred:** Yarn consumption / usage entry is **intentionally not implemented** — `usedKg` is hardcoded to `0` (`availableKg = purchasedKg`).
  - Yarns with purchase history cannot be deleted or wiped via Reset Library.

### 3.3 Matching Center (`matching-center-rules.md`)
- Placed directly **below Yarn Library** in the left sidebar.
- Reuses the full 1–12 Weft Designer paper system and Beam/Page organization, stored completely **independently** from Designer papers.
- Matching-only customizations:
  - Label changed to **Matching No**.
  - Keeps **Denier** and **YARN**; removes `R × P`, `W. P/M`, `CARD`, Width / On Loom Pick / Design Height, Selvedge/Lino rows, all totals/metres/weight, and **Insert Image** permanently.
  - Sheet ends right below the chart (including 12-Weft) rather than reserving a full A4 image area.
  - Default Quality Names: **`M1`–`M12`**.
  - Auto numbering: `M1-1`, `M1-2`, … per Weft series; deleting the last paper reuses its number, emptying a series restarts at `1`, middle gaps are preserved.
- **Deferred:** Applying a matching number onto Job Cards (and whether a matching number belongs to one design or can be reused across multiple designs) is undecided.

### 3.4 Loom Shed (`loom-shed-display.md`)
- Top-level container: **Create Factory** (replaces older "department" terminology). Each factory starts machine numbering at **`M1`**.
- Inside a factory: **Add line** adds facing rows (Side A & Side B separated by an aisle), choosing `horizontal` or `vertical` orientation. Additional lines continue that factory's numbering.
- Machine cards align the **beam illustration toward the aisle** on both Side A and Side B, with threads pointing toward the aisle and the detail boxes (`Available Warp`, `RPM`, `D.A. Pick`) mirrored on the opposite side.
- **Multi-color warp beams:** One beam can hold multiple warp colors with individual Ends; bands render proportionally to Ends (legacy single-color beams with unknown Ends render equally without inventing counts).
- **Multi-panna machines:** `1`, `2`, or `3` pannas (user context: *"62-inch 2–3 pannas"*, meaning width per panna, not machine ID); draws 2 or 3 beams in a larger card.
- Warp suggestions pull **Denier / Filament / TPM — Yarn Name** directly from Yarn Library.
- Status (`idle`/`running`/`stopped`) and **Machine History** buttons replace reorder arrows.
- **Deferred:** Order-based calculations, source/meaning of `D.A. Pick`, and full `Machine History` view contents are deferred.

### 3.5 Sync & Offline-First Philosophy (`team-auth-and-sync-decisions.md`)
- Single bottom-bar outline cloud connection icon (no permanent top sharing/sync banners).
- Save locally immediately, broadcast authorized edits live, queue offline edits, and merge independent changes automatically via 3-way merge.
- Same-cell/same-item conflicts **preserve both versions** explicitly.
- **Missing local data is never an intentional deletion**, and an older online copy never silently overwrites a newer local copy.
- Active typing and modal dialogs are protected without blocking incoming independent updates to an open, autosaved paper.

---

## 4. Development Timeline (Git History)

- **Total commits:** `124` (branches: `main`, `replit-agent`; remote `gitsafe-backup` → `git://gitsafe:5418/backup.git`)
- **Date range:** `2026-11-11 00:29 UTC` → `2026-12-22 15:52 UTC`

| Phase | Key Commits | Milestones |
|---|---|---|
| **Bootstrap** (`Nov 11–14`) | `4ef56c6`, `c2d74c5` | Initial Replit monorepo & Textile Paper Builder artifact |
| **Offline Desktop 1.0.0** (`Nov 16`) | `86c3791`, `b584dc6`, `7f39e92` | Core editor expansion, NSIS offline Windows packaging, API-server integration |
| **Welcome & Accounts** (`Nov 23`) | `d8f165a` → `fd5df66` | Reference-led welcome page, 12 bright Jacquard previews, registration/legal pages |
| **Loom Shed & Yarn Rules** (`Nov 24–26`) | `2c8105a`, `d40c305`, `aa49969`, `8a3b613` | Yarn spelling policy, warp library suggestions, multi-color/facing Loom Shed |
| **Team Auth & Online Sync** (`Nov 27`) | `1bde96e`, `73dcb7b`, `fcbee60`, `dc2e853`, `8f04c82`, `3fa7772`, `ae46109`, `30c5a8e`, `1c0877b` | Designer/staff accounts, Online Windows Setup `1.1.0`–`1.1.2`, update notices, company sync, persistent staff session resume, final publish |
| **Source Archives** (`Nov 28 – Dec 22`) | `de9d56c`, `377c343`, `ecff5f6` | Updated `textile-paper-source.zip`, `Textile-Paper-Builder-Source-Code.zip`, and `.agents/agent_assets_metadata.toml` |

---

## 5. Assets Inventory

- **`attached_assets/` (39 files, 10.17 MB, untracked):** 38 `.png` (`37` `image_<ms>.png` + `Presentation1_1795578985402.png`) and 1 `.jpeg` (`WhatsApp_Image_2026-11-27_at_21.49.43_1795796483188.jpeg`). Timestamps span `2026-11-23 09:51Z` → `2026-11-27 16:21Z`. Contains duplicate uploads by exact byte size (`303,994 B ×3`, `565,671 B ×2`, `219,372 B ×2`, `14,292 B ×3`, `77,073 B ×2`).
- **Welcome Jacquard Artwork (12 matching pairs):**
  - Source originals: `generated-artifacts/welcome-jacquards/*.jpg` (408–517 KB each).
  - Web-compressed: `artifacts/textile-paper/public/welcome-samples/*.jpg` (218–275 KB each).
  - Designs: `coral-bouquet`, `emerald-vines`, `golden-pomegranate`, `magenta-palmette`, `peacock-garden`, `rose-damask`, `royal-medallion`, `ruby-lotus`, `saffron-paisley`, `spring-floral`, `turquoise-ogee`, `violet-orchid`.
- **Root Milestone Screenshots (`generated-artifacts/*.jpg`, 8 files, `2026-11-23`):** `account-registration.jpg`, `larger-color-paper-welcome.jpg`, `original-color-jacquard.jpg`, `original-sample-paper-welcome.jpg`, `placement-shimmer-welcome.jpg`, `reference-led-welcome.jpg`, `twelve-bright-sample-papers-welcome.jpg`, `welcome-samples-contact-sheet.jpg`.

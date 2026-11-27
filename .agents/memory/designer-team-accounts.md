---
name: Admin-managed designer accounts
description: Product requirements for designer credentials, the full company yarn catalogue and backups to the owning admin
---

An admin user manages multiple designers working for them. In account settings,
that admin enters the designer's name and password and grants access. The
software generates the sign-in ID for new designer accounts.
Designers use their own assigned credentials, not the admin's login.
These are user accounts inside the user's own Textile Paper Builder software.

Yarn Manager accounts are created by the company admin in User Admin →
Settings, immediately after Create Designer. Their independent sequence is
Manager No. 1, 2, 3…; do not call it PC No. Put the Yarn Library workspace
button directly below Designer. A yarn manager sees only Yarn Library;
the admin sees every workspace.

Sign In must offer Admin, Designer, Yarn Manager, Matching Center and Loom
Shed work-area choices. The admin creates staff credentials and assigns access;
staff open only their assigned work area. Selecting a sign-in option must never
grant that role or widen the account's permissions.

**Why:** The user confirmed separate sign-in choices for all five work areas
and admin-controlled permissions.

**How to apply:** Preserve the main admin login, keep employee logins tied to
admin-issued credentials, and enforce the stored role on the server as well as
in workspace navigation.

Use a simple sign-in card with Account ID and Password first, followed by a
vertical list of five workspace radio choices and the Sign In button. Avoid
putting the workspace choices in a tile grid above the credentials.

**Why:** The user supplied a reference image specifying this arrangement.

**How to apply:** Keep staff sign-in concise and preserve the separate existing
admin authentication method when restyling its entry point.

**Why:** The user specified the workspace placement and then clarified that
account creation belongs after Create Designer inside User Admin Settings.

**How to apply:** Keep company account management distinct from the employee's
assigned work area and preserve separate number sequences for staff roles.

Keep the user's original yarn list as sample content for a new company library.
Users may remove it with Reset Library; do not restore samples after a saved
reset or replace a company's existing yarns.

**Why:** The user asked to keep the old list as a sample and let users reset it.

Designers must see only the Designer work button, never User Admin or
other role buttons (not even disabled). Company admins retain all workspaces.

**Why:** The user explicitly corrected that irrelevant buttons must be
entirely absent, with access blocked as well.

**How to apply:** Authorize by the logged-in role, not the selected workspace:
an admin opening a designer's workspace is still an admin. Preserve admin
access there while preventing designers from entering admin sections.

The required navigation is **User Admin → Settings → Create Designer page →
Create Designer button**. Do not put designer management in a separate
top-level account toolbar or full-screen overlay.

**Why:** The user corrected the placement and pointed to the already-existing
empty Settings page inside User Admin.

**How to apply:** Keep designer management inside that existing section,
including the account creation form, rather than adding a parallel entry point.

Keep the designer management page minimal: one Create Designer button,
the form closed by default, and one separate compact card per designer,
newest first. Put the designer's name in the card heading and their designer
number in the square badge, rather than a generic heading or initial.
Keep rows for PC No., Name, PC Name and Login ID, with Pause/Resume and
Edit visible. Keep password reset behind the three dots. Do not offer a
separate employee-workspace switch: the owner's normal Designer page already
contains the company's Designer work.

**Why:** The user expects many designers and asked to remove the other
material so the list is easy to scan. They clarified that each designer
needs a separate card rather than a row.

On Create Designer, show the next automatic number first, then Designer Name
and an Office / Home work-location choice. The number is separate from the
sign-in ID and runs 1, 2, 3… within each admin account.

**Why:** The user requested this order and said they would specify the rest
later.

**How to apply:** Assign the final number on successful creation, not when
the form opens. Do not guess a location for existing designers or change
their sign-in credentials.

In Create Designer, show the password as the admin types it, with an eye
button to hide it. Do not reveal saved passwords or change sign-in visibility.

**Why:** The admin needs to check the password when creating a designer account.

Use the user's reference pattern for new designer Login IDs: PC number 3
and name Kavita produce `pc3kavita`. Only add a suffix when the base ID is
already taken; show the actual ID on the card. Editing the name must not
change an existing login ID.

**Why:** The user found their original designer account reference and
pointed out that the Login ID was generated automatically.

The admin can delete a mistakenly created designer account only when it is
verified unused and empty. Show the name and Login ID before confirmation;
keep Pause Account as the safe alternative. Old or used accounts remain protected.

**Why:** The user approved deleting only accounts with no papers or files.
Work saved offline cannot be ruled out from cloud data alone.

**How to apply:** Record first sign-in or workspace opening before an
editor can save locally. Check online assets (including pending uploads)
and paper history again on delete. Never delete paper files or reuse a
deleted PC number or login ID.

User Admin → Settings is also the home for separate pages for Profile, Create
Production Account, the app user's plan and bills, storage, and Daily Backup.
Keep Create Designer as its own page there. Storage should show purchased,
used, and remaining GB in a 3D-style circular visual. Daily Backup must let
the user download a copy to their own PC.

**Why:** The user asked for these six separate pages inside their own
software's User Admin Settings.

**How to apply:** Treat the app user's plan and bills as distinct from Replit
billing, and the PC download as distinct from online team synchronization.
Keep the six page buttons in one top bar within Settings, visible across
its pages; the user explicitly rejected the card grid.
The user wants the pages first. Do not invent pricing, quota, or production
account permissions while their business model is undecided.

The Profile page should follow the user's reference: show a compact account
summary with an Edit Profile action; keep the sign-in email locked while
allowing the admin to edit their own contact and billing information.

**Why:** The user provided separate summary and edit-state references and
asked to make billing information editable from the Profile button.

Do not show permanent admin/sharing or sync banners above the editor. The
online workspace should have just one always-visible connection icon in the
bottom bar, with paper sync and recovery controls available on demand.

**Why:** The user marked both top bars for removal and asked for a single
bottom-bar icon to tell whether the software is online or offline.

**How to apply:** Use the user-approved outline cloud: light-to-dark blue,
with a broken base stroke and a slash for offline, not a Wi-Fi glyph. Keep
connection status independent of whether a module is synced. Preserve explicit
ownership selection for unclaimed legacy work and the existing recovery actions.
After that account/workspace choice, the user now requests automatic sync for
all existing and future accounts' authorized, implemented modules.

**Why:** When email-based login was raised, the user clarified, “हम अपने
सॉफ्टवेयर की बात कर रहे हैं.”

**How to apply:** Describe this as the software's own admin/designer account
feature; do not confuse these customer accounts with Replit workspace accounts.

Designers receive the full company yarn catalogue, read-only, for entering
their papers. This replaces the earlier names-only direction. It does not give
designers the Yarn Library workspace or permission to manage prices or stock.

**Why:** The user corrected the explanation with “PURI YARN LYBRARY SHER HOGI”.

**How to apply:** Keep catalogue reading separate from library/stock management.
Do not revert to blank specifications or name-only substitutes for a saved
company library, and never expose another company's catalogue.

The shared designer/admin workspace consists of papers created within this
software and additional files uploaded alongside those papers. Other company
modules synchronize by their own roles, not inside designer snapshots. The designer and their
owning admin should have the same paper and attached files, so the admin does
not have to request the same files again. This is not a backup of arbitrary
computer folders. Synchronization must work in both directions: changes saved
by the admin must reach the designer, and changes saved by the designer must
reach their admin.

**Why:** The user described admins employing many designers and explicitly
requested these controls to prevent costing confusion and maintain their work
under the admin account. They explicitly confirmed that changes should reach
both sides.

**How to apply:** This is an explicit request for a new team-sharing and backup
feature, separate from the earlier identity-only registration work. Preserve
existing local work; do not treat every admin as a global administrator or share
data between unrelated admins.

The company owner must see all authorized staff work directly on the admin's
normal Designer, Yarn Library, Matching Center and Loom Shed pages. Do not
require the owner to open individual Designer workspaces to see company papers.
Staff credentials created in User Admin Settings link staff work to that owner.
The owner can log into the same account from another online computer and see
the same company work. The installed app supports working offline, then
automatically sending changes when connectivity returns.

**Why:** The user explicitly corrected the separate-workspace explanation:
the admin is the owner and must not have to look in different places to see
staff work. This supersedes the earlier interpretation that each Designer's
papers should remain absent from the admin's main Designer page.

**How to apply:** Present company work in its ordinary module pages; preserve
creator attribution, staff permissions and company isolation behind that view.
Retain existing personal and staff records when adapting synchronization, and
never interpret this rule as permission to overwrite or delete existing papers.

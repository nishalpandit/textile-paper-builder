---
name: Team account and synchronization decisions
description: Why designer subaccounts preserve the existing main-account authentication and retain conflicting paper copies
---

Studio designer credentials are separate app-managed subaccounts. Keep the
existing verified main-account login in place; do not require every designer to
complete an independent email signup or replace the main owner's authentication
just to add team access.

**Why:** The user explicitly wants the studio admin to issue an account ID and
password, and corrected the conversation when it moved toward requiring
designer email accounts. Existing main accounts and their local work must keep
working.

**How to apply:** Preserve the distinction between a customer studio owner and
their assigned designers. Provider account-profile metadata must not grant
team permissions.

Keep Designer and other staff logins persistent across app closes until they
sign out; do not apply this change to the Admin's existing login behavior.

**Why:** The user asked that installed-software users remain signed in until
they explicitly log out, while explicitly excluding Admin accounts. They
repeated this after staff still saw credential forms when reopening the app.

**How to apply:** Use persistent, renewing sessions only for Designer and
staff roles. Preserve explicit logout, account disable/password-reset
revocation, and the existing Admin authentication flow.
Remembering a cookie alone is insufficient: staff entering through any sign-in
page must have that session revalidated and open their workspace directly,
without retyping credentials. Do not restore online access from a cached
identity after the server rejects the session.

Treat the installed Windows app and website as one shared workspace: save each
change locally immediately, show authorized users' online edits live, queue
offline edits locally, and safely send/merge them when connectivity returns.
Merge independent edits automatically; preserve both versions and make
same-item conflicts explicit rather than silently overwriting either person's
work. This applies only to modules and records the user's role may access.

**Why:** The user explicitly described multiple users working in the same
Excel-like file at the same time, seeing online changes right away, continuing
to work without internet, and sharing queued work when a connection returns.

**How to apply:** Do not call a manual whole-document snapshot or login-only
wrapper Excel-like live/offline collaboration. Keep a durable local outbox,
automatic reconnect, per-record/cell change delivery, revision recovery,
idempotent retries, and explicit conflicts for concurrent edits to the same
item. Preserve authorized account/workspace boundaries.

Company Loom Shed synchronization is separate from designer-paper sharing.
Keep it company-private and administrator-authorized; extending online sync
does not give designers access to machine layouts or other admin workspaces.

**Why:** The user wants the same Loom Shed on their office and other PCs, while
their role rule remains that each worker sees only their own work area.

**How to apply:** Do not put machine data into the designer-paper sharing
whitelist merely to reuse that sync mechanism.

A missing local document is not an intentional deletion. Also, an online copy
older than the PC last received must not silently replace the PC's work.

**Why:** The installed app is the main offline-capable product. A new PC,
cleared browser cache or reset online history must not erase office machines.

**How to apply:** Distinguish missing data from an explicitly saved empty
document; keep recovery copies and require an explicit choice on uncertain
histories rather than treating an empty or older copy as authoritative.

Validate empty workspaces and unsaved drafts separately from populated, saved
papers, including an idle period after recovery.

**Why:** Ordinary two-way edits worked while recovering an empty workspace
exposed a separate hydration-driven synchronization loop. A populated-paper
test alone did not exercise that state.

**How to apply:** Reload or restore both empty and populated states; verify
that doing nothing produces no repeated revisions and that typed, unarchived
draft content survives.

An open, autosaved Designer paper is not an unsaved modal draft. Receiving
merged updates must preserve this computer's selected paper and edit view,
rather than requiring the user to close the paper. Temporarily protect active
typing and unsaved dialogs, not the entire lifetime of the editor.

**Why:** Blocking all incoming updates while a paper was open prevented the
Designer/Admin experience from behaving like a shared spreadsheet.

**How to apply:** Verify two sessions with the same paper open, including blur
after typing. Merge independent content cells; document modification timestamps
are metadata and must not create false conflicts between independent edits.
Continue to preserve both copies for actual same-cell conflicts.

All existing and future accounts should automatically synchronize their
authorized, implemented company modules. Admin and Designers share the ordinary
company Designer page; separate employee workspaces must not be a required
navigation step. Do not turn this into an unrestricted employee snapshot.

**Why:** The user said all created and future accounts need online sync for
testing, and explicitly selected all implemented modules.

**How to apply:** Retain company/role boundaries and offline-PC recovery.
Determine read/write permissions from the authenticated role, not from whether
the paper workspace is called main: Designers also use the shared main papers
without becoming Admins. Reject obsolete employee-private paper endpoints
rather than silently uploading their snapshots into the shared document.
Account management, profile, stock history and company library must use their
existing online records rather than independent duplicate databases. Do not
invent subscriptions or Production permissions while their business model
remains undecided.

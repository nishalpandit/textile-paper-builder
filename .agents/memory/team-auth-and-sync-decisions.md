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

Two-way paper synchronization must retain recoverable copies on conflicts,
rather than silently selecting the latest writer.

**Why:** The user wants both the admin and designer to edit the same work; either
side can have changes that have not yet reached the other computer.

**How to apply:** Keep explicit conflict handling and version recovery when
changing synchronization, including account switches and interrupted uploads.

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

All existing and future accounts should automatically synchronize their
authorized, implemented modules after their local workspace ownership is
chosen. Do not turn this into an unrestricted company-wide employee snapshot.

**Why:** The user said all created and future accounts need online sync for
testing, and explicitly selected all implemented modules.

**How to apply:** Retain company/role boundaries and offline-PC recovery.
Account management, profile, stock history and company library must use their
existing online records rather than independent duplicate databases. Do not
invent subscriptions or Production permissions while their business model
remains undecided.

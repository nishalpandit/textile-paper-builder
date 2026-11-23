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

Validate empty workspaces and unsaved drafts separately from populated, saved
papers, including an idle period after recovery.

**Why:** Ordinary two-way edits worked while recovering an empty workspace
exposed a separate hydration-driven synchronization loop. A populated-paper
test alone did not exercise that state.

**How to apply:** Reload or restore both empty and populated states; verify
that doing nothing produces no repeated revisions and that typed, unarchived
draft content survives.

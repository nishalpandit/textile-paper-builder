---
name: Admin-managed designer accounts
description: Product requirements for designer credentials, shared yarn names and backups to the owning admin
---

An admin user manages multiple designers working for them. In account settings,
that admin creates each designer's account ID/name and password and grants access.
Designers use their own assigned credentials, not the admin's login.

Only yarn names from that admin's yarn library should be shared with their
designers, not the rest of the library's costing data.

Designers' work files should automatically sync as backups into their owning
admin user's account so the admin does not have to ask them for the same files
again. The exact files/folders covered require clarification before implementation.

**Why:** The user described admins employing many designers and explicitly
requested these controls to prevent costing confusion and maintain their work
under the admin account.

**How to apply:** This is an explicit request for a new team-sharing and backup
feature, separate from the earlier identity-only registration work. Preserve
existing local work; do not treat every admin as a global administrator or share
data between unrelated admins.

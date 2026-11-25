---
name: OpenAPI generation naming collision
description: A generator collision encountered when an operation combined workspace path and paper query parameters
---

The workspace's OpenAPI generator can emit a colliding Params name when the same
operation has both path and query parameters; its Zod barrel then fails with
TS2308 even though generation itself appeared to succeed.

**Why:** This occurred when adding a paper filter to an attachment-list endpoint
that already had a workspace path parameter. The attachment list currently
scopes authorization to the workspace and filters paper metadata in the client.

**How to apply:** When adding server-side filtering, inspect both generated
validation exports and generated type exports. Fix naming in the contract or
generator configuration, never by hand-editing generated files.

For a calendar-only business date, preserve the `YYYY-MM-DD` string through
validation instead of assuming OpenAPI `format: date` stays a string.

**Why:** This generator's Zod output coerces that format into a JavaScript Date,
which hides invalid-date normalization and risks timezone shifts in purchase
records.

**How to apply:** Use a string pattern plus strict calendar-date validation
when the field is a date without a time or timezone.

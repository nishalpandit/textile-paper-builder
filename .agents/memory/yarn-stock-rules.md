---
name: Yarn purchases and stock
description: User's agreed kilogram inventory workflow and the deferred yarn-use rule
---

Track yarn purchases, usage and available stock in kilograms. Yarn Managers
record purchases; a new purchase of the same yarn is a separate entry that adds
to its stock, not a replacement total.

Each yarn must have its own Yarn History button showing its entries.
Do not implement automatic consumption or manual usage entry yet; the user
will decide how yarn is used in a later step.

**Why:** The user explicitly chose a history for each added entry of the same
yarn and said the usage mechanism would be discussed later.

**How to apply:** Keep purchased totals derived from entries and leave Used at
zero until the user specifies consumption. Preserve purchase history when
changing the catalogue, resetting sample content, or managing staff accounts.

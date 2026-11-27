---
name: Online main account scope
description: User-selected shared online identity and the boundary with local paper storage
---

The user chose an online main account: register once, then use the same account
on other computers. Registration and the first login require internet.
Automatic paper synchronization is a separate feature, not part of adding
registration and login.

**Why:** The user explicitly confirmed this option after being asked whether
accounts should be online or limited to one computer.

**How to apply:** Preserve local paper data when adding authentication. Do not
claim account portability means paper sync, cloud backup or data recovery.
Do not silently assign existing papers to whichever account signs in first;
existing installations contain valuable user work.

For web login, never block on a local-workspace selection page. Open a new
account-scoped workspace directly, and leave unowned legacy browser papers
untouched instead of attaching or uploading them. Keep any installer-specific
local-workspace choice separate from the website flow.

**Why:** The user explicitly said this page must not appear on the website and
that workspace separation should be their choice for the installed software.

**How to apply:** Default web login to the account's online workspace. Do not
delete, migrate, or sync old local keys unless the user explicitly requests it.

Registration must go from Get Started to Terms & Conditions, then Continue
to the Create your account form. Collect full name, email, phone, company /
designer, optional GST number, billing address, city, state, pincode and country.
Provide Other/manual entry for state and country. Require an 8+ character
password with letters and numbers, matching confirmation, and explicit
agreement to both Terms & Conditions and Privacy Policy.

**Why:** The user supplied this registration sequence and field list for the
online main account.

**How to apply:** Keep this information associated with the online identity;
it does not change the separate local-paper storage and sync boundary above.

Treat the registration full name and business/contact information as
application-profile data, not native authentication requirements.

**Why:** This managed identity tenant rejected native first/last-name signup
parameters because those fields were disabled. The requested full-name field
must still work without changing the tenant's login configuration.

**How to apply:** Use the app profile name consistently in web and desktop
account displays, retain native-name support for older accounts, and never use
self-editable profile metadata for roles, permissions or verified-phone claims.

The requested verification experience is a choice between email and WhatsApp,
with the code sent through the selected channel.

**Why:** The user explicitly requested a WhatsApp-or-email code option on
the Verify step.

**How to apply:** Do not silently replace WhatsApp with SMS or require both
channels. Offer WhatsApp only with real delivery and server-side code verification;
phone ownership must not be treated as proof of email ownership.

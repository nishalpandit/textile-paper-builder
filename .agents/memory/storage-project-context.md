---
name: Object Storage project context
description: Sidecar credentials support bucket objects but cannot discover the owning Google Cloud project
---

Do not assume Google Cloud project discovery works with the Replit Object
Storage sidecar identity. Bucket object uploads can succeed while subsequent
metadata reads/downloads fail because the Google SDK cannot discover a project.

**Why:** The sidecar credential supports the configured bucket's objects but
does not grant bucket-metadata access. An SDK discovery context is needed for
the bucket-scoped calls; that context label is not the bucket's real owning
Google Cloud project ID.

**How to apply:** Preserve the canonical sidecar credential wiring and use the
configured private bucket/object paths. Do not treat the SDK context label as a
real project for creating Google Cloud resources, requesting project metadata,
or adding unrelated Google Cloud services.

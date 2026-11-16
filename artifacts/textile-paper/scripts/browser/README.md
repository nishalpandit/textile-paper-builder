# Fill guide browser regression checks

These tests use the real sheet UI, not a mocked FillGuide component. They
complement `scripts/check-fill-guide.mjs`; they do not reimplement its pure
step-order or removed-target tests.

## Run

1. Start the existing `artifacts/textile-paper: web` workflow.
2. Install Chromium once if Playwright's browser is not already available:
   `pnpm --filter @workspace/textile-paper exec playwright install chromium`
3. From the workspace root:

   ```sh
   pnpm --filter @workspace/textile-paper run check:fill-guide
   FILL_GUIDE_BASE_URL="https://$REPLIT_DEV_DOMAIN/" \
     pnpm --filter @workspace/textile-paper run test:fill-guide
   ```

`FILL_GUIDE_BASE_URL` must point to the running Textile Paper app, including
its trailing-slash base path if it is not mounted at `/`. For local development,
use the URL of your running server instead. The suite does not start a second
server or modify any workflow.

On environments with a system-provided Chromium rather than Playwright's
download, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its executable path.
Do not use a persistent browser profile or provide a user's storage state.

## Isolation and failures

Playwright creates a fresh non-persistent browser context with empty cookies
and storage for **every test**, and disposes of it afterwards. Tests edit only
their own localStorage; reloads within a test intentionally retain those edits
to check persistence. They never clear, import, export, or access the user's
browser storage, Yarn Library, or database. No fixture sheet is injected.

Assertions wait for focus, title, description and a single highlighted target;
there are no fixed sleeps or pixel snapshots. Chromium runs one worker with
reduced motion and no automatic retries so focus regressions are not hidden.
Failure screenshots and traces go to the already ignored
`generated-artifacts/fill-guide-browser/` directory at the workspace root.

Coverage:
- Initial Design No. focus/highlight; Enter, Shift+Enter, Next, Back and Skip.
- Warp/Weft insertion retaining the same target and edited yarn.
- Targeted middle/last Warp and Weft deletion, including stable row identity
  after renumbering, and deletion of a row preceding the current target.
- Close and Escape cleanup; ordinary sheet Enter, Shift+Enter and arrow keys.
- Close/reload/reopen preserving edits and the closed preference.
- Cancel Reset hiding then restoring the guide without resetting edited data.

All test code and the Playwright dependency stay outside the app's runtime
imports. No production paper styles, calculations, or layout are changed.

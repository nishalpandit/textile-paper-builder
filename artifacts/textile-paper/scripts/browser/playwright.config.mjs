import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// Use the existing server; never start a second artifact workflow.
const baseURL = process.env.FILL_GUIDE_BASE_URL;
if (!baseURL || !/^https?:\/\//.test(baseURL)) {
  throw new Error('Set FILL_GUIDE_BASE_URL to the running Textile Paper preview URL (including its base path). See scripts/browser/README.md.');
}

export default defineConfig({
  testDir: fileURLToPath(new URL('.', import.meta.url)),
  testMatch: 'fill-guide.spec.mjs',
  outputDir: fileURLToPath(new URL('../../../../generated-artifacts/fill-guide-browser/', import.meta.url)),
  reporter: 'list',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  use: {
    baseURL: baseURL.endsWith('/') ? baseURL : `${baseURL}/`,
    browserName: 'chromium',
    headless: true,
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
    // Every test gets a new non-persistent context. Never load a user's profile
    // or storageState, and never export the test sheet into their browser.
    storageState: { cookies: [], origins: [] },
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {},
  },
});

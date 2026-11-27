import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = new URL('../', import.meta.url).pathname;
await build({
  stdin: { contents: "export * from './src/app-update-notice';", resolveDir: root, loader: 'ts' },
  outfile: `${root}.cache/app-update-notice-tests.cjs`, bundle: true, platform: 'node', format: 'cjs',
});
const stored = new Map();
globalThis.localStorage = {
  getItem: key => stored.get(key) ?? null,
  setItem: (key, value) => stored.set(key, value),
};
const { hasNewAppBuild } = require(`${root}.cache/app-update-notice-tests.cjs`);
assert.equal(hasNewAppBuild('build-1', false), false, 'A first install should not show an update notice.');
assert.equal(hasNewAppBuild('build-1', false), false, 'Opening the same version should not show another notice.');
assert.equal(hasNewAppBuild('build-2', false), true, 'A newly published build should show one notice.');
assert.equal(hasNewAppBuild('build-2', false), false, 'The same build should not repeatedly show the notice.');
stored.clear();
assert.equal(hasNewAppBuild('first-published-notice', true), true, 'Existing installs without a version marker should see this first update notice.');
stored.clear();
assert.equal(hasNewAppBuild('first-install', false), false, 'A fresh install should not be told it was updated.');
console.log('PASS: app update message appears once after a build change and not on first install.');

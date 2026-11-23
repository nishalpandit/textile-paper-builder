import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/account-storage-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/account-storage.ts')], outfile,
  platform: 'node', bundle: true, format: 'cjs',
});
const values = new Map([
  ['loom-paper-designs-v1', 'original papers'],
  ['clerk-test-key', 'auth credential not owned by editor'],
]);
globalThis.localStorage = {
  getItem: key => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, String(value)),
  removeItem: key => values.delete(key),
  key: index => [...values.keys()][index] ?? null,
  get length() { return values.size; },
};
const store = require(outfile);
assert.equal(store.canClaimLegacyWorkspace(), true);
assert.equal(store.getAccountWorkspaceChoice('a'), null);
assert.throws(() => store.activateAccountWorkspace('a'), /Choose/);
store.selectAccountWorkspace('a', 'private');
store.activateAccountWorkspace('a');
assert.equal(store.accountStorage.getItem('loom-paper-designs-v1'), null);
store.accountStorage.setItem('loom-paper-designs-v1', 'A papers');
store.selectAccountWorkspace('b', 'private');
store.activateAccountWorkspace('b');
assert.equal(store.accountStorage.getItem('loom-paper-designs-v1'), null);
store.accountStorage.setItem('loom-paper-designs-v1', 'B papers');
assert.equal(values.get('loom-paper-designs-v1'), 'original papers');
store.activateAccountWorkspace('a');
assert.equal(store.accountStorage.getItem('loom-paper-designs-v1'), 'A papers');
assert.equal(store.accountStorage.length, 1);
store.accountStorage.clear();
assert.equal(values.get('loom-paper-designs-v1'), 'original papers');
assert.equal(values.get('clerk-test-key'), 'auth credential not owned by editor');
store.activateAccountWorkspace('b');
assert.equal(store.accountStorage.getItem('loom-paper-designs-v1'), 'B papers');
store.selectAccountWorkspace('legacy-owner', 'legacy');
store.activateAccountWorkspace('legacy-owner');
assert.equal(store.accountStorage.getItem('loom-paper-designs-v1'), 'original papers');
assert.throws(() => store.selectAccountWorkspace('intruder', 'legacy'), /another account/);
assert.equal(store.canClaimLegacyWorkspace(), false);
assert.equal(values.get('loom-paper-designs-v1'), 'original papers');
store.useNativeWorkspace();
assert.equal(store.accountStorage.getItem('loom-paper-designs-v1'), 'original papers');
values.set('textile-main-account-workspaces-v1', '{broken');
assert.throws(() => store.getAccountWorkspaceChoice('a'));
assert.equal(values.get('loom-paper-designs-v1'), 'original papers');
console.log('PASS: account-isolated editor storage, explicit legacy ownership, untouched original papers and auth credentials, safe reset, re-login persistence, native compatibility, corrupt-metadata protection.');

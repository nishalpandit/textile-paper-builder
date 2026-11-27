import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = new URL('../', import.meta.url).pathname;
await build({
  stdin: { contents: "export * from './src/account/offline-identity';", resolveDir: root, loader: 'ts' },
  outfile: `${root}.cache/offline-identity-tests.cjs`, bundle: true, platform: 'node', format: 'cjs',
});
const saved = new Map();
globalThis.localStorage = {
  setItem: (key, value) => saved.set(key, value),
  getItem: key => saved.get(key) ?? null,
  removeItem: key => saved.delete(key),
};
const { clearOfflineTeamIdentity, readOfflineTeamIdentity, saveOfflineTeamIdentity } = require(`${root}.cache/offline-identity-tests.cjs`);
const admin = { id: 'owner-1', ownerId: 'owner-1', workspaceId: 'main', name: 'Admin', role: 'admin', email: 'admin@example.test' };
const designer = { id: 'designer-1', ownerId: 'owner-1', workspaceId: 'designer-1', name: 'Designer', role: 'designer' };
saveOfflineTeamIdentity(admin);
assert.deepEqual(readOfflineTeamIdentity(), admin);
saveOfflineTeamIdentity(designer);
assert.deepEqual(readOfflineTeamIdentity(), designer, 'The latest verified account is the local offline workspace.');
saved.set('textile-offline-team-identity-v1', JSON.stringify({ ...admin, ownerId: 'other-owner' }));
assert.equal(readOfflineTeamIdentity(), null, 'An invalid owner/workspace pairing must not be accepted.');
saved.set('textile-offline-team-identity-v1', JSON.stringify({ ...designer, workspaceId: 'main' }));
assert.equal(readOfflineTeamIdentity(), null, 'A designer cache cannot claim the main account workspace.');
saveOfflineTeamIdentity(admin);
clearOfflineTeamIdentity();
assert.equal(readOfflineTeamIdentity(), null);
console.log('PASS: offline identity cache is scoped by verified role/workspace; logout clears only the cached identity.');

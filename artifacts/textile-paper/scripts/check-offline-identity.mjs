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
const designer = { id: 'designer-1', ownerId: 'owner-1', workspaceId: 'main', name: 'Designer', role: 'designer' };
saveOfflineTeamIdentity(admin);
assert.deepEqual(readOfflineTeamIdentity(), admin);
saveOfflineTeamIdentity(designer);
assert.deepEqual(readOfflineTeamIdentity(), designer, 'The latest verified account is the local offline workspace.');
saved.set('textile-offline-team-identity-v1', JSON.stringify({ ...admin, ownerId: 'other-owner' }));
assert.equal(readOfflineTeamIdentity(), null, 'An invalid owner/workspace pairing must not be accepted.');
saved.set('textile-offline-team-identity-v1', JSON.stringify({ ...designer, workspaceId: designer.id }));
assert.equal(readOfflineTeamIdentity(), null, 'An obsolete private designer cache cannot write into the new shared company workspace.');
for (const [role, workspaceId] of [['matching_manager', 'matching'], ['loom_manager', 'loom-shed'], ['yarn_manager', 'yarn-library']]) {
  const staff = { id: `${role}-1`, ownerId: 'owner-1', workspaceId, name: 'Staff', role };
  saveOfflineTeamIdentity(staff);
  assert.deepEqual(readOfflineTeamIdentity(), staff);
  saved.set('textile-offline-team-identity-v1', JSON.stringify({ ...staff, workspaceId: 'main' }));
  assert.equal(readOfflineTeamIdentity(), null, 'Module staff must not enter Designer through the offline cache.');
}
saveOfflineTeamIdentity(admin);
clearOfflineTeamIdentity();
assert.equal(readOfflineTeamIdentity(), null);
console.log('PASS: offline identity cache is scoped by verified role/workspace; logout clears only the cached identity.');

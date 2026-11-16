import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/beam-file-cleanup-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/beam-file-cleanup.ts')], outfile,
  bundle: true, platform: 'node', format: 'cjs', external: ['react'],
  define: { 'import.meta.env.BASE_URL': '"/"', 'import.meta.env.VITE_DESKTOP_MODE': '"false"' },
});
const { cleanupBeamFiles } = require(outfile);
let deleted = [];
let authCalls = 0;
const records = {
  first: { records: [{ paperId: 'paper-1', ownerIds: ['owner'] }], error: null },
  second: { records: [{ paperId: 'paper-2', ownerIds: ['owner'] }], error: null },
  empty: { records: [], error: null },
};
const api = {
  readOwners: tabId => records[tabId],
  getUser: async () => { authCalls++; return { id: 'owner' }; },
  deletePaperFiles: async paperId => { deleted.push(paperId); },
};
assert.equal((await cleanupBeamFiles(['empty'], api)).error, null);
assert.equal(authCalls, 0, 'empty beams do not require login');
assert.equal((await cleanupBeamFiles(['first', 'second'], api)).error, null);
assert.deepEqual(deleted, ['paper-1', 'paper-2'], 'all owned paper attachments across page sets are cleaned');
deleted = [];
const mismatch = await cleanupBeamFiles(['first', 'second'], { ...api, getUser: async () => ({ id: 'other-owner' }) });
assert.match(mismatch.error, /Sign in with the account/);
assert.deepEqual(deleted, [], 'owner mismatch prevents every deletion');
const corrupt = await cleanupBeamFiles(['first', 'second'], {
  ...api, readOwners: id => id === 'second' ? { records: [], error: 'Invalid archive.' } : records[id],
});
assert.match(corrupt.error, /Invalid archive/);
assert.deepEqual(deleted, [], 'all archives are checked before the first file request');
const partial = await cleanupBeamFiles(['first', 'second'], {
  ...api, deletePaperFiles: async id => { if (id === 'paper-2') throw new Error('Unavailable'); deleted.push(id); },
});
assert.equal(partial.removedFileGroups, 1);
assert.match(partial.error, /Some attached files were deleted/);
deleted = [];
await cleanupBeamFiles(['first', 'first'], api);
assert.deepEqual(deleted, ['paper-1'], 'duplicate attachment groups are requested only once');
console.log('PASS: whole-beam file cleanup preflight, account ownership, empty beams, all-page cleanup, partial failure reporting and deduplication.');

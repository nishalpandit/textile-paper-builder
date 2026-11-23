import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/offline-profile-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/design-files-client.ts')],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  define: {
    'import.meta.env.BASE_URL': '"/"',
    'import.meta.env.VITE_DESKTOP_MODE': '"true"',
  },
});

const values = new Map();
globalThis.localStorage = {
  getItem: key => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
  removeItem: key => values.delete(key),
};
globalThis.fetch = () => { throw new Error('Offline profiles must not make network requests'); };
const client = require(outfile);
assert.equal(await client.getDesignFileUser(), null);
await assert.rejects(client.createLocalDesignFileUser(' '), /between 2 and 80/);
const first = await client.createLocalDesignFileUser('  Test Designer  ');
assert.equal(first.name, 'Test Designer');
assert.deepEqual(await client.getDesignFileUser(), first);
await client.logoutDesignFileUser();
assert.equal(await client.getDesignFileUser(), null);
const next = await client.createLocalDesignFileUser('Renamed Designer');
assert.equal(next.id, first.id, 'local attachment owner must survive sign-out and profile rename');
console.log('PASS: offline profile validation, persistence, sign-out and stable local attachment ownership without network requests.');

const webfile = path.join(root, '.cache/main-account-file-session-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/design-files-client.ts')], outfile: webfile,
  bundle: true, platform: 'node', format: 'cjs',
  define: { 'import.meta.env.BASE_URL': '"/"', 'import.meta.env.VITE_DESKTOP_MODE': '"false"' },
});
const webClient = require(webfile);
let loggedOut = false;
webClient.connectDesignFileMainAccount({
  getUser: async () => ({ id: 'main-account-test', name: 'Main Designer' }),
  logout: async () => { loggedOut = true; },
});
assert.deepEqual(await webClient.getDesignFileUser(), { id: 'main-account-test', name: 'Main Designer' });
await webClient.logoutDesignFileUser();
assert.equal(loggedOut, true);
assert.equal(localStorage.getItem('loom-paper-designs-v1'), null);
webClient.connectDesignFileMainAccount(null);
console.log('PASS: design-file account controls reuse main login/logout without obsolete auth endpoints or extra local profiles.');

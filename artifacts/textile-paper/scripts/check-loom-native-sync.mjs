import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import crypto from 'node:crypto';
const filename = new URL('../electron/desktop-account.cjs', import.meta.url);
const origin = 'https://accounts.example.test';
const session = {
  user: { id: 'test-owner', name: 'Test owner', email: 'test@example.test' },
  token: 'fake-test-proof', serviceUrl: origin, expiresAt: Date.now() + 3600000, offlineUntil: Date.now() + 3600000,
};
const files = new Map([
  ['/test/electron/online-config.json', JSON.stringify({ accountUrl: origin })],
  ['/test/user/online-account.bin', Buffer.from(JSON.stringify(session))],
]);
const fs = {
  existsSync: key => files.has(key), readFileSync: key => files.get(key),
  mkdirSync() {}, writeFileSync: (key, value) => files.set(key, value),
  renameSync: (a, b) => { files.set(b, files.get(a)); files.delete(a); },
  rmSync: key => files.delete(key),
};
const requests = [];
let offline = false, conflict = false;
const context = {
  module: { exports: {} }, __dirname: '/test/electron', Buffer, URL, AbortSignal, setTimeout, clearTimeout, Date,
  fetch: async (url, options) => {
    requests.push({ url, options });
    if (offline) throw new TypeError('Offline');
    if (url.endsWith('/session')) return { ok: true, json: async () => session };
    if (conflict) return { ok: false, status: 409, json: async () => ({ error: 'A newer copy exists', code: 'LOOM_REVISION_CONFLICT' }) };
    return { ok: true, json: async () => ({ revision: 1, content: '{"version":1,"rows":[]}', updatedAt: null }) };
  },
  require: name => {
    if (name === 'electron') return { app: { getPath: () => '/test/user' }, safeStorage: {
      isEncryptionAvailable: () => true, encryptString: str => Buffer.from(str), decryptString: bytes => bytes.toString(),
    }, shell: {}, dialog: {} };
    return ({ 'node:fs': fs, 'node:path': path, 'node:crypto': crypto, 'node:http': {} })[name];
  },
};
vm.runInNewContext(readFileSync(filename, 'utf8'), context, { filename: filename.pathname });
const accounts = context.module.exports;
assert.equal((await accounts.loomShedRequest('GET')).status, 401);
assert.equal(requests.length, 0, 'No sync without a verified local session');
assert.ok(await accounts.restore());
assert.equal(accounts.publicState().user.id, 'test-owner');
assert.equal(accounts.publicState().token, undefined, 'Renderer never receives the private desktop proof');
let result = await accounts.loomShedRequest('GET');
assert.equal(result.copy.revision, 1);
assert.equal(requests.at(-1).url, `${origin}/api/desktop/loom-shed`);
assert.equal(requests.at(-1).options.headers.Authorization, 'Bearer fake-test-proof');
assert.equal(requests.at(-1).options.redirect, 'error');
assert.equal(result.token, undefined);
result = await accounts.loomShedRequest('PUT', { content: '{"version":1,"rows":[]}', expectedRevision: 1, url: 'https://wrong.example.test' });
assert.equal(result.copy.revision, 1);
assert.equal(requests.at(-1).url, `${origin}/api/desktop/loom-shed`, 'Renderer cannot choose an arbitrary network destination');
assert.equal(JSON.parse(requests.at(-1).options.body).url, undefined);
const count = requests.length;
for (const [method, data] of [['PATCH'], ['PUT', { content: 'x', expectedRevision: -1 }],
  ['PUT', { content: 'x'.repeat(4000001), expectedRevision: 0 }]]) {
  assert.equal((await accounts.loomShedRequest(method, data)).status, 400);
}
assert.equal(requests.length, count);
result = await accounts.companyModuleRequest('matching', 'GET');
assert.ok(result.copy);
assert.ok(requests.at(-1).url.endsWith('/api/desktop/modules/matching'));
const moduleRequests = requests.length;
assert.equal((await accounts.companyModuleRequest('https://example.com', 'GET')).status, 400);
assert.equal((await accounts.companyModuleRequest('costing', 'DELETE')).status, 400);
assert.equal((await accounts.companyModuleRequest('costing', 'PUT', { content: 'x'.repeat(4000001), expectedRevision: 0 })).status, 400);
assert.equal(requests.length, moduleRequests, 'Module bridge cannot request arbitrary hosts or unbounded data');
conflict = true;
result = await accounts.loomShedRequest('PUT', { content: '{}', expectedRevision: 1 });
assert.equal(result.status, 409);
assert.equal(result.code, 'LOOM_REVISION_CONFLICT');
conflict = false; offline = true;
assert.equal((await accounts.loomShedRequest('GET')).status, 0);
accounts.logout();
assert.equal((await accounts.loomShedRequest('GET')).status, 401);
assert.equal((await accounts.companyModuleRequest('matching', 'GET')).status, 401);
console.log('PASS: native sync uses the existing encrypted-session path, fixed HTTPS endpoint, private bearer proof, bounded requests, conflict/offline handling and sign-out gate (mocked Electron; not a Windows installation test).');

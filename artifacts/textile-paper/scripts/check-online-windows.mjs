import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';

const source = readFileSync(new URL('../electron/online-main.cjs', import.meta.url), 'utf8');
const origin = 'https://example.com';
let window;
let failNetwork = false;
const external = [];
const paths = {};
const app = Object.assign(new EventEmitter(), {
  setName() {}, setPath(key, value) { paths[key] = value; },
  getPath: () => '/test/appdata', requestSingleInstanceLock: () => true,
  whenReady: async () => {}, setAppUserModelId() {}, quit() {},
});
class FakeWindow extends EventEmitter {
  constructor(options) {
    super(); this.options = options; this.url = '';
    this.webContents = Object.assign(new EventEmitter(), {
      setWindowOpenHandler(handler) { this.openHandler = handler; },
      getURL: () => this.url,
    });
    window = this;
  }
  isDestroyed() { return false; }
  async loadURL(url) { if (failNetwork) throw new Error('offline'); this.url = url; }
  async loadFile(file) { this.url = `file://${file}`; }
}
const permissions = {};
const module = { exports: {} };
const customRequire = name => {
  if (name === 'electron') return {
    app, BrowserWindow: FakeWindow,
    shell: { openExternal: async url => { external.push(url); } },
    dialog: { showErrorBox() { throw new Error('Unexpected launch error'); } },
    session: { defaultSession: {
      setPermissionRequestHandler(handler) { permissions.request = handler; },
      setPermissionCheckHandler(handler) { permissions.check = handler; },
    } },
  };
  if (name === 'node:path') return path;
  if (name === 'node:fs') return { readFileSync: () => JSON.stringify({ accountUrl: origin }) };
  throw new Error(`Unexpected dependency: ${name}`);
};
vm.runInNewContext(source, { require: customRequire, module, URL, __dirname: '/test/app' });
const { publishedOrigin, sameOrigin, launch } = module.exports;
for (const bad of ['http://example.com', 'https://test.replit.dev', 'https://example.com/path',
  'https://user:password@example.com', 'https://example.com/?token=x', 'https://localhost',
  'https://127.0.0.1', 'https://example.com/#x']) {
  assert.throws(() => publishedOrigin(bad), undefined, bad);
}
assert.equal(publishedOrigin(origin), origin);
assert.equal(sameOrigin('https://example.com/workspace', origin), true);
assert.equal(sameOrigin('https://example.com.evil.test', origin), false);
await launch();
assert.equal(window.url, `${origin}/sign-in`);
assert.equal(paths.userData, '/test/appdata/Textile Paper Builder Online');
assert.equal(window.options.webPreferences.nodeIntegration, false);
assert.equal(window.options.webPreferences.contextIsolation, true);
assert.equal(window.options.webPreferences.sandbox, true);
assert.equal(window.options.webPreferences.webSecurity, true);
assert.equal(window.options.webPreferences.webviewTag, false);
assert.equal(window.options.webPreferences.preload, undefined);
assert.equal(permissions.check(), false);
let permission;
permissions.request(null, 'media', value => { permission = value; });
assert.equal(permission, false);
let prevented = false;
window.webContents.emit('will-attach-webview', { preventDefault() { prevented = true; } });
assert.equal(prevented, true);
for (const target of ['file:///secrets', 'javascript:alert(1)', 'http://example.com', 'https://outside.test']) {
  prevented = false;
  window.webContents.emit('will-navigate', { preventDefault() { prevented = true; } }, target);
  assert.equal(prevented, true);
}
assert.deepEqual(external, ['https://outside.test']);
assert.equal(window.webContents.openHandler({ url: 'file:///secrets' }).action, 'deny');
assert.equal(window.webContents.openHandler({ url: `${origin}/workspace` }).action, 'deny');
await new Promise(resolve => setImmediate(resolve));
assert.equal(window.url, `${origin}/workspace`);
// Opening the app without connectivity must show an explicit failure, not an old
// editor that appears to be synced.
failNetwork = true;
window.emit('closed');
app.emit('activate');
await new Promise(resolve => setImmediate(resolve));
assert.equal(window.url, 'file:///test/app/online-offline.html');
failNetwork = false;
window.webContents.emit('will-navigate', { preventDefault() {} }, `${origin}/sign-in`);
await new Promise(resolve => setImmediate(resolve));
assert.equal(window.url, `${origin}/sign-in`);
const installer = readFileSync(new URL('../electron/online-installer.nsi', import.meta.url), 'utf8');
assert.match(installer, /AtLeastWin10/);
assert.match(installer, /RunningX64/);
assert.doesNotMatch(installer, /RMDir[^\n]*APPDATA/);
console.log('PASS: HTTPS configuration, sandbox, remote-content isolation, navigation, offline retry, separate data, Windows 10/x64 installer guards. Mock Electron only; not a real Windows installation test.');

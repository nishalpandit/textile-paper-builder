import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = new URL('../', import.meta.url).pathname;
await build({
  stdin: { contents: `
export * from './src/company-sync/module-document';
export * from './src/loom-shed/loom-sync-engine';
export * from './src/sync-drafts';
export { validateCompanyModule, companyModuleKey } from '../api-server/src/lib/company-module-content';
`, resolveDir: root, loader: 'ts' },
  outfile: `${root}.cache/company-sync-tests.cjs`, bundle: true, platform: 'node', format: 'cjs',
  define: { 'import.meta.env.BASE_URL': '"/"', 'import.meta.env.VITE_DESKTOP_MODE': '"false"' },
});
const m = require(`${root}.cache/company-sync-tests.cjs`);
globalThis.document = {
  querySelectorAll: () => [],
  activeElement: { matches: () => true, value: '', isContentEditable: false },
};
assert.equal(m.canReceiveModule('yarn-library'), true, 'A focused empty field must not hold incoming yarn updates');
document.activeElement.value = 'UNSAVED';
assert.equal(m.canReceiveModule('yarn-library'), false, 'Text being typed is protected immediately');
document.activeElement.value = '';
m.setSyncDraftOpen('yarn-editor', true);
assert.equal(m.canReceiveModule('yarn-library'), false, 'An open Edit form stays protected even with an empty focused field');
m.setSyncDraftOpen('yarn-editor', false);
assert.equal(m.canReceiveModule('papers'), false, 'Other module inputs retain their stricter editing guard');
delete globalThis.document;
for (const moduleId of ['matching', 'costing']) {
  for (const key of [
    'loom-matching-workspace-beams-v1', 'loom-matching-center-v1',
    'loom-matching:loom-paper-designs-v1:matching-main',
    'loom-matching:loom-paper-choices-v2:matching-123',
    'loom-matching:loom-paper-quality-names-v1:matching-main',
    'loom-matching:loom-sheet-v2:matching-main',
    'loom-sales-global-pick-default-v1', 'loom-sales-global-gst-default-v1', 'loom-sales-metres-v1',
    'loom-paper-designs-v1', 'loom-yarn-library-v1', 'loom-shed-v1', 'textile-designer-session',
    'loom-matching:loom-paper-designs-v1:main', '__proto__',
  ]) assert.equal(m.moduleKey(moduleId, key), m.companyModuleKey(moduleId, key), `${moduleId}: matching boundary for ${key}`);
}
const value = n => m.canonicalModule('costing', JSON.stringify({
  version: 1, values: { 'loom-sales-global-pick-default-v1': JSON.stringify({ rate: String(n) }) },
}));
assert.throws(() => m.canonicalModule('costing', JSON.stringify({ version: 1, values: { 'loom-paper-designs-v1': '{}' } })));
assert.throws(() => m.validateCompanyModule('matching', JSON.stringify({ version: 1, values: { 'loom-matching-center-v1': JSON.stringify({ image: 'data:image/jpeg;base64,FAKE' }) } })));
const data = new Map([['loom-sales-global-pick-default-v1', '{"rate":"1"}'], ['loom-paper-designs-v1', '{"untouched":true}']]);
const bound = { keys: () => [...data.keys()], getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k), isCurrent: () => true };
const scoped = m.moduleStorage('costing', bound);
scoped.setItem('costing', value(2));
assert.equal(data.get('loom-paper-designs-v1'), '{"untouched":true}', 'A company module never replaces Designer papers');
assert.equal(scoped.getItem(), value(2));
const server = {
  head: { revision: 0, content: null, updatedAt: null }, writes: 0, offline: false,
  async get() { if (this.offline) throw Object.assign(new Error('Offline'), { status: 0 }); return structuredClone(this.head); },
  async put(content, expectedRevision) {
    if (this.offline) throw Object.assign(new Error('Offline'), { status: 0 });
    if (expectedRevision !== this.head.revision) throw Object.assign(new Error('Conflict'), { code: 'LOOM_REVISION_CONFLICT' });
    m.validateCompanyModule('costing', content);
    this.writes++; this.head = { revision: this.head.revision + 1, content, updatedAt: new Date().toISOString() };
    return structuredClone(this.head);
  },
};
function pc(raw = null) {
  const state = { raw, meta: null, view: null, draft: false, alive: true };
  const create = () => new m.OfflineDocumentSyncEngine({
    document: { key: 'costing', empty: m.emptyModule, label: 'Costing', canonical: raw => m.canonicalModule('costing', raw), count: m.moduleCount },
    storage: { getItem: () => state.raw, setItem: (_key, v) => { state.raw = v; } },
    store: { read: async () => structuredClone(state.meta), write: async v => { state.meta = structuredClone(v); } },
    get: () => server.get(), put: (raw, rev) => server.put(raw, rev),
    isCurrent: () => state.alive, canApply: () => !state.draft,
    onApply: () => {}, onView: v => { state.view = v; },
  });
  state.engine = create();
  state.reopen = () => { state.engine.stop(); state.engine = create(); };
  return state;
}
const emptyPC = pc(); await emptyPC.engine.run();
assert.equal(server.writes, 0, 'An empty new PC cannot erase office data');
const office = pc(value(10)); await office.engine.run(); await emptyPC.engine.run();
assert.equal(emptyPC.raw, value(10));
const revision = server.head.revision;
await office.engine.run(); await emptyPC.engine.run();
assert.equal(server.head.revision, revision, 'Idle polling cannot make revisions');
server.offline = true; emptyPC.raw = value(11); emptyPC.reopen(); await emptyPC.engine.run();
assert.equal(emptyPC.view.status, 'offline'); assert.equal(emptyPC.raw, value(11));
server.offline = false; await emptyPC.engine.run(); await office.engine.run();
assert.equal(office.raw, value(11));
office.raw = value(12); emptyPC.raw = value(13);
await office.engine.run(); await emptyPC.engine.run();
assert.equal(emptyPC.view.status, 'conflict'); assert.equal(emptyPC.raw, value(13));
await emptyPC.engine.resolve('online');
assert.equal(emptyPC.raw, value(12));
const saved = emptyPC.meta.recoveries.find(copy => copy.content === value(13));
assert.ok(saved, 'The other copy remains recoverable');
await emptyPC.engine.recover(saved.id);
assert.equal(emptyPC.raw, value(13)); assert.equal(emptyPC.meta.paused, true);
assert.equal(server.head.content, value(12), 'Restore is local-only until explicitly resumed');
await emptyPC.engine.pause(false); await office.engine.run();
office.draft = true; emptyPC.raw = value(14); await emptyPC.engine.run(); await office.engine.run();
assert.equal(office.raw, value(13), 'An open form blocks remote replacement');
office.draft = false; await office.engine.run(); assert.equal(office.raw, value(14));
office.alive = false; emptyPC.raw = value(15); await emptyPC.engine.run(); await office.engine.run();
assert.equal(office.raw, value(14), 'A switched account cannot receive a late response');
console.log('Company module boundaries, new-PC protection, two-PC sync, offline reopen, conflicts, recovery and draft safety passed.');

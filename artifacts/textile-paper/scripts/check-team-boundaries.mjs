import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/team-boundaries-check.cjs');
await build({
  stdin: {
    contents: `export * from './src/team-sync'; export * from './src/team-runtime';
      export * from './src/yarn-library-store'; export * from './src/account-storage';
      export { loadWorkspace } from './src/paper-workspace';`,
    resolveDir: root, loader: 'ts',
  },
  outfile, bundle: true, platform: 'node', format: 'cjs', external: ['react'],
  define: { 'import.meta.env': JSON.stringify({ BASE_URL: '/' }) },
});
const values = new Map();
globalThis.localStorage = {
  getItem: key => values.get(key) ?? null,
  setItem: (key, value) => { values.set(key, value); },
  removeItem: key => { values.delete(key); },
  key: index => [...values.keys()][index] ?? null,
  get length() { return values.size; },
};
globalThis.window = { addEventListener() {}, dispatchEvent() {} };
const model = require(outfile);
const archive = JSON.stringify({ version: 1, documents: [], activeId: null });
localStorage.setItem('loom-paper-designs-v1', archive);
localStorage.setItem('loom-paper-designs-v1:page-other', archive);
localStorage.setItem('loom-workspace-beams-v1', JSON.stringify({ version: 1, beams: [] }));
localStorage.setItem('loom-yarn-library-v1', JSON.stringify([{ name: 'Private Yarn', rate: 98765 }]));
localStorage.setItem('textile-main-account-workspaces-v1', JSON.stringify({ accounts: {} }));
localStorage.setItem('clerk-session-do-not-share', 'private');
const captured = model.captureWorkspace();
assert.equal(Object.keys(captured.values).length, 3);
assert.ok(!JSON.stringify(captured).includes('98765'));
assert.ok(!JSON.stringify(captured).includes('clerk-session'));
assert.deepEqual(model.validateSnapshot(captured), captured);
assert.throws(() => model.validateSnapshot({ version: 1, values: { 'loom-yarn-library-v1': '[]' } }));
assert.throws(() => model.validateSnapshot({ version: 1, values: { 'loom-paper-designs-v1': '{"version":1,"documents":[{}],"activeId":null}' } }));
assert.throws(() => model.validateSnapshot({ version: 1, values: { 'loom-sheet-v2': 'not JSON' } }));
assert.equal(localStorage.getItem('loom-paper-designs-v1'), archive, 'invalid remote data must not change existing papers');
model.replaceWorkspace({ version: 1, values: { 'loom-paper-designs-v1': archive } });
assert.equal(localStorage.getItem('loom-paper-designs-v1:page-other'), null, 'remote deletion applies only to shared paper keys');
assert.ok(localStorage.getItem('loom-yarn-library-v1').includes('98765'), 'private yarn rates survive workspace replacement');
assert.equal(localStorage.getItem('clerk-session-do-not-share'), 'private');
const row = id => ({ id, marker: '', yarn: '', denier: '', rxp: '', wpm: '', card: '' });
const details = Object.fromEntries(['brand','date','designNo','width','warp','onLoomPick','designHeight','totalMeters','referenceWpm','referenceWeight','warpNote','weftWastage'].map(key => [key, '']));
const sheet = {
  blankTemplateVersion: 1, details: { ...details, weftTotalCard: null },
  warpRows: [row('warp')], weftRows: [row('weft')], edgeRows: { selvedge: row('edge'), lino: row('lino') },
  swatch: null, swatchScale: 1, swatchScaleY: 1, cellFormats: {},
};
const savedArchive = JSON.stringify({
  version: 1, activeId: 'paper-one',
  documents: [{ id: 'paper-one', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), sheet }],
});
const blankSnapshot = value => ({ version: 1, values: { 'loom-paper-designs-v1': archive, 'loom-sheet-v2': JSON.stringify(value) } });
const otherBlank = { ...sheet, warpRows: [row('random-other-warp')], weftRows: [row('random-other-weft')], edgeRows: { selvedge: row('random-edge'), lino: row('random-lino') } };
assert.deepEqual(model.validateSnapshot(blankSnapshot(sheet)), model.validateSnapshot(blankSnapshot(otherBlank)), 'empty row UUIDs must never cause repeated competing edits');
model.replaceWorkspace(blankSnapshot(sheet));
const readDraft = saved => saved ?? JSON.parse(localStorage.getItem('loom-sheet-v2'));
const loadedDraft = model.loadWorkspace(readDraft, () => otherBlank, 'loom-paper-designs-v1');
assert.equal(loadedDraft.workspace.sheet.warpRows[0].id, 'team-draft-warp-0', 'empty archive hydration retains the incoming draft instead of making new random IDs');
const meaningfulDraft = { ...sheet, details: { ...sheet.details, designNo: 'DRAFT-KEPT' } };
localStorage.setItem('loom-sheet-v2', JSON.stringify(meaningfulDraft));
assert.equal(model.loadWorkspace(readDraft, () => otherBlank, 'loom-paper-designs-v1').workspace.sheet.details.designNo, 'DRAFT-KEPT', 'unarchived draft values survive reload and sync');
localStorage.setItem('loom-paper-designs-v1', savedArchive);
localStorage.setItem('loom-sheet-v2', JSON.stringify(sheet));
const beforeHydration = model.captureWorkspace();
assert.equal(beforeHydration.values['loom-sheet-v2'], undefined, 'a saved paper is synced from its archive, not a duplicate hydration cache');
localStorage.setItem('loom-sheet-v2', JSON.stringify({ ...sheet, swatchScale: 0.9 }));
assert.deepEqual(model.captureWorkspace(), beforeHydration, 'opening another viewer cannot create a competing edit just by rewriting the sheet cache');
assert.equal(model.validateSnapshot({ version: 1, values: { ...beforeHydration.values, 'loom-sheet-v2': JSON.stringify(sheet) } }).values['loom-sheet-v2'], undefined);
model.replaceWorkspace({ version: 1, values: {} });
assert.equal(localStorage.getItem('loom-sheet-v2'), null, 'removed archives do not resurrect papers from a stale hydration cache');
assert.ok(localStorage.getItem('loom-yarn-library-v1').includes('98765'));
const twoDocuments = [...JSON.parse(savedArchive).documents, { ...JSON.parse(savedArchive).documents[0], id: 'paper-two' }];
const selectedPaper = activeId => model.validateSnapshot({ version: 1, values: {
  'loom-paper-designs-v1': JSON.stringify({ version: 1, documents: twoDocuments, activeId }),
} });
assert.deepEqual(selectedPaper('paper-one'), selectedPaper('paper-two'), 'Different paper selections are not competing document edits');
const selectedBeam = activeBeamId => model.validateSnapshot({ version: 1, values: {
  'loom-workspace-beams-v1': JSON.stringify({ version: 1, activeBeamId, beams: [
    { id: 'beam-1', name: 'First', activeTabId: activeBeamId === 'beam-1' ? 'page-a' : 'page-b', tabs: [{ id: 'page-a', name: 'Page1', color: 'blue' }, { id: 'page-b', name: 'Page2', color: 'blue' }] },
    { id: 'beam-2', name: 'Second', activeTabId: 'page-c', tabs: [{ id: 'page-c', name: 'Page3', color: 'blue' }] },
  ] }),
} });
assert.deepEqual(selectedBeam('beam-1'), selectedBeam('beam-2'), 'Different beam/page selections cannot cause an idle sync loop');
model.selectAccountWorkspace('test-owner', 'private');
model.activateAccountWorkspace('test-owner');
model.accountStorage.setItem('loom-paper-designs-v1', archive);
model.setTeamContext({ id: 'test-designer', ownerId: 'test-owner', workspaceId: 'main', role: 'designer', name: 'Test Designer' });
assert.equal(model.isDesignerWorkspace(), true, 'A shared company paper ID must not grant a designer admin permissions.');
model.setSharedYarnNames(['Shared Silk', 'Shared Cotton']);
const library = model.loadLibrary();
assert.deepEqual(library.yarns.map(yarn => yarn.name), ['Shared Silk', 'Shared Cotton']);
assert.ok(library.yarns.every(yarn => yarn.denier === null && yarn.rate === null && yarn.gstPercent === null && yarn.transportation === null));
model.setCompanyYarns('test-owner', [{ id: 'company-silk', name: 'Shared Silk', denier: 75, rate: 120, gstPercent: 5, transportation: 2, filament: '36', tpm: '600' }]);
assert.equal(model.loadLibrary().yarns[0].rate, 120, 'Authorized designers receive the complete company catalogue');
assert.equal(model.loadLibrary().yarns[0].tpm, '600');
const companyRow = model.applyLibraryYarn({ yarn: '', denier: '', card: '12' }, 'Shared Silk', model.loadLibrary().yarns);
assert.deepEqual(companyRow, { yarn: 'Shared Silk', denier: '75', card: '12' }, 'Designer selection fills saved company Denier without importing prices or changing other cells');
assert.equal(model.applyLibraryYarn({ yarn: '', denier: '150' }, 'Shared Silk', model.loadLibrary().yarns).denier, '75', 'Selecting another saved yarn replaces an old Denier');
assert.equal(model.applyLibraryYarn({ yarn: '', denier: '150' }, 'Custom yarn', model.loadLibrary().yarns).denier, '150', 'Custom typing preserves a manually entered Denier');
const companyVariants = [
  { id: 'silk-75', name: 'Shared Silk', denier: 75, rate: 120, gstPercent: 5 },
  { id: 'silk-150', name: 'Shared Silk', denier: 150, rate: 140, gstPercent: 5 },
];
const variantValue = model.getYarnSuggestions(companyVariants).find(yarn => yarn.id === 'silk-150').value;
assert.equal(model.applyLibraryYarn({ yarn: '', denier: '' }, variantValue, companyVariants).denier, '150', 'Designer selection uses the chosen Denier variant');
model.setTeamContext({ id: 'other-designer', ownerId: 'other-owner', workspaceId: 'main', role: 'designer', name: 'Other Designer' });
assert.equal(model.loadLibrary().yarns.length, 0, 'A different company cannot receive the first company catalogue');
model.setTeamContext({ id: 'test-designer', ownerId: 'test-owner', workspaceId: 'main', role: 'designer', name: 'Test Designer' });
assert.equal(library.storageError, null);
model.setTeamContext({ id: 'legacy-designer', ownerId: 'legacy-owner', workspaceId: 'main', role: 'designer', name: 'Legacy Designer' });
assert.equal(model.applyLibraryYarn({ yarn: '', denier: '150' }, 'Shared Silk', library.yarns).denier, '150', 'Legacy name-only fallback cannot clear the designer paper Denier');
model.setTeamContext({ id: 'test-designer', ownerId: 'test-owner', workspaceId: 'main', role: 'designer', name: 'Test Designer' });
assert.equal(model.accountStorage.getItem('loom-yarn-library-v1'), null, 'designer mode must not seed default pricing into shared library');
assert.ok(localStorage.getItem('loom-yarn-library-v1').includes('98765'), 'reading shared names leaves legacy pricing untouched');
model.selectAccountWorkspace('other-owner', 'private');
model.activateAccountWorkspace('other-owner');
assert.deepEqual(model.captureWorkspace().values, {}, 'another account never inherits the first account papers');
assert.equal(model.getAccountWorkspaceChoice('unselected-owner'), null);
assert.throws(() => model.activateAccountWorkspace('unselected-owner'));
const unownedLegacyPaper = localStorage.getItem('loom-paper-designs-v1');
assert.equal(model.prepareAccountWorkspaceChoice('existing-local-owner'), 'private', 'web login opens directly without a blocking choice');
model.activateAccountWorkspace('existing-local-owner');
assert.equal(model.accountStorage.getItem('loom-paper-designs-v1'), null, 'unowned local papers are not silently attached to the account');
assert.equal(localStorage.getItem('loom-paper-designs-v1'), unownedLegacyPaper, 'unowned local papers stay untouched');
for (const key of [...values.keys()]) if (key.startsWith('loom-') || key.startsWith('textile-paper-')) values.delete(key);
assert.equal(model.prepareAccountWorkspaceChoice('empty-browser-owner'), 'private', 'an empty browser also opens an account-scoped workspace directly');
model.activateAccountWorkspace('empty-browser-owner');
model.accountStorage.setItem('loom-paper-designs-v1', archive);
assert.equal(values.get('textile-account:empty-browser-owner:loom-paper-designs-v1'), archive, 'automatic setup never writes into the old unowned storage');
assert.equal(values.has('loom-paper-designs-v1'), false, 'automatic setup leaves the legacy workspace untouched');
console.log('PASS: paper-only snapshots, independent PC navigation, invalid-data protection, safe deletion, untouched unrelated pricing/auth, full read-only company catalogue, legacy names fallback, isolated ownership.');

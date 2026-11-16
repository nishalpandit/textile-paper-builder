import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const viteRequire = createRequire(require.resolve('vite/package.json'));
const { build } = viteRequire('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/workspace-tabs-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/workspace-tabs.ts')],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['react'],
});
const {
  addWorkspaceTab,
  clearWorkspaceTabStorage,
  defaultWorkspaceTabId,
  parseWorkspaceTabs,
  readWorkspaceTabs,
  readWorkspaceTabFileOwners,
  removeWorkspaceTab,
  renameWorkspaceTab,
  saveWorkspaceTabs,
  setWorkspaceTabColor,
  selectWorkspaceTab,
  workspaceTabsStorageKey,
  workspaceTabColors,
  workspaceTabColorValue,
  workspaceStorageKeys,
} = require(outfile);

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, value); }
  removeItem(key) { this.values.delete(key); }
}

const storage = new MemoryStorage();
const boot = readWorkspaceTabs(storage);
assert.equal(boot.blocked, false);
assert.equal(boot.state.activeTabId, defaultWorkspaceTabId);
assert.deepEqual(boot.state.tabs, [{ id: 'main', name: 'Page 1' }], 'existing users start in the original page set');

const second = addWorkspaceTab(boot.state, 'tab-two');
assert.equal(second.activeTabId, 'tab-two', 'adding a set opens it');
assert.equal(second.tabs[1].name, 'Page 2');
assert.equal(second.tabs[1].color, 'blue', 'new tabs start with a visible default color');
assert.notDeepEqual(workspaceStorageKeys('main'), workspaceStorageKeys('tab-two'), 'each set receives separate paper, quality and chooser storage');
assert.deepEqual(workspaceStorageKeys('main'), {
  archive: 'loom-paper-designs-v1',
  legacySheet: 'loom-sheet-v2',
  qualityNames: 'loom-paper-quality-names-v1',
  paperChoices: 'loom-paper-choices-v2',
  salesPickCharges: 'loom-sales-pick-charges-v1',
  salesFabricPricing: 'loom-sales-fabric-pricing-v1',
}, 'the original set keeps its existing saved-data keys');
assert.notEqual(workspaceStorageKeys('tab-two').archive, workspaceStorageKeys('main').archive);

const renamed = renameWorkspaceTab(second, 'tab-two', 'Rani Quality');
assert.equal(renamed.tabs[1].name, 'Rani Quality', 'tab names can be changed');
assert.equal(renameWorkspaceTab(renamed, 'tab-two', '   ').tabs[1].name, 'Rani Quality', 'blank renames do not erase a tab name');
const recolored = setWorkspaceTabColor(renamed, 'tab-two', 'rose');
assert.equal(recolored.tabs[1].color, 'rose', 'a selected preset color is saved on that tab');
assert.equal(setWorkspaceTabColor(recolored, 'tab-two', 'custom-css').tabs[1].color, 'rose', 'arbitrary color values are rejected');
assert.ok(workspaceTabColors.length >= 5, 'users have several clear color choices');
const customColored = setWorkspaceTabColor(recolored, 'tab-two', '#12ABef');
assert.equal(customColored.tabs[1].color, '#12abef', 'custom HEX colors are normalized');
assert.equal(workspaceTabColorValue(customColored.tabs[1].color), '#12abef', 'custom color renders without falling back to blue');
assert.equal(workspaceTabColorValue('rose'), '#c25770', 'old preset colors still render');
assert.equal(setWorkspaceTabColor(recolored, 'tab-two', '#abc').tabs[1].color, '#aabbcc', 'short HEX colors expand');
assert.equal(setWorkspaceTabColor(recolored, 'tab-two', '#zz1234'), recolored, 'invalid HEX cannot overwrite a color');
assert.equal(saveWorkspaceTabs(customColored, storage), null);
assert.deepEqual(readWorkspaceTabs(storage).state, customColored, 'custom colors survive reload');
const selected = selectWorkspaceTab(renamed, 'main');
assert.equal(selected.activeTabId, 'main', 'an existing set can be reopened');
assert.equal(selectWorkspaceTab(selected, 'missing'), selected, 'unknown tab IDs are ignored');
const removedActive = removeWorkspaceTab(renamed, 'tab-two');
assert.equal(removedActive.activeTabId, 'main', 'deleting the active set selects a remaining set');
assert.equal(removedActive.tabs.length, 1);
const onlyTab = { tabs: [{ id: 'main', name: 'Page 1' }], activeTabId: 'main' };
assert.equal(removeWorkspaceTab(onlyTab, 'main'), onlyTab, 'the final remaining page set cannot be deleted');
assert.equal(saveWorkspaceTabs(recolored, storage), null);
const reloaded = readWorkspaceTabs(storage);
assert.deepEqual(reloaded.state, recolored, 'tab names, colors, order and active set survive reload');
assert.deepEqual(parseWorkspaceTabs(storage.getItem(workspaceTabsStorageKey)), recolored);

const makeRow = id => ({ id, marker: '', yarn: '', denier: '', rxp: '', wpm: '', card: '' });
const sheet = {
  blankTemplateVersion: 1,
  details: {
    brand: '', date: '2026-10-30', designNo: '', width: '', warp: '', onLoomPick: '',
    designHeight: '', totalMeters: '', referenceWpm: '', referenceWeight: '', warpNote: '',
    weftWastage: '10', weftTotalCard: null, onLoomPickManual: false,
  },
  warpRows: [makeRow('warp-1')],
  weftRows: [makeRow('weft-1')],
  edgeRows: { selvedge: makeRow('selvedge'), lino: makeRow('lino') },
  swatch: null, swatchScale: 100, swatchScaleY: 100, cellFormats: {},
};
storage.setItem(workspaceStorageKeys('tab-two').archive, JSON.stringify({
  version: 1,
  activeId: 'paper-one',
  documents: [{
    id: 'paper-one',
    createdAt: '2026-10-30T10:00:00.000Z',
    updatedAt: '2026-10-30T10:00:00.000Z',
    sheet,
    designFileOwners: ['account-one'],
  }],
}));
assert.deepEqual(readWorkspaceTabFileOwners('tab-two', storage).records, [
  { paperId: 'paper-one', ownerIds: ['account-one'] },
], 'tab deletion can identify attached files without deleting other page sets');
storage.setItem(workspaceStorageKeys('tab-two').archive, '{broken');
assert.match(readWorkspaceTabFileOwners('tab-two', storage).error ?? '', /tab and its files were kept/);

const mainKeys = workspaceStorageKeys('main');
for (const key of Object.values(mainKeys)) storage.setItem(key, `keep-${key}`);
storage.setItem(workspaceStorageKeys('tab-two').legacySheet, 'remove-legacy');
storage.setItem(workspaceStorageKeys('tab-two').qualityNames, 'remove-quality');
storage.setItem(workspaceStorageKeys('tab-two').paperChoices, 'remove-choices');
storage.setItem(workspaceStorageKeys('tab-two').salesPickCharges, '{"paper-two":"0.25"}');
storage.setItem(workspaceStorageKeys('tab-two').salesFabricPricing, '{"version":1,"gst":{"paper-two":"5"},"weftDefaults":{"1":"0.25"}}');
assert.equal(clearWorkspaceTabStorage('tab-two', storage), null);
for (const key of Object.values(workspaceStorageKeys('tab-two'))) assert.equal(storage.getItem(key), null, `removed ${key}`);
for (const key of Object.values(mainKeys)) assert.equal(storage.getItem(key), `keep-${key}`, `preserved ${key}`);
assert.ok(storage.getItem(workspaceTabsStorageKey), 'deleting one tab does not erase the tab list');

storage.setItem(workspaceTabsStorageKey, '{broken');
const corrupt = readWorkspaceTabs(storage);
assert.equal(corrupt.blocked, true, 'invalid tab metadata blocks overwrite instead of replacing saved sets');
assert.match(corrupt.error, /Existing page sets have not been changed/);

console.log('PASS: independent named paper sets, plus flow state, legacy-data preservation and reload persistence.');

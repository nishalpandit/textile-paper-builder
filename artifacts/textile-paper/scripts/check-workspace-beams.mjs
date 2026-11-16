import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/workspace-beams-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/workspace-beams.ts')], outfile,
  bundle: true, platform: 'node', format: 'cjs', external: ['react'],
});
const {
  readWorkspaceBeams, saveWorkspaceBeams, parseWorkspaceBeams,
  addWorkspaceBeam, selectWorkspaceBeam, renameWorkspaceBeam, updateWorkspaceBeamTabs,
  setWorkspaceBeamColor, removeWorkspaceBeam, commitWorkspaceBeamRemoval,
  workspaceBeamsStorageKey, defaultWorkspaceBeamId,
} = require(outfile);
const tabModule = path.join(root, '.cache/workspace-beam-tabs-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/workspace-tabs.ts')], outfile: tabModule,
  bundle: true, platform: 'node', format: 'cjs', external: ['react'],
});
const { addWorkspaceTab, removeWorkspaceTab, renameWorkspaceTab, workspaceStorageKeys, workspaceTabsStorageKey } = require(tabModule);
class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, value); }
  removeItem(key) { this.values.delete(key); }
}
const storage = new MemoryStorage();
const legacy = {
  version: 1, activeTabId: 'old-page-two',
  tabs: [{ id: 'main', name: 'Bright Page', color: '#12abef' }, { id: 'old-page-two', name: 'Old designs', color: 'rose' }],
};
storage.setItem(workspaceTabsStorageKey, JSON.stringify(legacy));
for (const id of ['main', 'old-page-two']) {
  for (const key of Object.values(workspaceStorageKeys(id))) storage.setItem(key, `untouched:${key}`);
}
const originalData = new Map(storage.values);
const boot = readWorkspaceBeams(storage);
assert.equal(boot.blocked, false);
assert.equal(boot.state.activeBeamId, defaultWorkspaceBeamId);
assert.deepEqual(boot.state.beams[0].tabs, legacy.tabs, 'legacy page names, custom colors and IDs survive migration');
assert.equal(boot.state.beams[0].activeTabId, 'old-page-two');
let state = renameWorkspaceBeam(boot.state, defaultWorkspaceBeamId, 'Bright का Beam');
state = addWorkspaceBeam(state, 'beam-roto', 'roto-page-one');
assert.equal(state.activeBeamId, 'beam-roto');
assert.deepEqual(state.beams[1].tabs, [{ id: 'roto-page-one', name: 'Page 1', color: 'blue' }], 'new beam has its own fresh page set');
state = renameWorkspaceBeam(state, 'beam-roto', 'Roto');
assert.equal(renameWorkspaceBeam(state, 'beam-roto', '   '), state, 'blank rename keeps current beam name');
state = updateWorkspaceBeamTabs(state, 'beam-roto', tabs => addWorkspaceTab(tabs, 'roto-page-two'));
assert.equal(state.beams[1].activeTabId, 'roto-page-two');
state = updateWorkspaceBeamTabs(state, 'beam-roto', tabs => renameWorkspaceTab(tabs, 'roto-page-two', 'Roto quality'));
assert.deepEqual(state.beams[0].tabs, legacy.tabs, 'adding or renaming a Roto page does not change Bright pages');
state = selectWorkspaceBeam(state, defaultWorkspaceBeamId);
assert.equal(state.beams[0].activeTabId, 'old-page-two', 'switching back restores the previous page within that beam');
assert.equal(selectWorkspaceBeam(state, 'missing'), state);
const beforeRemove = state.beams[0];
state = updateWorkspaceBeamTabs(state, 'beam-roto', tabs => removeWorkspaceTab(tabs, 'roto-page-two'));
assert.equal(state.beams[0], beforeRemove, 'removing a page is scoped to its owning beam, even while another beam is active');
assert.equal(state.beams[1].activeTabId, 'roto-page-one');
assert.equal(addWorkspaceBeam(state, 'duplicate', 'main'), state, 'two beams cannot share the same tab storage');
for (let index = 3; index <= 20; index++) state = addWorkspaceBeam(state, `beam-${index}`, `beam-${index}-page-1`);
state = renameWorkspaceBeam(state, 'beam-3', 'Kota');
state = renameWorkspaceBeam(state, 'beam-4', '2/40 PC');
assert.equal(state.beams.length, 20, 'beam creation has no small artificial limit');
state = setWorkspaceBeamColor(state, 'beam-roto', '#12AbEf');
assert.equal(state.beams[1].color, '#12abef', 'custom beam colors normalize');
assert.equal(setWorkspaceBeamColor(state, 'beam-roto', 'not-css'), state, 'invalid colors cannot overwrite beam color');
state = setWorkspaceBeamColor(state, 'beam-3', 'rose');
assert.equal(state.beams[2].color, 'rose', 'beam presets work independently');
assert.equal(saveWorkspaceBeams(state, storage), null);
assert.deepEqual(readWorkspaceBeams(storage).state, state, 'beam names, page membership and active selections survive reload');
assert.deepEqual(parseWorkspaceBeams(storage.getItem(workspaceBeamsStorageKey)), state);
for (const [key, value] of originalData) assert.equal(storage.getItem(key), value, `migration and navigation preserve ${key}`);
const duplicatePages = structuredClone(state);
duplicatePages.beams[1].tabs = duplicatePages.beams[0].tabs;
duplicatePages.beams[1].activeTabId = duplicatePages.beams[0].activeTabId;
assert.throws(() => parseWorkspaceBeams(JSON.stringify({ version: 1, ...duplicatePages })), /two beams/);
storage.setItem(workspaceBeamsStorageKey, '{broken');
assert.equal(readWorkspaceBeams(storage).blocked, true, 'corrupt metadata blocks automatic replacement');
assert.match(readWorkspaceBeams(storage).error, /have not been changed/);
assert.equal(storage.getItem(workspaceBeamsStorageKey), '{broken');
const fresh = readWorkspaceBeams(new MemoryStorage());
assert.equal(fresh.state.beams[0].tabs[0].id, 'main', 'fresh users retain the original default page key');
assert.equal(removeWorkspaceBeam(fresh.state, defaultWorkspaceBeamId), fresh.state, 'last beam cannot be deleted');
const smallState = addWorkspaceBeam(boot.state, 'beam-second', 'second-page');
const removedActive = removeWorkspaceBeam(smallState, 'beam-second');
assert.equal(removedActive.activeBeamId, defaultWorkspaceBeamId, 'active deletion selects a neighboring beam');
const removedInactive = removeWorkspaceBeam(smallState, defaultWorkspaceBeamId);
assert.equal(removedInactive.activeBeamId, 'beam-second', 'inactive deletion keeps current selection');
class TransactionStorage extends MemoryStorage {
  failMetadataOnce = false;
  setItem(key, value) {
    if (key === workspaceBeamsStorageKey && this.failMetadataOnce) {
      this.failMetadataOnce = false;
      throw new Error('Simulated storage failure');
    }
    super.setItem(key, value);
  }
}
const transactionStorage = new TransactionStorage();
for (const beam of smallState.beams) for (const tab of beam.tabs)
  for (const key of Object.values(workspaceStorageKeys(tab.id))) transactionStorage.setItem(key, `keep:${key}`);
transactionStorage.setItem('shared-yarn-library', 'shared-data');
saveWorkspaceBeams(smallState, transactionStorage);
const snapshot = new Map(transactionStorage.values);
transactionStorage.failMetadataOnce = true;
const failed = commitWorkspaceBeamRemoval(smallState, defaultWorkspaceBeamId, transactionStorage);
assert.equal(failed.state, smallState);
assert.match(failed.error, /were kept/);
assert.deepEqual(transactionStorage.values, snapshot, 'failed metadata commit restores every removed page and the hierarchy');
const committed = commitWorkspaceBeamRemoval(smallState, defaultWorkspaceBeamId, transactionStorage);
assert.equal(committed.error, null);
assert.deepEqual(readWorkspaceBeams(transactionStorage).state, removedInactive, 'removed beam stays removed after reload');
for (const tab of smallState.beams[0].tabs) for (const key of Object.values(workspaceStorageKeys(tab.id)))
  assert.equal(transactionStorage.getItem(key), null, 'every page in the target beam is removed');
for (const key of Object.values(workspaceStorageKeys('second-page')))
  assert.equal(transactionStorage.getItem(key), `keep:${key}`, 'other beam data survives');
assert.equal(transactionStorage.getItem('shared-yarn-library'), 'shared-data');
console.log('PASS: Beam → Page → Weft hierarchy, legacy migration without data changes, independent page selection, renaming, many beams, reload and corrupt-data safeguards.');

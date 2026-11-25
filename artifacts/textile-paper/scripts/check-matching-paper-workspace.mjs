import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = new URL('../', import.meta.url).pathname;
const outfile = `${root}.cache/matching-paper-workspace.cjs`;
await build({ stdin: { contents: `
  export * from './src/matching/paper-workspace-storage';
  export * from './src/workspace-beams';
  export * from './src/workspace-tabs';
  export * from './src/paper-quality-names';
`, resolveDir: root, loader: 'ts' }, outfile, bundle: true, platform: 'node', format: 'cjs', external: ['react'] });
const {
  createMatchingPaperStorage, matchingBeamsKey, readWorkspaceBeams, saveWorkspaceBeams,
  addWorkspaceBeam, commitWorkspaceBeamRemoval, workspaceStorageKeys, workspaceBeamsStorageKey,
  matchingQualityNames, readPaperQualityNames, savePaperQualityNames,
} = require(outfile);
const values = new Map([
  ['loom-workspace-beams-v1', '{"designer":"sentinel"}'],
  ['loom-paper-designs-v1', 'designer-papers'],
  ['loom-sheet-v2', 'designer-editor'],
  ['loom-matching-center-v1', 'old-small-charts-kept'],
  ['loom-paper-quality-names-v1', '{"1":"Designer custom name"}'],
]);
const original = new Map(values);
const memory = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value),
  removeItem: key => values.delete(key) };
const scoped = createMatchingPaperStorage(memory);
const defaults = matchingQualityNames({});
assert.deepEqual(Object.values(defaults), Array.from({ length: 12 }, (_, i) => `M${i + 1}`));
const matchingNamesKey = workspaceStorageKeys('matching-main').qualityNames;
assert.equal(savePaperQualityNames({ ...defaults, 1: 'Silk Gold', 2: '' }, memory, matchingNamesKey), null);
const reopenedNames = matchingQualityNames(readPaperQualityNames(memory, matchingNamesKey).names);
assert.equal(reopenedNames[1], 'Silk Gold', 'User-edited names must survive reopening');
assert.equal(reopenedNames[2], '', 'An explicitly cleared name stays editable and empty');
assert.equal(reopenedNames[12], 'M12');
const boot = readWorkspaceBeams(scoped);
assert.equal(boot.blocked, false, 'Matching ignores corrupt or unrelated Designer metadata');
assert.equal(boot.state.beams[0].activeTabId, 'matching-main');
assert.equal(saveWorkspaceBeams(boot.state, scoped), null);
for (const page of ['main', 'other-designer-page']) {
  const designerKeys = Object.values(workspaceStorageKeys(page));
  const matchingKeys = Object.values(workspaceStorageKeys(`matching-${page}`));
  assert.ok(matchingKeys.every(key => key.startsWith('loom-matching:') && !designerKeys.includes(key)));
}
const state = addWorkspaceBeam(boot.state, 'new-beam', 'matching-second');
assert.equal(saveWorkspaceBeams(state, scoped), null);
assert.deepEqual(readWorkspaceBeams(scoped).state, state);
const archiveKey = workspaceStorageKeys('matching-second').archive;
memory.setItem(archiveKey, 'independent-matching-paper');
const result = commitWorkspaceBeamRemoval(state, 'new-beam', scoped);
assert.equal(result.error, null);
assert.equal(memory.getItem(archiveKey), null);
assert.deepEqual(readWorkspaceBeams(scoped).state, boot.state);
for (const [key, value] of original) assert.equal(memory.getItem(key), value, `${key} must stay unchanged`);
assert.throws(() => scoped.setItem('loom-paper-designs-v1', 'wrong'), /Designer storage/);
assert.throws(() => scoped.removeItem('loom-sheet-v2'), /Designer storage/);
const bad = structuredClone(boot.state);
bad.beams[0].tabs[0].id = 'main'; bad.beams[0].activeTabId = 'main';
memory.setItem(matchingBeamsKey, JSON.stringify({ version: 1, ...bad }));
assert.equal(readWorkspaceBeams(scoped).blocked, true, 'Unsafe cross-workspace references are blocked');
assert.notEqual(saveWorkspaceBeams(bad, scoped), null);
assert.equal(memory.getItem(workspaceBeamsStorageKey), original.get(workspaceBeamsStorageKey));
console.log('PASS: full paper workspace isolation, independent Beam/Page save/reload/removal, blocked cross-workspace references, untouched Designer and old chart data.');

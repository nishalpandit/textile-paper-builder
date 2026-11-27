import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = new URL('../', import.meta.url).pathname;
await build({
  stdin: { contents: "export * from './src/sync-merge';", resolveDir: root, loader: 'ts' },
  outfile: `${root}.cache/sync-merge-tests.cjs`, bundle: true, platform: 'node', format: 'cjs',
});
const { mergeWorkspaceSnapshots, mergeJsonContent } = require(`${root}.cache/sync-merge-tests.cjs`);
const snapshot = value => ({ version: 1, values: { paper: JSON.stringify(value) } });

const base = snapshot({
  details: { width: '20', height: '10' },
  documents: [
    { id: 'paper-1', sheet: { warpRows: [{ id: 'warp-1', yarn: 'A', color: 'red' }] } },
    { id: 'paper-2', sheet: { weftRows: [{ id: 'weft-1', yarn: 'C' }] } },
  ],
});
const local = snapshot({
  details: { width: '22', height: '10' },
  documents: [
    { id: 'paper-1', sheet: { warpRows: [{ id: 'warp-1', yarn: 'B', color: 'red' }] } },
    { id: 'paper-2', sheet: { weftRows: [{ id: 'weft-1', yarn: 'C' }] } },
  ],
});
const remote = snapshot({
  details: { width: '20', height: '12' },
  documents: [
    { id: 'paper-1', sheet: { warpRows: [{ id: 'warp-1', yarn: 'A', color: 'blue' }] } },
    { id: 'paper-2', sheet: { weftRows: [{ id: 'weft-1', yarn: 'C' }] } },
  ],
});
const independent = mergeWorkspaceSnapshots(base, local, remote);
assert.deepEqual(independent.conflicts, []);
assert.deepEqual(JSON.parse(independent.snapshot.values.paper), {
  details: { width: '22', height: '12' },
  documents: [
    { id: 'paper-1', sheet: { warpRows: [{ id: 'warp-1', yarn: 'B', color: 'blue' }] } },
    { id: 'paper-2', sheet: { weftRows: [{ id: 'weft-1', yarn: 'C' }] } },
  ],
}, 'Different rows/cells should merge without losing either edit.');

const withLocalPaper = snapshot({ documents: [{ id: 'new-local', title: 'Local' }] });
const withRemotePaper = snapshot({ documents: [{ id: 'new-remote', title: 'Remote' }] });
const insertions = mergeWorkspaceSnapshots(snapshot({ documents: [] }), withLocalPaper, withRemotePaper);
assert.deepEqual(insertions.conflicts, []);
assert.deepEqual(JSON.parse(insertions.snapshot.values.paper).documents.map(p => p.id), ['new-remote', 'new-local']);

const sameCell = mergeWorkspaceSnapshots(
  snapshot({ sheet: { width: '20' } }),
  snapshot({ sheet: { width: '22' } }),
  snapshot({ sheet: { width: '24' } }),
);
assert.equal(sameCell.snapshot, undefined);
assert.deepEqual(sameCell.conflicts, ['paper/sheet/width']);

const timedPaper = (time, width, height) => snapshot({ documents: [{
  id: 'paper-1', updatedAt: time, sheet: { width, height },
}] });
const timedMerge = mergeWorkspaceSnapshots(
  timedPaper('2026-11-27T10:00:00Z', '20', '10'),
  timedPaper('2026-11-27T10:00:01Z', '22', '10'),
  timedPaper('2026-11-27T10:00:02Z', '20', '12'),
);
assert.deepEqual(timedMerge.conflicts, [], 'Modification timestamps must not turn independent cell edits into a conflict');
assert.deepEqual(JSON.parse(timedMerge.snapshot.values.paper).documents[0], {
  id: 'paper-1', updatedAt: '2026-11-27T10:00:02Z', sheet: { width: '22', height: '12' },
});
assert.ok(mergeWorkspaceSnapshots(
  timedPaper('2026-11-27T10:00:00Z', '20', '10'),
  timedPaper('2026-11-27T10:00:01Z', '22', '10'),
  timedPaper('2026-11-27T10:00:02Z', '24', '10'),
).conflicts.some(path => path.endsWith('/sheet/width')), 'Same-cell changes still conflict');

const rowDeleteEdit = mergeWorkspaceSnapshots(
  snapshot({ rows: [{ id: 'row-1', yarn: 'A' }] }),
  snapshot({ rows: [] }),
  snapshot({ rows: [{ id: 'row-1', yarn: 'B' }] }),
);
assert.equal(rowDeleteEdit.snapshot, undefined, 'A delete must not silently discard an edit.');
assert.ok(rowDeleteEdit.conflicts.length);

const sameOrder = mergeWorkspaceSnapshots(
  snapshot({ rows: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }),
  snapshot({ rows: [{ id: 'b' }, { id: 'a' }, { id: 'c' }] }),
  snapshot({ rows: [{ id: 'a' }, { id: 'c' }, { id: 'b' }] }),
);
assert.ok(sameOrder.conflicts.includes('paper/rows/$order'));
const moduleBase = JSON.stringify({ machines: [
  { id: 'machine-a', rpm: '200', beam: { remaining: '500' } },
  { id: 'machine-b', rpm: '240', beam: { remaining: '400' } },
] });
const moduleLocal = JSON.stringify({ machines: [
  { id: 'machine-a', rpm: '200', beam: { remaining: '450' } },
  { id: 'machine-b', rpm: '240', beam: { remaining: '400' } },
] });
const moduleRemote = JSON.stringify({ machines: [
  { id: 'machine-a', rpm: '220', beam: { remaining: '500' } },
  { id: 'machine-b', rpm: '240', beam: { remaining: '400' } },
] });
const moduleMerge = mergeJsonContent(moduleBase, moduleLocal, moduleRemote);
assert.deepEqual(moduleMerge.conflicts, []);
assert.deepEqual(JSON.parse(moduleMerge.content).machines[0], {
  id: 'machine-a', rpm: '220', beam: { remaining: '450' },
}, 'Independent machine settings can be merged in a shared module.');
assert.ok(mergeJsonContent(moduleBase, moduleRemote, moduleRemote.replace('"220"', '"230"')).conflicts.length,
  'Overlapping edits in a module remain explicit instead of overwriting.');

const unrelated = mergeWorkspaceSnapshots(
  { version: 1, values: { paper: '{"title":"base"}', 'plain-text': 'legacy yarn code' } },
  { version: 1, values: { paper: '{"title":"base"}', 'plain-text': 'legacy yarn code', 'loom-sheet-v2:local': '{"draft":1}' } },
  { version: 1, values: { paper: '{"title":"base"}', 'plain-text': 'legacy yarn code', 'loom-sheet-v2:remote': '{"draft":2}' } },
);
assert.deepEqual(unrelated.conflicts, []);
assert.equal(unrelated.snapshot.values['loom-sheet-v2:local'], '{"draft":1}');
assert.equal(unrelated.snapshot.values['loom-sheet-v2:remote'], '{"draft":2}');
assert.equal(unrelated.snapshot.values['plain-text'], 'legacy yarn code', 'Unchanged legacy strings should not block a merge.');
console.log('PASS: independent paper fields/rows/insertions merge; same-cell, delete-vs-edit and competing reorder conflicts remain explicit.');

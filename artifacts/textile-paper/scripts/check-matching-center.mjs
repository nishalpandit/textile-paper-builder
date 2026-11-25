import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/matching-center-check.cjs');
await build({ entryPoints: [path.join(root, 'src/matching/matching-store.ts')], outfile, bundle: true,
  platform: 'node', format: 'cjs', external: ['react'] });
const { createMatchingChart, validateMatchingChart, parseMatchingArchive, commitMatchingArchive, matchingStorageKey } = require(outfile);
assert.deepEqual(parseMatchingArchive(null), { version: 1, charts: [] });
let charts = [];
for (let count = 1; count <= 12; count++) {
  const chart = createMatchingChart(count, charts);
  assert.equal(chart.rows.length, count);
  assert.equal(chart.matchingNo, String(count));
  assert.match(validateMatchingChart(chart), /Select a library yarn/);
  chart.rows = chart.rows.map(row => ({ ...row, yarnId: 'saved-yarn', yarnName: 'Navy Yarn',
    denier: '75', color: 'Navy', shadeNo: '0042-A', lotNo: '0007/b' }));
  assert.equal(validateMatchingChart(chart), null);
  charts.push(chart);
}
for (const count of [0, 13, 1.1, NaN]) assert.throws(() => createMatchingChart(count, []));
assert.equal(new Set(charts.map(chart => chart.id)).size, 12);
const values = new Map([['loom-paper-designs-v1', 'unchanged-designer-data']]);
const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
const raw = commitMatchingArchive(storage, null, charts);
assert.deepEqual(parseMatchingArchive(raw).charts, charts);
assert.equal(values.get('loom-paper-designs-v1'), 'unchanged-designer-data');
assert.equal(values.size, 2, 'Only its own matching archive key was written');
assert.throws(() => commitMatchingArchive(storage, null, []), /another window/);
assert.equal(storage.getItem(matchingStorageKey), raw, 'Stale writes do not overwrite saved charts');
assert.throws(() => commitMatchingArchive({ ...storage, setItem() { throw new Error('Quota exceeded'); } }, raw, charts));
assert.equal(storage.getItem(matchingStorageKey), raw);
assert.throws(() => parseMatchingArchive(JSON.stringify({ version: 1, charts: [charts[0], { ...charts[1], matchingNo: ' 1 ' }] })), /Duplicate/);
for (const invalid of ['{', '{}', '{"version":1,"charts":[null]}',
  JSON.stringify({ version: 1, charts: [{ ...charts[0], rows: [] }] }),
  JSON.stringify({ version: 1, charts: [{ ...charts[0], matchingNo: '' }] })]) {
  assert.throws(() => parseMatchingArchive(invalid));
}
assert.deepEqual(parseMatchingArchive(JSON.stringify({ version: 1, charts: [charts[0]] })).charts[0].rows[0].shadeNo, '0042-A');
console.log('PASS: 1–12 Weft, unique matching numbers, exact yarn snapshots, save/reload, corruption and quota safeguards, stale writes and untouched Designer Papers.');

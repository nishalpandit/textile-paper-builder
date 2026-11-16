import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const viteRequire = createRequire(require.resolve('vite/package.json'));
const { build } = viteRequire('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/design-clipboard-check.cjs');
await build({ entryPoints: [path.join(root, 'src/design-clipboard.ts')], outfile, bundle: true, platform: 'node', format: 'cjs' });
const { captureDesign, pasteDesign } = require(outfile);
const row = (id, value) => ({
  id, marker: value, rowLabel: value, yarn: `Yarn ${value}`, denier: value,
  rxp: value, wpm: value, wpmManual: true, card: value, cardManual: true,
});
const sheet = (count, prefix) => ({
  blankTemplateVersion: 1, weftFormulaVersion: 1,
  details: { brand: prefix, date: prefix, designNo: prefix, width: prefix === 'source' ? '56' : '62',
    warp: '1', onLoomPick: '80', onLoomPickManual: true, designHeight: prefix === 'source' ? '50' : '40',
    totalMeters: '100', referenceWpm: '99', referenceWeight: '99', warpNote: prefix,
    weftWastage: prefix === 'source' ? '10' : '15', weftTotalCard: '5000' },
  warpRows: [row(`${prefix}-warp`, '150')],
  edgeRows: { selvedge: row(`${prefix}-edge`, '20'), lino: row(`${prefix}-lino`, '30') },
  weftRows: Array.from({ length: count }, (_, i) => row(`${prefix}-${i}`, `${(prefix === 'source' ? 100 : 200) + i}`)),
  swatch: `${prefix}-image`, swatchScale: prefix === 'source' ? 75 : 100, swatchScaleY: 90,
  cellFormats: { 'design-number': { color: prefix } },
});

for (let count = 1; count <= 12; count++) {
  const source = sheet(count, 'source');
  const target = sheet(count, 'target');
  const before = JSON.stringify({ source, target });
  const copied = captureDesign(source);
  const next = pasteDesign(target, copied);
  assert.equal(JSON.stringify({ source, target }), before, 'copy/paste must not mutate source or target');
  for (const key of ['designNo', 'onLoomPick', 'onLoomPickManual', 'designHeight', 'weftTotalCard']) {
    assert.equal(next.details[key], source.details[key]);
  }
  for (const key of ['brand', 'date', 'width', 'warp', 'totalMeters', 'warpNote', 'weftWastage']) {
    assert.equal(next.details[key], target.details[key]);
  }
  for (const key of ['warpRows', 'edgeRows', 'cellFormats']) assert.deepEqual(next[key], target[key]);
  for (const key of ['swatch', 'swatchScale', 'swatchScaleY']) assert.equal(next[key], source[key]);
  assert.equal(next.details.referenceWpm, '');
  assert.equal(next.details.referenceWeight, '');
  next.weftRows.forEach((r, i) => {
    for (const key of ['denier', 'yarn', 'card']) assert.equal(r[key], source.weftRows[i][key]);
    for (const key of ['id', 'marker', 'rowLabel']) assert.equal(r[key], target.weftRows[i][key]);
    assert.equal(r.wpmManual, false);
    assert.equal(r.wpm, '');
  });
  source.weftRows[0].yarn = 'Changed after copy';
  assert.notEqual(copied.rows[0].yarn, source.weftRows[0].yarn, 'clipboard must be a snapshot');
  assert.throws(() => pasteDesign(sheet(count === 12 ? 1 : count + 1, 'target'), copied), /Weft/);
  assert.deepEqual(Object.keys(copied).sort(), [
    'weftCount', 'designNo', 'onLoomPick', 'onLoomPickManual', 'designHeight', 'weftTotalCard',
    'rows', 'swatch', 'swatchScale', 'swatchScaleY',
  ].sort(), 'clipboard excludes file ownership, paper identity, Warp and costing');
}
console.log('PASS: selective design copy/paste for 1–12 Weft; snapshot isolation, target preservation and mismatched-Weft rejection.');

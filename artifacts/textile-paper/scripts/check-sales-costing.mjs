import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.join(root, '.cache/sales-costing-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/sales-costing-store.ts'), path.join(root, 'src/sales-costing-calculations.ts'),
    path.join(root, 'src/SalesCostingView.tsx')],
  outdir: path.dirname(out), outExtension: { '.js': '.cjs' }, bundle: true, platform: 'node', format: 'cjs',
  external: ['react', 'react-dom'], loader: { '.css': 'empty' }, jsx: 'automatic',
});
const { collectSalesRows, parseSalesMetres } = require(path.join(path.dirname(out), 'sales-costing-store.cjs'));
const { calculateSalesRate, calculateSalesTotal } = require(path.join(path.dirname(out), 'sales-costing-calculations.cjs'));
const View = require(path.join(path.dirname(out), 'SalesCostingView.cjs')).default;
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const row = { id: 'line', marker: '', yarn: '', denier: '', rxp: '', wpm: '', card: '' };
const sheet = {
  blankTemplateVersion: 1, details: {
    brand: '', date: '', designNo: 'D-1', width: '60', warp: '', onLoomPick: '999',
    onLoomPickManual: true, designHeight: '30', totalMeters: '', referenceWpm: '', referenceWeight: '',
    warpNote: '', weftWastage: '10', weftTotalCard: null,
  },
  warpRows: [{ ...row, yarn: 'Test', denier: '300', wpm: '0.220' }],
  edgeRows: { selvedge: { ...row, yarn: 'Test', denier: '300', wpm: '0.002' }, lino: { ...row } },
  weftRows: [{ ...row, yarn: 'Test', denier: '300', card: '900' }],
  swatch: null, swatchScale: 1, swatchScaleY: 1, cellFormats: {},
};
const yarns = [{ id: 'yarn', name: 'Test', denier: 300, rate: 100, gstPercent: 18, transportation: 10 }];
const page = { overrides: { paper: '0.25' }, gst: { paper: '5' }, weftDefaults: { 1: '0.5' } };
const rate = (s = sheet, p = page, y = yarns, global = '0.1') => calculateSalesRate(s, 'paper', y, p, global);
// Yarn cost 36.87 + 7.50 weaving = 44.37; GST 2.22 = 46.59.
assert.equal(rate().value, 46.59);
assert.equal(rate(sheet, { ...page, overrides: {} }).value, 54.46);
assert.equal(rate(sheet, { ...page, overrides: {}, weftDefaults: {} }).value, 41.86);
assert.equal(rate(sheet, { ...page, overrides: { paper: '0' }, gst: { paper: '0' } }).value, 36.87);
assert.equal(rate(sheet, { ...page, overrides: { paper: '' } }).value, null);
assert.equal(rate(sheet, { ...page, gst: {} }).value, null);
assert.match(rate(sheet, { ...page, gst: {} }).reason, /GST/);
assert.equal(rate(sheet, { ...page, error: 'Bad page' }).reason, 'Bad page');
assert.equal(calculateSalesRate(sheet, 'paper', yarns, { ...page, overrides: {}, weftDefaults: {} }, null, 'Bad global').reason, 'Bad global');
assert.equal(calculateSalesRate(sheet, 'paper', yarns, page, null, 'Bad global').value, 46.59);
assert.equal(rate(sheet, page, [{ ...yarns[0], rate: null }]).value, null);
assert.equal(rate({ ...sheet, warpRows: [{ ...sheet.warpRows[0], wpm: '' }] }).value, null);
assert.equal(rate({ ...sheet, weftRows: [{ ...sheet.weftRows[0], card: '' }] }).value, null);
assert.equal(rate({ ...sheet, details: { ...sheet.details, weftTotalCard: '1200' } }).value, 49.21);
const twoWeft = { ...sheet, weftRows: [sheet.weftRows[0], { ...sheet.weftRows[0], id: 'second' }] };
assert.equal(rate(twoWeft).value, 63.34); // total Average Pick = 60, not On Loom Pick 999
const unusedWeft = { ...sheet, weftRows: [sheet.weftRows[0], { ...row, id: 'unused' }] };
assert.equal(rate(unusedWeft).value, rate().value);
assert.equal(calculateSalesTotal(rate(unusedWeft).value, '100').value, 4659);
assert.equal(rate({ ...unusedWeft, weftRows: [sheet.weftRows[0], { ...row, yarn: 'Test', denier: '300' }] }).value, null);
assert.equal(rate({ ...unusedWeft, weftRows: [sheet.weftRows[0], { ...row, card: 'invalid' }] }).value, null);
const zeros = { ...sheet, warpRows: [{ ...sheet.warpRows[0], wpm: '0' }],
  edgeRows: { selvedge: { ...row }, lino: { ...row } }, weftRows: [{ ...sheet.weftRows[0], card: '0' }] };
assert.equal(rate(zeros, { ...page, overrides: { paper: '0' }, gst: { paper: '0' } }).value, 0);
assert.equal(calculateSalesTotal(46.59, '100').value, 4659);
assert.equal(calculateSalesTotal(46.59, '1.25').value.toFixed(2), '58.24');
assert.equal(calculateSalesTotal(46.59, '0').value, 0);
assert.equal(calculateSalesTotal(0, '100').value, 0);
for (const metres of ['', '.', '-1', 'NaN', 'Infinity', '1e3']) assert.equal(calculateSalesTotal(46.59, metres).value, null);
assert.equal(calculateSalesTotal(null, '0').value, null);

const doc = { id: 'paper', createdAt: '2026-10-30', updatedAt: '2026-10-30', sheet };
const beams = [{ id: 'beam-a', name: 'A', tabs: [{ id: 'main', name: 'Page 1' }] },
  { id: 'beam-b', name: 'B', tabs: [{ id: 'second-page', name: 'Page 1' }] }];
const saved = new Map([
  ['loom-paper-designs-v1:second-page', JSON.stringify({ version: 1, documents: [doc], activeId: null })],
  ['loom-sales-pick-charges-v1:second-page', JSON.stringify({ paper: '0.5' })],
  ['loom-sales-fabric-pricing-v1:second-page', JSON.stringify({ version: 1, gst: { paper: '18' }, weftDefaults: { 1: '1' } })],
]);
const storage = { getItem: key => saved.get(key) ?? null };
const keyA = JSON.stringify(['beam-a', 'main', 'paper']);
const keyB = JSON.stringify(['beam-b', 'second-page', 'paper']);
const metres = parseSalesMetres(JSON.stringify({ version: 1, metres: { [keyA]: '100', [keyB]: '25' } }));
const pricing = { yarns, currentPage: page, globalDefault: '0.1' };
const collect = (p = pricing) => collectSalesRows(beams, 'main', [doc], metres, storage, p);
let rows = collect().rows;
assert.deepEqual(rows.map(r => [r.key, r.metres, r.rate]), [[keyA, '100', 46.59], [keyB, '25', 61.21]]);
assert.deepEqual(rows.map(r => [r.beamId, r.pageId, r.designId]), [['beam-a', 'main', 'paper'], ['beam-b', 'second-page', 'paper']]);
const unusedRows = collectSalesRows(beams, 'main', [{ ...doc, sheet: unusedWeft }], metres, storage, pricing).rows;
assert.equal(unusedRows[0].rate, rows[0].rate);
const unusedHtml = renderToStaticMarkup(createElement(View, {
  rows: unusedRows, storageError: null, onMetresChange() {}, onOpenDesign() {},
}));
assert.match(unusedHtml, /₹46.59/);
assert.match(unusedHtml, /₹4659.00/);
// Recollect after reload, library edit, Page GST/default and override changes.
assert.deepEqual(collect().rows, rows);
assert.notEqual(collect({ ...pricing, yarns: [{ ...yarns[0], rate: 200 }] }).rows[0].rate, rows[0].rate);
assert.equal(collect({ ...pricing, currentPage: { ...page, gst: { paper: '0' } } }).rows[0].rate, 44.37);
saved.set('loom-sales-pick-charges-v1:second-page', '{}');
assert.equal(collect().rows[1].rate, 78.91);
saved.set('loom-sales-fabric-pricing-v1:second-page', JSON.stringify({ version: 1, gst: { paper: '0' }, weftDefaults: {} }));
assert.equal(collect({ ...pricing, globalDefault: '0' }).rows[1].rate, 36.87);
saved.set('loom-sales-fabric-pricing-v1:second-page', 'broken');
rows = collect().rows;
assert.equal(rows.length, 2);
assert.equal(rows[0].rate, 46.59);
assert.equal(rows[1].rate, null);
assert.match(rows[1].rateReason, /Pick Rate \/ GST settings for this page/);
const html = renderToStaticMarkup(createElement(View, { rows, storageError: null, onMetresChange() {}, onOpenDesign() {} }));
assert.match(html, /₹46.59/);
assert.match(html, /₹4659.00/);
assert.match(html, /Could not read the Pick Rate \/ GST settings for this page/);
assert.match(html, /value="25"/);
console.log('PASS: Sales table rate/total rendering, Page keys, canonical identifiers, metres reload, pricing refresh, precedence, zero and incomplete data.');

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const pricingOut = path.join(root, '.cache/sales-pricing-check.cjs');
const costOut = path.join(root, '.cache/sales-yarn-cost-check.cjs');
const pickOut = path.join(root, '.cache/sales-pick-charge-check.cjs');
const fabricOut = path.join(root, '.cache/sales-fabric-pricing-check.cjs');
const tableOut = path.join(root, '.cache/sales-costing-table-check.cjs');
const tabsOut = path.join(root, '.cache/sales-costing-keys-check.cjs');
const productionOut = path.join(root, '.cache/hourly-production-check.cjs');
await Promise.all([
  build({ entryPoints: [path.join(root, 'src/hourly-production.ts')], outfile: productionOut, bundle: true, platform: 'node', format: 'cjs' }),
  build({ entryPoints: [path.join(root, 'src/yarn-library-store.ts')], outfile: pricingOut, bundle: true, platform: 'node', format: 'cjs', external: ['react'] }),
  build({ entryPoints: [path.join(root, 'src/sales-yarn-cost.ts')], outfile: costOut, bundle: true, platform: 'node', format: 'cjs', external: ['react'] }),
  build({ entryPoints: [path.join(root, 'src/sales-pick-charges.ts')], outfile: pickOut, bundle: true, platform: 'node', format: 'cjs', external: ['react'] }),
  build({ entryPoints: [path.join(root, 'src/sales-fabric-pricing.ts')], outfile: fabricOut, bundle: true, platform: 'node', format: 'cjs', external: ['react'] }),
  build({ entryPoints: [path.join(root, 'src/sales-costing-store.ts')], outfile: tableOut, bundle: true, platform: 'node', format: 'cjs', external: ['react'] }),
  build({ entryPoints: [path.join(root, 'src/workspace-tabs.ts')], outfile: tabsOut, bundle: true, platform: 'node', format: 'cjs', external: ['react'] }),
]);
const { parseTransportation, parseYarnPricing, parseYarnLibrary, totalYarnRate } = require(pricingOut);
const { salesYarnCost, salesPaperCost } = require(costOut);
const { calculateWeavingCharge, parsePickCharges } = require(pickOut);
const { calculateFabricCost, calculateSheetFabricCost, calculateSalesMetreTotal, resolveFabricGst, resolvePickRate, parseFabricPricing } = require(fabricOut);
const { hourlyProduction } = require(productionOut);
assert.ok(Math.abs(hourlyProduction('600', 60) - 15.24) < 1e-10);
assert.equal(hourlyProduction('0', 60), 0);
for (const rpm of ['', undefined, '-1', 'abc', 'Infinity']) assert.equal(hourlyProduction(rpm, 60), null);
for (const pick of [0, -1, null, Infinity]) assert.equal(hourlyProduction('600', pick), null);
assert.deepEqual(parseFabricPricing(JSON.stringify({ version: 1, gst: {}, weftDefaults: {}, rpm: { a: '600', b: '' } })).rpm, { a: '600', b: '' });
assert.throws(() => parseFabricPricing(JSON.stringify({ version: 1, gst: {}, weftDefaults: {}, rpm: { a: '-5' } })));
assert.equal(resolveFabricGst(undefined), '5');
assert.equal(resolveFabricGst('0'), '0');
assert.equal(resolveFabricGst('12'), '12');
assert.equal(resolveFabricGst(''), '');
assert.equal(resolveFabricGst(undefined, '12', '18'), '12');
assert.equal(resolveFabricGst(undefined, undefined, '18'), '18');
assert.equal(resolveFabricGst('0', '12', '18'), '0');
assert.equal(resolveFabricGst('', '12', '18'), '');
assert.equal(resolveFabricGst(undefined, '0', '18'), '0');
assert.throws(() => parseFabricPricing(JSON.stringify({ version: 1, gst: {}, weftDefaults: {}, gstWeftDefaults: { 1: '101' } })));
assert.throws(() => parseFabricPricing(JSON.stringify({ version: 1, gst: {}, weftDefaults: {}, gstWeftDefaults: { 13: '5' } })));
const { collectSalesRows } = require(tableOut);
const { workspaceStorageKeys } = require(tabsOut);
assert.equal(calculateSalesMetreTotal(49.32, '10'), 493.2);
assert.equal(calculateSalesMetreTotal(49.32, '12.5'), 616.5);
assert.equal(calculateSalesMetreTotal(0.05, '.3'), 0.02);
assert.equal(calculateSalesMetreTotal(0, '10'), 0);
assert.equal(calculateSalesMetreTotal(49.32, '0'), 0);
for (const metres of ['', '.', '-1', 'Infinity', '1e3']) assert.equal(calculateSalesMetreTotal(49.32, metres), null);
assert.equal(calculateSalesMetreTotal(null, '10'), null);
assert.equal(calculateSalesMetreTotal(100000000000000, '100'), null);
assert.deepEqual(calculateFabricCost(39.47, 7.5, '5'), {
  subtotal: 46.97, gstAmount: 2.35, total: 49.32, reason: '₹46.97 Fabric Cost + 5% GST (₹2.35)',
});
assert.equal(calculateFabricCost(39.47, 7.5, '18').total, 55.42);
assert.equal(calculateFabricCost(39.47, 7.5, '0').total, 46.97);
assert.equal(calculateFabricCost(39.47, 7.5, '2.5').total, 48.14);
assert.equal(calculateFabricCost(0, 0, '5').total, 0);
assert.equal(calculateFabricCost(39.47, 7.5, '').subtotal, 46.97);
for (const gst of ['', undefined, '-1', '101', 'NaN']) assert.equal(calculateFabricCost(39.47, 7.5, gst).total, null);
assert.equal(calculateFabricCost(null, 7.5, '5').total, null);
assert.equal(calculateFabricCost(39.47, null, '5').total, null);
assert.equal(resolvePickRate('custom', 1, { custom: '0.75' }, { 1: '0.5' }, '0.25'), '0.75');
assert.equal(resolvePickRate('zero', 1, { zero: '0' }, { 1: '0.5' }, '0.25'), '0');
assert.equal(resolvePickRate('cleared', 1, { cleared: '' }, { 1: '0.5' }, '0.25'), '');
assert.equal(resolvePickRate('new', 1, {}, { 1: '0.5' }, '0.25'), '0.5');
assert.equal(resolvePickRate('new', 2, {}, { 1: '0.5' }, '0.25'), '0.25');
assert.equal(resolvePickRate('new', 1, {}, {}, null), '');
assert.deepEqual(parseFabricPricing('{"version":1,"gst":{"paper":"5"},"weftDefaults":{"1":"0.5"}}').gst, { paper: '5' });
for (const value of [
  { version: 1, gst: { paper: '101' }, weftDefaults: {} },
  { version: 1, gst: {}, weftDefaults: { 13: '0.25' } },
  { version: 1, gst: {}, weftDefaults: { 1: '' } },
]) assert.throws(() => parseFabricPricing(JSON.stringify(value)));
assert.equal(calculateWeavingCharge('0.25', 30).value, 7.5);
assert.equal(calculateWeavingCharge('0.25', 40).value, 10);
assert.equal(calculateWeavingCharge('0.125', 12.5).value, 1.5625);
assert.equal(calculateWeavingCharge('0', 30).value, 0);
assert.equal(calculateWeavingCharge('0.25', 0).value, 0);
for (const rate of ['', undefined, '-1', 'NaN', 'Infinity', '1e2']) assert.equal(calculateWeavingCharge(rate, 30).value, null);
for (const pick of [null, NaN, Infinity, -1]) assert.equal(calculateWeavingCharge('0.25', pick).value, null);
assert.deepEqual(parsePickCharges('{"paper-one":"0.25","paper-two":"0.5"}'), { 'paper-one': '0.25', 'paper-two': '0.5' });
assert.equal(totalYarnRate(parseYarnPricing('100', '18', '10')), 128);
assert.equal(totalYarnRate(parseYarnPricing('100', '18', '')), 118);
assert.equal(totalYarnRate(parseYarnPricing('100', '18', '0')), 118);
assert.equal(totalYarnRate(parseYarnPricing('0.10', '5', '0.01')), .12);
assert.equal(parseTransportation(''), null);
for (const invalid of ['-1', '1.234', 'Infinity', '1e3', 'abc']) assert.equal(typeof parseTransportation(invalid), 'string');
const legacy = parseYarnLibrary(JSON.stringify([{ id: 'old', name: 'Test', denier: 300, rate: 100, gstPercent: 18 }]));
assert.equal(totalYarnRate(legacy[0]), 118);
const yarns = parseYarnLibrary(JSON.stringify([
  { id: 'one', name: 'Test', denier: 300, rate: 100, gstPercent: 18, transportation: 10 },
  { id: 'two', name: 'Test', denier: 600, rate: 200, gstPercent: 18, transportation: 20 },
]));
assert.equal(totalYarnRate(yarns[0]), 128);
assert.equal(yarns[0].transportation, 10);
assert.equal(salesYarnCost({ yarn: ' TEST ', denier: '300.00' }, '0.100', yarns).value, 12.8);
assert.equal(salesYarnCost({ yarn: 'Test', denier: '600' }, .1, yarns).value, 25.6);
assert.equal(salesYarnCost({ yarn: 'Test', denier: '900' }, .1, yarns).value, null);
assert.equal(salesYarnCost({ yarn: 'Test', denier: '300' }, '', yarns).value, null);
assert.equal(salesYarnCost({ yarn: 'Test', denier: '300' }, null, yarns).value, null);
assert.equal(salesYarnCost({ yarn: 'Test', denier: '300' }, 0, yarns).value, 0);
assert.equal(salesYarnCost({ yarn: 'Missing', denier: '300' }, .1, yarns).value, null);
assert.equal(salesYarnCost({ yarn: 'Test', denier: '300' }, -1, yarns).value, null);
assert.equal(salesYarnCost({ yarn: 'Test', denier: '300' }, .1, [{ ...yarns[0], rate: null }]).value, null);
assert.throws(() => parseYarnLibrary(JSON.stringify([{ ...yarns[0], transportation: -1 }])));
assert.throws(() => parseYarnLibrary(JSON.stringify([{ ...yarns[0], transportation: '10' }])));
const empty = { yarn: '', denier: '', rxp: '', wpm: '', card: '' };
const sheet = {
  details: { width: '60', designHeight: '30', weftWastage: '10' },
  warpRows: [{ ...empty, yarn: 'Test', denier: '300', wpm: '0.220' }],
  edgeRows: { selvedge: { ...empty, yarn: 'Test', denier: '300', wpm: '0.002' }, lino: { ...empty } },
  weftRows: [{ ...empty, yarn: 'Test', denier: '300', card: '900' }],
};
// Warp 28.16 + Selvedge 0.26 + Weft 8.45; blank Lino contributes nothing.
assert.equal(salesPaperCost(sheet, yarns).value, 36.87);
assert.equal(salesPaperCost({ ...sheet, edgeRows: { ...sheet.edgeRows, lino: { ...empty, yarn: 'Missing', denier: '300', wpm: '0.01' } } }, yarns).value, null);
assert.equal(salesPaperCost({ ...sheet, weftRows: [{ ...sheet.weftRows[0], card: '' }] }, yarns).value, null);
assert.equal(calculateSheetFabricCost(sheet, yarns, '0.25', '5').total, 46.59);
assert.equal(calculateSheetFabricCost(sheet, yarns, '0.25', undefined).total, 46.59);
assert.equal(calculateSheetFabricCost(sheet, yarns, '0.25', '').total, null);
assert.equal(calculateSheetFabricCost(sheet, yarns, '0.25', '0').total, 44.37);
assert.equal(calculateSheetFabricCost({ ...sheet, details: { ...sheet.details, weftTotalCard: '1200' } }, yarns, '0.25', '5').total, 49.21);

const numbered = (row, id) => ({ ...row, id, marker: '1', rowLabel: '1' });
const fullSheet = {
  ...sheet, blankTemplateVersion: 1, weftFormulaVersion: 1,
  details: { brand: '', date: '2026-10-30', designNo: 'Same number', warp: '1', onLoomPick: '77', totalMeters: '100', referenceWpm: '', referenceWeight: '', warpNote: "Lino end's", weftTotalCard: null, ...sheet.details },
  warpRows: sheet.warpRows.map((row, i) => numbered(row, `warp${i}`)),
  weftRows: sheet.weftRows.map((row, i) => numbered(row, `weft${i}`)),
  edgeRows: Object.fromEntries(Object.entries(sheet.edgeRows).map(([kind, row]) => [kind, numbered(row, kind)])),
  swatch: null, swatchScale: 100, swatchScaleY: 100, cellFormats: {},
};
const doc = { id: 'same-id', sheet: fullSheet, createdAt: '2026-10-30T12:00:00Z', updatedAt: '2026-10-30T12:00:00Z' };
const beams = [
  { id: 'beam-a', name: 'A', tabs: [{ id: 'page-a', name: 'Page1' }, { id: 'page-b', name: 'Page2' }] },
  { id: 'beam-b', name: 'B', tabs: [{ id: 'page-c', name: 'Page1' }] },
];
const records = new Map();
const storage = { getItem: key => records.get(key) ?? null };
for (const id of ['page-b', 'page-c']) {
  records.set(workspaceStorageKeys(id).archive, JSON.stringify({ version: 1, activeId: doc.id, documents: [doc] }));
  records.set(workspaceStorageKeys(id).salesFabricPricing, JSON.stringify({ version: 1, gst: { [doc.id]: '0' }, weftDefaults: id === 'page-b' ? { 1: '0.5' } : {} }));
}
// Current-page values are live, including edits that have not reached browser storage.
const pricing = { yarns, currentPage: { overrides: { [doc.id]: '0.25' }, gst: { [doc.id]: '5' }, weftDefaults: { 1: '0.8' } }, globalDefault: '0.25', error: null };
let collected = collectSalesRows(beams, 'page-a', [doc], {}, storage, pricing);
assert.equal(collected.error, null);
assert.deepEqual(collected.rows.map(row => row.rate), [46.59, 51.87, 44.37]);
assert.equal(new Set(collected.rows.map(row => row.key)).size, 3);
collected = collectSalesRows(beams, 'page-a', [doc], {}, storage, { ...pricing, currentPage: { ...pricing.currentPage, gst: { [doc.id]: '0' } }, globalDefault: '0.5' });
assert.deepEqual(collected.rows.map(row => row.rate), [44.37, 51.87, 51.87]);
collected = collectSalesRows(beams, 'page-a', [doc], {}, storage, { ...pricing, globalError: 'Could not read the default Pick Rate for all papers.' });
assert.equal(collected.rows[0].rate, 46.59);
assert.equal(collected.rows[2].rate, null);
const gstDefaultsPricing = {
  ...pricing, globalGstDefault: '18',
  currentPage: { ...pricing.currentPage, gst: {}, gstWeftDefaults: { 1: '12' } },
};
collected = collectSalesRows(beams, 'page-a', [doc], {}, storage, gstDefaultsPricing);
assert.equal(collected.rows[0].rate, 49.69, 'Page/Weft GST must win over global GST');
collected = collectSalesRows(beams, 'page-a', [doc], {}, storage, {
  ...gstDefaultsPricing, currentPage: { ...gstDefaultsPricing.currentPage, gstWeftDefaults: {} },
});
assert.equal(collected.rows[0].rate, 52.36, 'Global GST applies across papers without explicit GST');
assert.equal(collected.rows[1].rate, 51.87, 'Other pages retain explicit zero GST');
collected = collectSalesRows(beams, 'page-a', [doc], {}, storage, {
  ...gstDefaultsPricing, globalGstError: 'GST storage unavailable',
  currentPage: { ...gstDefaultsPricing.currentPage, gstWeftDefaults: {} },
});
assert.equal(collected.rows[0].rate, null, 'Unreadable global GST must not silently become 5%');
collected = collectSalesRows(beams, 'page-a', [doc], {}, storage, { ...gstDefaultsPricing, globalGstError: 'GST storage unavailable' });
assert.equal(collected.rows[0].rate, 49.69, 'Scoped GST still works when global GST is unreadable');
records.set(workspaceStorageKeys('page-b').salesFabricPricing, '{bad json');
collected = collectSalesRows(beams, 'page-a', [doc], {}, storage, pricing);
assert.equal(collected.rows.length, 3, 'bad pricing must not hide its design');
assert.equal(collected.rows[1].rate, null);
assert.match(collected.error, /Page2/);
console.log('PASS: yarn/paper/table pricing, GST, weaving, manual total Card, decimal metres, zero/missing values, live edits, cross-page/beam defaults and corrupt-data protection.');

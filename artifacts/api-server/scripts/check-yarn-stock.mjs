import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { purchaseGrams, validPurchaseDate, stockSummary, samePurchase } from '../src/lib/yarn-stock.ts';

const schemas = await build({
  stdin: {
    contents: "export { AddYarnPurchaseBody, ListYarnPurchaseHistoryParams, SaveYarnCatalogueBody, GetYarnCatalogueResponse } from '@workspace/api-zod';",
    resolveDir: fileURLToPath(new URL('../', import.meta.url)),
  },
  platform: 'node', format: 'esm', bundle: true, write: false,
});
const { AddYarnPurchaseBody, ListYarnPurchaseHistoryParams, SaveYarnCatalogueBody, GetYarnCatalogueResponse } = await import(
  `data:text/javascript;base64,${Buffer.from(schemas.outputFiles[0].text).toString('base64')}`
);
const catalogueYarn = { id: 'kept-id', name: 'Navy Yarn', denier: 75, filament: '072', tpm: '1200 S', rate: 150, gstPercent: 5, color: 'Navy', shadeNo: '0042', lotNo: '0007/a' };
assert.deepEqual(GetYarnCatalogueResponse.parse({ revision: 2, yarns: [catalogueYarn] }).yarns[0], catalogueYarn);
for (const field of ['filament', 'tpm', 'color', 'shadeNo', 'lotNo']) {
  assert.equal(SaveYarnCatalogueBody.safeParse({ expectedRevision: 2, yarns: [{ ...catalogueYarn, [field]: 'x'.repeat(101) }] }).success, false);
  assert.equal(SaveYarnCatalogueBody.safeParse({ expectedRevision: 2, yarns: [{ ...catalogueYarn, [field]: 42 }] }).success, false);
}
assert.equal(SaveYarnCatalogueBody.safeParse({ expectedRevision: 2, yarns: [{ ...catalogueYarn, color: '', shadeNo: '', lotNo: '' }] }).success, true);
for (const [kg, grams] of [[.001, 1], [.1, 100], [.2, 200], [12.345, 12345], [1000000, 1000000000]]) {
  assert.equal(purchaseGrams(kg), grams);
}
for (const invalid of [0, -1, .0001, 1.0001, NaN, Infinity, 1000000.001]) assert.equal(purchaseGrams(invalid), null);
const sum = [10.125, 20.25, .001, .1, .2].map(purchaseGrams).reduce((a, b) => a + b, 0);
assert.deepEqual(stockSummary('yarn-1', sum, 5), { yarnId: 'yarn-1', purchasedKg: 30.676, usedKg: 0, availableKg: 30.676, entryCount: 5 });
assert.equal(validPurchaseDate('2024-02-29'), true);
for (const date of ['2025-02-29', '2026-02-31', '2026-13-01', '2026-11-31', '2026-1-01', 'yesterday', '1899-12-31']) assert.equal(validPurchaseDate(date), false);
const body = { quantityKg: 12.345, purchasedOn: '2026-11-25', note: 'Lot A', requestId: '65e16147-a69b-46e9-bf01-6db6934e285e' };
assert.equal(AddYarnPurchaseBody.safeParse(body).success, true);
assert.equal(typeof AddYarnPurchaseBody.parse(body).purchasedOn, 'string', 'Dates remain calendar dates, never timezone-converted Date objects');
assert.equal(AddYarnPurchaseBody.safeParse({ ...body, quantityKg: 0 }).success, false);
assert.equal(AddYarnPurchaseBody.safeParse({ ...body, note: 'x'.repeat(301) }).success, false);
assert.equal(AddYarnPurchaseBody.safeParse({ ...body, requestId: 'no-unique-key' }).success, false);
assert.equal(ListYarnPurchaseHistoryParams.safeParse({ stockYarnId: 'yarn-1', historyPage: '2' }).success, true);
assert.equal(ListYarnPurchaseHistoryParams.safeParse({ stockYarnId: 'yarn-1', historyPage: '0' }).success, false);
const purchase = { yarnId: 'yarn-1', quantityGrams: 12000, purchasedOn: '2026-11-25', note: 'Lot B' };
assert.equal(samePurchase(purchase, { ...purchase }), true);
for (const change of [{ yarnId: 'yarn-2' }, { quantityGrams: 13000 }, { purchasedOn: '2026-11-26' }, { note: 'Another lot' }]) {
  assert.equal(samePurchase(purchase, { ...purchase, ...change }), false);
}
console.log('PASS: exact kilogram totals, three decimal places, real calendar dates, unchanged retry matching, pagination and Used=0.');

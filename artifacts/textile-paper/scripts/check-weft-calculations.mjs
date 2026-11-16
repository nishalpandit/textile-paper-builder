import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/weft-calculations-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/weft-calculations.ts')], outfile,
  bundle: true, platform: 'node', format: 'cjs',
});
const { calculateAveragePick, calculateWeft, migrateWeftCard } = require(outfile);
const { averagePickFromCard, cardFromAveragePick, roundAveragePick } = require(outfile);
assert.equal(averagePickFromCard('900', '30'), '30');
assert.equal(averagePickFromCard('900', '60'), '15');
assert.equal(averagePickFromCard('100', '30'), '3.25');
assert.equal(roundAveragePick('90.543'), '90.5');
assert.equal(roundAveragePick('90.75'), '90.75');
assert.equal(cardFromAveragePick('30', '30'), '900');
for (const height of ['', '0', '-2', 'abc']) {
  assert.equal(averagePickFromCard('900', height), '');
  assert.equal(cardFromAveragePick('30', height), '');
}
assert.equal(calculateAveragePick('900', '30').value, 30);
assert.equal(calculateAveragePick('900', '60').value, 15);
assert.equal(calculateAveragePick('7200', '30').value, 240);
assert.equal(calculateAveragePick('0', '30').value, 0);
assert.equal(calculateAveragePick('', '30').value, null);
assert.equal(calculateAveragePick('900', '0').value, null);
assert.equal(calculateAveragePick('900', '').value, null);
assert.equal(calculateAveragePick('900abc', '30').value, null);
const details = { designHeight: '30', width: '62', weftWastage: '10' };
const row = { card: '900', denier: '300', rxp: '999', wpm: '999' };
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);
assert.equal(calculateWeft(row, details).averagePick, 30);
close(calculateWeft(row, details).wpm, 0.0682);
close(calculateWeft(row, { ...details, weftWastage: '5' }).wpm, 0.0651);
close(calculateWeft(row, { ...details, weftWastage: '0' }).wpm, 0.062);
close(calculateWeft(row, { ...details, weftWastage: '12.5' }).wpm, 0.06975);
close(calculateWeft(row, { ...details, width: '60' }).wpm, 0.066);
close(calculateWeft(row, { ...details, designHeight: '15' }).wpm, 0.1364);
close(calculateWeft({ ...row, card: '1800' }, details).wpm, 0.1364);
close(calculateWeft({ ...row, denier: '150' }, details).wpm, 0.0341);
close(calculateWeft({ ...row, card: '901' }, details).averagePick, 901 / 30);
assert.equal(calculateWeft({ card: '0', denier: '300' }, details).wpm, 0);
assert.deepEqual(calculateWeft({ card: '', denier: '' }, details), { averagePick: null, wpm: null, error: null });
for (const key of ['designHeight', 'width', 'weftWastage']) {
  for (const invalid of ['', '-1', 'NaN', 'Infinity', '30abc', '1/2']) {
    const result = calculateWeft(row, { ...details, [key]: invalid });
    assert.equal(result.wpm, null, `${key}: ${invalid}`);
    assert.ok(result.error);
  }
}
for (const key of ['designHeight', 'width']) {
  assert.ok(calculateWeft(row, { ...details, [key]: '0' }).error);
}
for (const key of ['card', 'denier']) {
  for (const invalid of ['', '-1', 'NaN', 'Infinity', '30abc']) {
    assert.ok(calculateWeft({ ...row, [key]: invalid }, details).error);
  }
}
assert.ok(calculateWeft({ ...row, denier: '0' }, details).error);
assert.equal(calculateWeft({ ...row, denier: '' }, details).averagePick, 30, 'Average Pick is independent of Denier');
const legacy = { ...row, card: '', rxp: '30', rowLabel: '1/2/3' };
assert.deepEqual(migrateWeftCard(legacy, '30'), { ...legacy, card: '900' });
assert.equal(legacy.card, '', 'migration does not mutate saved data');
assert.equal(migrateWeftCard(row, '15'), row, 'explicit Card remains authoritative');
assert.equal(migrateWeftCard(legacy, '0'), legacy, 'invalid height cannot invent Card');
assert.equal(migrateWeftCard({ ...legacy, rxp: '' }, '30').card, '');
console.log('PASS: Weft Average Pick, 0/5/10/12.5% wastage, all input dependencies, invalid/zero inputs, full precision and legacy Card migration.');

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const viteRequire = createRequire(require.resolve('vite/package.json'));
const { build } = viteRequire('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/wpm-calculations-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/wpm-calculations.ts')],
  outfile, bundle: true, platform: 'node', format: 'cjs',
});
const { calculateWpm, hydrateWpm, syncSelvedge } = require(outfile);

assert.equal(calculateWpm('168', '85', '62'), '0.108');
assert.equal(calculateWpm('30', '300', '62'), '0.068');
assert.equal(calculateWpm('70', '300', '62'), '0.159');
assert.equal(calculateWpm('', '300', '62'), '');
assert.equal(calculateWpm('30', '', '62'), '');
assert.equal(calculateWpm('30', '300', '0'), '');
assert.equal(calculateWpm('-1', '300', '62'), '');
assert.deepEqual(hydrateWpm('70', '300', '62', '0.068'), { wpm: '0.159', wpmManual: false },
  'legacy automatic values are recalculated using current row inputs');
assert.deepEqual(hydrateWpm('', '38', '62', '0.003'), { wpm: '0.003', wpmManual: true },
  'an existing manual value stays when row inputs are not enough to calculate');
assert.deepEqual(hydrateWpm('30', '300', '62', '0.200', true), { wpm: '0.200', wpmManual: true },
  'manual W.P/M overrides survive reload');
assert.deepEqual(hydrateWpm('30', '300', '62', '0.200', false), { wpm: '0.068', wpmManual: false },
  'automatic rows recalculate on reload');

const edge = { card: '288', rxp: '12', denier: '150', wpm: '', wpmManual: false };
const synced = syncSelvedge(edge);
assert.equal(synced.rxp, '288', 'Selvedge R×P mirrors Card, without dividing by height');
assert.equal(synced.wpm, '0.005', '288 total ends × 150 Denier × 1.10 / 9000000 = 0.00528 kg/m, without fabric width');
assert.equal(syncSelvedge({ ...synced, card: '100' }, true).rxp, '100');
assert.equal(syncSelvedge({ ...synced, card: '576' }, true).wpm, '0.011');
assert.equal(syncSelvedge({ ...synced, card: '' }, true).wpm, '');
assert.equal(syncSelvedge({ ...synced, card: '' }, true).rxp, '');
assert.equal(syncSelvedge({ ...synced, card: '0' }, true).wpm, '0.000');
assert.equal(syncSelvedge({ ...synced, denier: '200' }, true).wpm, '0.007');
assert.equal(syncSelvedge({ ...synced, denier: '' }, true).wpm, '');
assert.equal(syncSelvedge({ ...synced, card: '-1' }, true).wpm, '');
assert.equal(syncSelvedge({ ...synced, wpm: '0.500', wpmManual: true }).wpm, '0.500');
assert.equal(syncSelvedge({ ...synced, wpm: '0.500', wpmManual: true }, true).wpm, synced.wpm);
assert.equal(syncSelvedge({ ...synced, wpm: '0.327', wpmManual: false }).wpm, '0.005', 'reload replaces the old automatic width-multiplied weight');
assert.deepEqual(syncSelvedge(JSON.parse(JSON.stringify(synced))), synced, 'reload preserves synced values');
console.log('PASS: fixed 10% W.P/M formula, three-place rounding, missing-input handling, legacy migration and manual overrides.');
console.log('PASS: Selvedge weighs only total CARD ends, keeps 10% allowance, recalculates Card/Denier, and preserves manual/blank/zero/reload behavior.');
const lino = { card: '48', rxp: '999', denier: '270', wpm: '', wpmManual: false };
const linoSynced = syncSelvedge(lino);
assert.equal(linoSynced.rxp, '48', 'Lino mirrors its own Card, using the same edge formula');
assert.equal(linoSynced.wpm, '0.002', '48 × 270 × 1.10 / 9000000 = 0.001584 kg/m');
assert.equal(syncSelvedge({ ...linoSynced, card: '96' }, true).wpm, '0.003');
assert.equal(syncSelvedge({ ...linoSynced, denier: '150' }, true).wpm, '0.001');
assert.equal(syncSelvedge({ ...linoSynced, card: '' }, true).rxp, '');
assert.equal(syncSelvedge({ ...linoSynced, card: '' }, true).wpm, '');
assert.equal(syncSelvedge({ ...linoSynced, denier: '' }, true).wpm, '');
assert.equal(syncSelvedge({ ...linoSynced, card: '0' }, true).wpm, '0.000');
assert.deepEqual(syncSelvedge(JSON.parse(JSON.stringify(linoSynced))), linoSynced);
assert.equal(syncSelvedge({ ...linoSynced, wpm: '0.250', wpmManual: true }).wpm, '0.250');
assert.equal(syncSelvedge({ ...linoSynced, wpm: '', wpmManual: false }, true).wpm, linoSynced.wpm);
assert.equal(syncSelvedge({ ...linoSynced, wpm: '0.098', wpmManual: false }).wpm, '0.002', 'reload corrects the old width-multiplied Lino weight');
console.log('PASS: Lino uses the same Card/R×P and weight rules, recalculation, manual override, clearing and reload.');

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const viteRequire = createRequire(require.resolve('vite/package.json'));
const { build } = viteRequire('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/warp-calculations-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/warp-calculations.ts')],
  outfile, bundle: true, platform: 'node', format: 'cjs',
});
const { calculateWarpCard, migrateLegacyWarpMarker, nextWarpMarker, warpRowMarker } = require(outfile);

assert.equal(calculateWarpCard('62', '168'), '10416');
assert.equal(calculateWarpCard('70', '168'), '11760', 'changing WIDTH updates Warp ends');
assert.equal(calculateWarpCard('62', '170'), '10540', 'changing Warp 1 R × P updates Warp ends');
assert.equal(calculateWarpCard('62', '168.5'), '10447', 'Warp ends round to a whole count');
assert.equal(calculateWarpCard('', '168'), '');
assert.equal(calculateWarpCard('62', ''), '');
assert.equal(calculateWarpCard('0', '168'), '');
assert.equal(calculateWarpCard('62', '-1'), '');
assert.equal(warpRowMarker('', 0), '');
assert.equal(warpRowMarker('', 1), '2');
assert.equal(warpRowMarker('A', 1), 'A', 'custom Warp labels remain intact');
assert.equal(migrateLegacyWarpMarker('0'), '1');
assert.equal(migrateLegacyWarpMarker('A'), 'A');
assert.equal(nextWarpMarker(['1', '2', '3']), '4');
assert.equal(nextWarpMarker(['1', '3']), '4', 'new rows avoid duplicate numeric labels after a deletion');
assert.equal(nextWarpMarker(['A', 'B', 'C']), '4');

console.log('PASS: Warp CARD formula, row marker defaults, custom labels and next-row numbering.');

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const viteRequire = createRequire(require.resolve('vite/package.json'));
const { build } = viteRequire('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/fill-guide-check.cjs');
await build({ entryPoints: [path.join(root, 'src/fill-guide-steps.ts')], outfile, bundle: true, platform: 'node', format: 'cjs' });
const { buildFillSteps, resolveFillStep } = require(outfile);
const steps = buildFillSteps(['warp-a', 'warp-b'], ['weft-a']);
assert.deepEqual(steps.map((step) => step.id), [
  'design', 'width', 'warp-a:rxp', 'warp-a:yarn', 'warp-b:rxp', 'warp-b:yarn',
  'selvedge:card', 'selvedge:yarn', 'lino:card', 'lino:yarn', 'height',
  'weft-a:card', 'weft-a:yarn',
], 'guide completes Warp first, then Weft, exactly in the user-specified order');
assert.equal(steps[0].selector, 'textarea[aria-label="Design number"]');
assert.match(steps[1].help, /inches/);
assert.match(steps[2].selector, /aria-label="Warp 1 R x P"/, 'Width advances directly to Warp 1 R × P');
assert.equal(steps[3].id, 'warp-a:yarn', 'Warp yarn follows R × P');
assert.match(steps.find((step) => step.id === 'height').help, /inches/);
assert.equal(new Set(steps.map((step) => step.id)).size, steps.length);
assert.equal(steps.filter((step) => step.id === 'weft-a:card').length, 1);
assert(!steps.some((step) => step.id === 'warp-a:card'), 'first Warp Card is calculated, not a guide input');
assert(!steps.some((step) => step.id.endsWith(':denier')), 'library selection fills Denier, so there is no separate Denier guide step');
assert(!steps.some((step) => /W.P\/M| R x P/.test(step.selector) && !step.id.endsWith(':rxp')));
assert.equal(steps.at(-1).id, 'weft-a:yarn');
const removed = buildFillSteps(['warp-b'], ['weft-a', 'weft-b']);
assert(!removed.some((step) => step.id.startsWith('warp-a:')));
assert.equal(removed.find((step) => step.id === 'warp-b:yarn').title, 'Warp 1 · Yarn name');
assert(removed.some((step) => step.id === 'weft-b:card'));
const single = buildFillSteps(['warp-a'], ['weft-a']);
assert.equal(single[resolveFillStep(single, steps, 'warp-b:rxp')].id, 'selvedge:card',
  'deleting the targeted row advances to the next surviving step, not Design No.');
assert.equal(steps[resolveFillStep(steps, single, 'warp-a:rxp')].id, 'warp-a:rxp',
  'adding a row preserves the active field');
assert.equal(single[resolveFillStep(single, steps, 'warp-a:yarn')].id, 'warp-a:yarn');
assert.deepEqual(removed.slice(-4).map((step) => step.id), ['weft-a:card', 'weft-a:yarn', 'weft-b:card', 'weft-b:yarn']);
console.log('PASS: guide starts at Design No., uses inches, follows editable inputs, keeps stable row IDs and adapts to added/deleted rows.');

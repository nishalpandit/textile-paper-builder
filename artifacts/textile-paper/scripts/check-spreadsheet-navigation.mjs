import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const viteRequire = createRequire(require.resolve('vite/package.json'));
const { build } = viteRequire('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/spreadsheet-navigation-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/spreadsheet-navigation.ts')],
  outfile, bundle: true, platform: 'node', format: 'cjs',
});
const { spreadsheetTarget, shouldDeferYarnEnter } = require(outfile);
assert.equal(shouldDeferYarnEnter('Kota', ['Kota', 'Kota Red']), false, 'an exact choice advances even when longer names share its prefix');
assert.equal(shouldDeferYarnEnter('Ko', ['Kota', 'Kota Red']), true, 'partial typing still lets Enter accept a native suggestion');
const variants = ['Kota — Denier 60', 'Kota — Denier 150'];
assert.equal(shouldDeferYarnEnter('Kota', variants, 'Kota'), false, 'accepted Denier variant advances after display returns to the plain name');
assert.equal(shouldDeferYarnEnter('Kota', variants), true, 'ambiguous unselected name still permits choosing a Denier variant');
assert.equal(shouldDeferYarnEnter('Ko', variants, 'Kota'), true, 'editing a selected name back to a prefix requires a new selection');
assert.equal(shouldDeferYarnEnter(' kota ', variants, 'Kota'), false);
assert.equal(shouldDeferYarnEnter('Custom yarn', variants), false);
assert.equal(shouldDeferYarnEnter('', variants), false);
const rows = [[0, 1, 3, 4], [3, 4], [1, 3], [0, 2, 4], [2, 4]];
assert.deepEqual(spreadsheetTarget(rows, 0, 3, 'Enter'), { rowIndex: 1, cellIndex: 3 });
assert.deepEqual(spreadsheetTarget(rows, 1, 3, 'ArrowDown'), { rowIndex: 2, cellIndex: 3 });
assert.deepEqual(spreadsheetTarget(rows, 2, 3, 'ArrowUp'), { rowIndex: 1, cellIndex: 3 });
assert.deepEqual(spreadsheetTarget(rows, 0, 1, 'ArrowRight', true), { rowIndex: 0, cellIndex: 3 });
assert.deepEqual(spreadsheetTarget(rows, 0, 3, 'ArrowLeft', true), { rowIndex: 0, cellIndex: 1 });
assert.equal(spreadsheetTarget(rows, 0, 1, 'ArrowRight', false), null, 'left/right still move the caret inside text');
assert.deepEqual(spreadsheetTarget(rows, 0, 4, 'ArrowRight', true), { rowIndex: 1, cellIndex: 3 }, 'moves to the next row at the row edge');
assert.deepEqual(spreadsheetTarget(rows, 0, 0, 'ArrowUp'), null);
assert.deepEqual(spreadsheetTarget(rows, 4, 4, 'Enter'), null);
assert.deepEqual(spreadsheetTarget([[0], [], [2]], 0, 0, 'Enter'), { rowIndex: 2, cellIndex: 2 }, 'skips spacer rows without editable cells');
console.log('PASS: Enter/down/up moves between rows, left/right moves between cells at text boundaries, caret movement stays native, and blank/spacer rows are skipped.');

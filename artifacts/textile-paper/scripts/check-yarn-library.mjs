import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const viteRequire = createRequire(require.resolve('vite/package.json'));
const { build } = viteRequire('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/yarn-library-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/yarn-library-store.ts')],
  outfile, bundle: true, platform: 'node', format: 'cjs',
  external: ['react'],
});
const { normalizeYarnName, formatNewYarnName, formatYarnNameInput, validateYarnName, parseYarnLibrary, parseYarnPricing, validateYarnPricing, totalYarnRate, parseDenier, validateDenier, applyLibraryYarn, getYarnSuggestions, normalizeYarnAttributes, validateYarnAttributes } = require(outfile);
const attrs = { filament: ' 072 ', tpm: ' 1200 S ', color: ' Navy Blue ', shadeNo: ' 0042-A ', lotNo: ' 0007/b ' };
const expectedAttrs = { filament: '072', tpm: '1200 S', color: 'Navy Blue', shadeNo: '0042-A', lotNo: '0007/b' };
assert.deepEqual(normalizeYarnAttributes(attrs), expectedAttrs, 'Trim attributes without changing identifiers or leading zeros');
assert.deepEqual(normalizeYarnAttributes({}), {}, 'Legacy records retain their original shape');
assert.equal(validateYarnAttributes(expectedAttrs), null);
for (const field of ['filament', 'tpm', 'color', 'shadeNo', 'lotNo']) {
  assert.ok(validateYarnAttributes({ [field]: 'x'.repeat(101) }));
  assert.ok(validateYarnAttributes({ [field]: 42 }));
  assert.throws(() => parseYarnLibrary(JSON.stringify([{ id: 'invalid', name: 'Invalid', [field]: 42 }])));
}
const detailedYarn = { id: 'retained-yarn-id', name: 'Sample Yarn', denier: 75, rate: 150, gstPercent: 5, ...attrs };
assert.deepEqual(parseYarnLibrary(JSON.stringify([detailedYarn])), [{ ...detailedYarn, ...expectedAttrs }], 'Metadata survives save/reload with the same yarn ID and prices');
assert.equal(normalizeYarnName('  CREAM   HSY-300  '), 'CREAM HSY-300');
assert.equal(formatNewYarnName('  lICHI cRIME  '), 'Lichi Crime');
assert.equal(formatNewYarnName('80 / 72 ROTO'), '80 / 72 Roto');
assert.equal(formatYarnNameInput('vISCOSS '), 'Viscoss ', 'typing preserves the space for the next word');
assert.equal(formatYarnNameInput('vISCOSS cRIME'), 'Viscoss Crime');
let typed = '';
for (const character of 'viscoss crime') typed = formatYarnNameInput(typed + character);
assert.equal(typed, 'Viscoss Crime', 'character-by-character typing uses title case');
const yarns = [{ id: 'one', name: 'CREAM HSY-300' }, { id: 'two', name: '80 / 72 ROTO' }];
const nameYarns = yarns.map((yarn) => ({ ...yarn, denier: null }));
assert.equal(validateYarnName(nameYarns, '  ', null), 'Enter a yarn name.');
assert.equal(validateYarnName(nameYarns, 'cream hsy-300', null), 'This yarn name and Denier are already in the library.');
assert.equal(validateYarnName(nameYarns, ' CREAM   HSY-300 ', null), 'This yarn name and Denier are already in the library.');
assert.equal(validateYarnName(nameYarns, 'cream hsy-300', null, 'one'), null);
assert.equal(validateYarnName(nameYarns, 'Cotton 40', null), null);
const migrated = yarns.map((yarn) => ({ ...yarn, name: formatNewYarnName(yarn.name), denier: null, rate: null, gstPercent: null }));
assert.deepEqual(parseYarnLibrary(JSON.stringify(yarns)), migrated);
assert.deepEqual(parseYarnLibrary(JSON.stringify(migrated)), migrated);
assert.deepEqual(parseYarnLibrary(null), []);
const mainTextLibrary = [
  { id: 'main-55', name: '50/600 POLYESTER', denier: '55', rate: '200', gst: '5' },
  { id: 'main-30', name: '50/600 POLYESTER', denier: '30.00', rate: '102', gst: '5' },
  { id: 'main-blank', name: 'Old Unpriced', denier: '', rate: '', gst: '' },
];
assert.deepEqual(parseYarnLibrary(JSON.stringify(mainTextLibrary)), [
  { id: 'main-55', name: '50/600 Polyester', denier: 55, rate: 200, gstPercent: 5 },
  { id: 'main-30', name: '50/600 Polyester', denier: 30, rate: 102, gstPercent: 5 },
  { id: 'main-blank', name: 'Old Unpriced', denier: null, rate: null, gstPercent: null },
], 'main-app text schema migrates without losing names, Denier variants, prices or GST');
assert.equal(totalYarnRate(parseYarnLibrary(JSON.stringify(mainTextLibrary))[0]), 210);
for (const invalid of ['{', '{}', '[null]', '[{"id":"x","name":""}]',
  '[{"id":"x","name":"A"},{"id":"x","name":"B"}]',
  '[{"id":"x","name":"A"},{"id":"y","name":"a"}]']) {
  assert.throws(() => parseYarnLibrary(invalid));
}
assert.deepEqual(yarns, [{ id: 'one', name: 'CREAM HSY-300' }, { id: 'two', name: '80 / 72 ROTO' }]);
const many = Array.from({ length: 1000 }, (_, i) => ({ id: `id-${i}`, name: `Yarn ${i}` }));
assert.equal(parseYarnLibrary(JSON.stringify(many)).length, 1000);
assert.deepEqual(parseYarnPricing('200', '5'), { rate: 200, gstPercent: 5 });
assert.deepEqual(parseYarnPricing('0', '0'), { rate: 0, gstPercent: 0 });
assert.equal(totalYarnRate({ rate: 200, gstPercent: 5 }), 210);
assert.equal(totalYarnRate({ rate: 123.45, gstPercent: 18 }), 145.67);
assert.equal(totalYarnRate({ rate: 0.1, gstPercent: 5 }), 0.11);
assert.equal(totalYarnRate({ rate: 42.5, gstPercent: 0 }), 42.5);
assert.equal(totalYarnRate(migrated[0]), null);
for (const [rate, gst] of [['', '5'], ['20', ''], ['-1', '5'], ['1e3', '5'],
  ['Infinity', '5'], ['NaN', '5'], ['1.234', '5'], ['1', '100.01'], ['1', '-1'],
  ['1000000001', '0'], ['1', '5.123'], ['abc', '5'], ['0x10', '5']]) {
  assert.equal(typeof parseYarnPricing(rate, gst), 'string', `${rate}, ${gst} must be rejected`);
}
assert.ok(validateYarnPricing({ rate: Infinity, gstPercent: 0 }));
assert.ok(validateYarnPricing({ rate: 1, gstPercent: NaN }));
const priced = [{ ...yarns[0], denier: 300, rate: 200, gstPercent: 5 }, migrated[1]];
assert.deepEqual(parseYarnLibrary(JSON.stringify(priced)), priced.map((yarn) => ({ ...yarn, name: formatNewYarnName(yarn.name) })));
const selectionYarns = [...priced, { id: 'silk', name: 'Silk', denier: 75.5, rate: 100, gstPercent: 5 }];
const variants = [
  { id: 'poly-55', name: '50/600 POLYESTER', denier: 55, rate: 200, gstPercent: 12 },
  { id: 'poly-30', name: '50/600 POLYESTER', denier: 30, rate: 102, gstPercent: 5 },
];
assert.deepEqual(parseYarnLibrary(JSON.stringify(variants)), variants.map((yarn) => ({ ...yarn, name: formatNewYarnName(yarn.name) })), 'same name with distinct Denier survives reload');
assert.equal(validateYarnName(variants, '50/600 polyester', 75), null);
assert.ok(validateYarnName(variants, ' 50/600   polyester ', 30));
assert.equal(validateYarnName(variants, '50/600 polyester', 55, 'poly-55'), null);
assert.ok(validateYarnName(variants, '50/600 polyester', 30, 'poly-55'), 'editing into another variant is blocked');
assert.throws(() => parseYarnLibrary(JSON.stringify([...variants, { ...variants[0], id: 'duplicate' }])));
const suggestions = getYarnSuggestions(variants);
assert.equal(new Set(suggestions.map((yarn) => yarn.value)).size, 2);
assert.ok(suggestions[0].value.includes('55') && suggestions[1].value.includes('30'));
assert.equal(getYarnSuggestions(priced)[0].value, priced[0].name, 'unique names keep familiar suggestions');
const collisionYarns = [...variants, { ...variants[0], id: 'literal', name: suggestions[0].value }];
assert.equal(new Set(getYarnSuggestions(collisionYarns).map((yarn) => yarn.value)).size, 3, 'literal names cannot collide with variant suggestions');
for (const kind of ['warp', 'weft']) {
  const row = { id: kind, yarn: 'Custom yarn', denier: '85', rxp: '30', wpm: '0.068', card: '900' };
  const selected = applyLibraryYarn(row, 'CREAM HSY-300', selectionYarns);
  assert.deepEqual(selected, { ...row, yarn: 'CREAM HSY-300', denier: '300' }, `${kind}: selection copies Denier only`);
  assert.equal(applyLibraryYarn(selected, 'Silk', selectionYarns).denier, '75.5', `${kind}: changing yarn replaces Denier`);
  assert.equal(applyLibraryYarn(row, ' cream   hsy-300 ', selectionYarns).denier, '300');
  assert.equal(applyLibraryYarn(row, 'CREAM', selectionYarns).denier, '85', 'partial input keeps manual Denier');
  assert.equal(applyLibraryYarn(row, 'Custom', selectionYarns).denier, '85', 'custom names keep manual Denier');
  assert.equal(applyLibraryYarn(row, '80 / 72 ROTO', selectionYarns).denier, '', 'unconfigured Denier clears unrelated previous value');
  assert.equal(row.denier, '85', 'source row is not mutated');
  assert.deepEqual(JSON.parse(JSON.stringify(selected)), selected, 'selection is saved with the sheet');
  for (const suggestion of suggestions) {
    const result = applyLibraryYarn(row, suggestion.value, variants);
    assert.equal(result.yarn, '50/600 POLYESTER', 'variant suffix is not written on paper');
    assert.equal(result.denier, String(suggestion.denier), `${kind}: selected variant copies its own Denier`);
    assert.equal(result.card, row.card, 'variant selection does not modify calculations');
  }
  assert.equal(applyLibraryYarn(row, '50/600 POLYESTER', variants).denier, '85', 'ambiguous bare name cannot choose the first variant');
  const variantRow = { ...row, denier: '30' };
  assert.equal(applyLibraryYarn(variantRow, '50/600 polyester', variants).denier, '30');
}
assert.deepEqual(parseYarnLibrary(JSON.stringify([{ ...yarns[0], rate: 200, gstPercent: 5 }])),
  [{ ...yarns[0], name: formatNewYarnName(yarns[0].name), rate: 200, gstPercent: 5, denier: null }], 'priced entries from before Denier retain all pricing');
assert.equal(parseDenier('300', true), 300);
assert.equal(parseDenier('75.5'), 75.5);
assert.equal(parseDenier(''), null);
assert.equal(typeof parseDenier('', true), 'string');
for (const value of ['0', '-1', 'abc', '1e3', 'Infinity', 'NaN', '1.234', '1000000001']) {
  assert.equal(typeof parseDenier(value), 'string');
}
assert.ok(validateDenier(Infinity));
for (const denier of [-1, 0, '300', 1.234]) {
  assert.throws(() => parseYarnLibrary(JSON.stringify([{ ...priced[0], denier }])));
}
for (const pricing of [{ rate: -1 }, { rate: '200' }, { gstPercent: 101 }, { gstPercent: '5' },
  { rate: 1.001 }, { gstPercent: 1.001 }]) {
  assert.throws(() => parseYarnLibrary(JSON.stringify([{ ...yarns[0], ...pricing }])));
}
// Exercise hook mutations and storage failure protection with a minimal hook harness.
const hookOut = path.join(root, '.cache/yarn-library-hook-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/yarn-library-store.ts')], outfile: hookOut,
  bundle: true, platform: 'node', format: 'cjs',
  plugins: [{
    name: 'hook-harness',
    setup(builder) {
      builder.onResolve({ filter: /^react$/ }, () => ({ path: 'react', namespace: 'harness' }));
      builder.onLoad({ filter: /.*/, namespace: 'harness' }, () => ({
        contents: `export const useEffect = () => {};
          export const useState = (init) => {
            if (!globalThis.harnessInitialized) {
              globalThis.harnessState = typeof init === 'function' ? init() : init;
              globalThis.harnessInitialized = true;
            }
            return [globalThis.harnessState, (next) => {
              globalThis.harnessState = typeof next === 'function' ? next(globalThis.harnessState) : next;
            }];
          };`,
      }));
    },
  }],
});
const { useYarnLibrary, yarnLibraryStorageKey } = require(hookOut);
let stored = JSON.stringify(yarns);
let failWrite = false;
globalThis.localStorage = {
  getItem(key) {
    // This harness exercises mutations of an already-migrated catalogue.
    // Incremental default catalogue migrations have their own regression suite.
    if (/^loom-yarn-(?:catalog|spun-catalog|chenill-catalog)-seeded-v1$/.test(key)) return '1';
    assert.equal(key, yarnLibraryStorageKey); return stored;
  },
  setItem(key, value) {
    assert.equal(key, yarnLibraryStorageKey);
    if (failWrite) throw new Error('quota');
    stored = value;
  },
};
let library = useYarnLibrary();
assert.deepEqual(library.yarns, migrated);
assert.equal(stored, JSON.stringify(yarns), 'reading legacy data does not overwrite it');
assert.equal(library.updateYarn('one', 'Cream Updated', { rate: 200, gstPercent: 5 }, 300), null);
library = useYarnLibrary();
assert.equal(library.yarns[0].name, 'Cream Updated');
assert.equal(library.yarns[0].denier, 300);
assert.deepEqual(library.yarns[1], migrated[1], 'unpriced legacy entries survive unrelated edits');
assert.equal(library.addYarn('Silk', { rate: 350.5, gstPercent: 12 }, 75.5), null);
library = useYarnLibrary();
assert.equal(library.yarns.length, 3);
assert.equal(library.addYarn('silk', { rate: 1, gstPercent: 0 }, 75.5), 'This yarn name and Denier are already in the library.');
assert.ok(library.addYarn('Invalid denier', { rate: 1, gstPercent: 0 }, 0));
assert.ok(library.addYarn('Missing denier', { rate: 1, gstPercent: 0 }, null));
assert.equal(library.updateYarn('one', 'Cream Updated', { rate: 210, gstPercent: 5 }), null);
library = useYarnLibrary();
assert.equal(library.yarns[0].denier, 300, 'pricing-only updates preserve Denier');
library.deleteYarn('two');
library = useYarnLibrary();
assert.equal(library.yarns.length, 2);
assert.equal(library.yarns.some((yarn) => yarn.id === 'two'), false);
assert.equal(library.addYarn('Silk', { rate: 102, gstPercent: 5 }, 30), null);
library = useYarnLibrary();
const variantId = library.yarns.find((yarn) => yarn.name === 'Silk' && yarn.denier === 30).id;
assert.ok(library.updateYarn(variantId, 'silk', { rate: 102, gstPercent: 5 }, 75.5));
assert.equal(library.updateYarn(variantId, 'Silk', { rate: 102, gstPercent: 5 }, 55), null);
library = useYarnLibrary();
assert.equal(library.yarns.filter((yarn) => yarn.name === 'Silk').length, 2);
assert.ok(library.addYarn('silk', { rate: 1, gstPercent: 0 }, 55));
assert.equal(library.addYarn('viscoss', { rate: 200, gstPercent: 1 }, 55), null);
library = useYarnLibrary();
const viscoss = library.yarns.find((yarn) => yarn.name === 'Viscoss');
assert.ok(viscoss, 'the actual add handler saves Viscoss');
assert.equal(JSON.parse(stored).find((yarn) => yarn.id === viscoss.id).name, 'Viscoss');
assert.equal(library.updateYarn(viscoss.id, 'vISCOSS cRIME', { rate: 200, gstPercent: 1 }, 55), null);
library = useYarnLibrary();
assert.equal(library.yarns.find((yarn) => yarn.id === viscoss.id).name, 'Viscoss Crime');
const persisted = stored;
globalThis.harnessInitialized = false; // Reload.
library = useYarnLibrary();
assert.deepEqual(library.yarns, parseYarnLibrary(persisted));
failWrite = true;
assert.ok(library.updateYarn('one', 'Lost edit', { rate: 1, gstPercent: 0 }));
assert.ok(library.deleteYarn('one'), 'failed deletion reports a storage error');
assert.equal(stored, persisted);
assert.equal(useYarnLibrary().yarns[0].name, 'Cream Updated');
failWrite = false;
globalThis.harnessInitialized = false;
stored = '{broken';
library = useYarnLibrary();
assert.ok(library.storageError);
assert.ok(library.addYarn('Do not overwrite', { rate: 1, gstPercent: 0 }, 100));
assert.equal(stored, '{broken');
delete globalThis.localStorage;
delete globalThis.harnessState;
delete globalThis.harnessInitialized;
const viewOut = path.join(root, '.cache/yarn-library-view-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/YarnLibrary.tsx')], outfile: viewOut,
  bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
  external: ['react', 'react-dom', 'react-dom/*'], loader: { '.css': 'empty' },
});
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const YarnLibrary = require(viewOut).default;
const html = renderToStaticMarkup(createElement(YarnLibrary, {
  yarns: priced, onAdd() {}, onUpdate() {}, onDelete() {},
}));
for (const label of ['Denier', 'Rate (₹/kg)', 'GST (%)', 'Total Rate (₹/kg)', '210.00', 'Not set', 'Cream Hsy-300']) {
  assert.ok(html.includes(label), `${label} is visible`);
}
assert.ok(html.indexOf('yarn-denier-input') < html.indexOf('yarn-name-input'), 'Denier field precedes yarn name');
assert.ok(html.indexOf('>Denier</th>') < html.indexOf('>Yarn name</th>'), 'Denier column precedes yarn name');
assert.ok(html.includes('data-testid="text-yarn-denier-one">300</span>'), 'saved Denier is visible');
const appSource = (await import('node:fs')).readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
const yarnInputSource = (await import('node:fs')).readFileSync(path.join(root, 'src/YarnInput.tsx'), 'utf8');
assert.ok(appSource.includes('getYarnSuggestions(yarns)') && yarnInputSource.includes('onChange(yarn.value)'), 'Designer uses distinct values for same-name variants through YarnInput');
assert.ok(appSource.includes('const selectedRow = applyLibraryYarn(row, value, yarns)'), 'shared row update applies Denier and recalculates Warp weight when needed');
for (const kind of ['warpRows', 'weftRows']) {
  assert.ok(appSource.includes(`updateRow('${kind}', row.id, 'yarn', value)`), `${kind} uses the shared selection update`);
}
console.log('PASS: Denier validation and placement, legacy migration, pricing validation/calculation, CRUD persistence, reload, duplicate names, storage error protection and 1,000 yarn entries.');

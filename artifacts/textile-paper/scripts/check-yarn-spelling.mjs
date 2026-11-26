import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFile, readFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = new URL('../', import.meta.url).pathname;
const outfile = `${root}.cache/yarn-spelling.cjs`;
await build({
  stdin: { contents: 'export * from "./src/yarn-search"; export { default as Library } from "./src/YarnLibrary"; export { default as Picker } from "./src/YarnInput";',
    resolveDir: root, loader: 'tsx' },
  outfile, bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
  external: ['react', 'react-dom', 'react-dom/server'], loader: { '.css': 'empty' },
});
const m = require(outfile);
const catalogue = [
  { id: 'kota', name: 'Kota', denier: 150, filament: '72', tpm: '0', rate: 200, gstPercent: 5 },
  { id: 'cotton', name: 'Cotton', denier: 300, filament: '144', tpm: '1200', rate: 250, gstPercent: 5 },
  { id: 'cotton-other', name: 'Cotton', denier: 600, filament: '288', tpm: '600', rate: 250, gstPercent: 5 },
];
const before = JSON.stringify(catalogue);
assert.equal(m.spellingDistance('cotton', 'cototn'), 1);
assert.deepEqual(m.rankYarns(catalogue, 'Kotta').map(s => [s.yarn.id, s.approximate]), [['kota', true]]);
assert.deepEqual(m.rankYarns(catalogue, 'Coton 300 144 1200').map(s => s.yarn.id), ['cotton']);
assert.deepEqual(m.rankYarns(catalogue, '301'), [], 'Never suggest a correction to a technical number');
assert.deepEqual(m.rankYarns(catalogue, 'xyz'), [], 'Unrelated yarns must not be suggested');
assert.deepEqual(m.rankYarns(catalogue, 'ko').map(s => s.yarn.id), ['kota'], 'Short prefixes still work without fuzzy correction');
assert.deepEqual(m.rankYarns(catalogue, ' ＫＯＴＡ ').map(s => s.yarn.id), ['kota']);
const ranked = m.rankYarns([...catalogue, { ...catalogue[0], id: 'exact', name: 'Kotta' }], 'Kotta');
assert.equal(ranked[0].yarn.id, 'exact', 'Exact matches rank before spelling suggestions');
assert.deepEqual(m.similarLibraryYarns(catalogue, 'Coton', 300, { filament: '144', tpm: '1200' }).map(y => y.id), ['cotton']);
assert.deepEqual(m.similarLibraryYarns(catalogue, 'Coton', 300, { filament: '72', tpm: '1200' }), [], 'Different known Filament is a distinct variant');
assert.deepEqual(m.similarLibraryYarns(catalogue, 'Coton', 300, { filament: '144', tpm: '600' }), [], 'Different known TPM is a distinct variant');
assert.deepEqual(m.similarLibraryYarns(catalogue, 'Coton', 600, {} ).map(y => y.id), ['cotton-other']);
assert.deepEqual(m.similarLibraryYarns(catalogue, 'Cotton', 300, {}, 'cotton'), [], 'Editing a yarn never warns about itself');
assert.deepEqual(m.similarLibraryYarns(catalogue, 'Coton', null, {}).map(y => y.id), ['cotton', 'cotton-other'], 'Unknown specifications prompt review, not invented values');
assert.equal(JSON.stringify(catalogue), before, 'Search and suggestions never rename or mutate records');
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const html = renderToStaticMarkup(createElement(m.Library, { yarns: catalogue, onAdd: () => null, onUpdate: () => null, onDelete: () => null, onReset: () => null, showSharing: false }));
assert.match(html, /data-testid="yarn-library"/);
const picker = renderToStaticMarkup(createElement(m.Picker, { label: 'Preview yarn', value: 'Kotta', suggestions: catalogue.map(y => ({ ...y, value: y.name })), onChange: () => {}, plain: true }));
assert.match(picker, /value="Kotta"/, 'Rendering suggestions must not silently correct the typed spelling');
const css = await readFile(`${root}src/yarn-library.css`, 'utf8') + await readFile(`${root}src/yarn-input.css`, 'utf8');
await writeFile(`${root}.cache/yarn-spelling-preview.html`, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Yarn spelling check</title><style>*{box-sizing:border-box}body{margin:24px;background:#f5f7fb;font-family:Arial,sans-serif}${css}</style><body><h1>Yarn Library</h1><p>Spelling suggestions never change a name without your selection.</p>${html}<h2>Typo input stays unchanged</h2>${picker}<p>Suggested match: ${m.rankYarns(catalogue, 'Kotta')[0].yarn.name}</p></body></html>`);
console.log('PASS: typo search, transpositions, exact-first ranking, numeric safety, variant-aware duplicate checks, edit exclusion, no silent name changes, and real library/picker rendering.');

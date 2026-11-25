import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = new URL('../', import.meta.url).pathname;
const outfile = `${root}.cache/matching-paper-layout.cjs`;
await build({ stdin: { contents: `
 export { default as Thumbnail } from './src/PaperThumbnail';
 export { default as Tables } from './src/matching/MatchingPaperTables';
 export { CellFormattingProvider } from './src/cell-formatting';
 export { paperExportHeight } from './src/paper-export';
`, resolveDir: root, loader: 'tsx' }, outfile, bundle: true, platform: 'node', format: 'cjs',
  jsx: 'automatic', loader: { '.css': 'empty' }, external: ['react', 'react-dom'] });
const { Thumbnail, Tables, CellFormattingProvider, paperExportHeight } = require(outfile);
const { createElement: h } = require('react');
const { renderToStaticMarkup: render } = require('react-dom/server');
const row = i => ({ id: `row-${i}`, marker: String(i + 1), rowLabel: String(i + 1),
  denier: '75', yarn: `Yarn ${i + 1}`, rxp: '2', wpm: '.001', card: '12' });
const details = { brand: 'Matching Test', date: '2026-11-25', designNo: 'MATCH-001', width: '60',
  warp: '1', onLoomPick: '2', designHeight: '10', totalMeters: '100', referenceWpm: '',
  referenceWeight: '', warpNote: "Lino end's", weftWastage: '10', weftTotalCard: null };
const check = html => {
  const text = html.replace(/<[^>]*>/g, ' ');
  assert.match(text, /Denier/); assert.match(text, /YARN/);
  assert.doesNotMatch(text, /R × P|W\. P\/M|CARD|WIDTH|ON LOOM PICK|DESIGN HEIGHT|Selvedge|Lino|TOTAL|MTR|Weight|wastage/);
};
for (let count = 1; count <= 12; count++) {
  const sheet = { details, warpRows: [row(30)], weftRows: Array.from({ length: count }, (_, i) => row(i)),
    edgeRows: { selvedge: row(40), lino: row(41) }, swatch: null, swatchScale: 100, swatchScaleY: 100, cellFormats: {} };
  const before = JSON.stringify(sheet);
  for (const fullSize of [true, false]) {
    const html = render(h(Thumbnail, { sheet, weftCount: count, matching: true, fullSize }));
    check(html); assert.match(html, /MATCHING NO-/); assert.doesNotMatch(html, /DESIGN NO-/);
    assert.doesNotMatch(html, /INSERT IMAGE|swatch-wrap|<img/);
    assert.match(html, /matching-paper/);
    if (!fullSize) assert.ok(!html.includes('viewBox="0 0 720 1040"'), 'Matching thumbnails must not use a full-height image page');
    assert.equal((html.match(/data-testid="row-weft-/g) ?? []).length, count);
  }
  const editor = render(h(CellFormattingProvider, { formats: {}, onFormatsChange() {} },
    h(Tables, { sheet, warp: sheet.warpRows, weft: sheet.weftRows,
      renderField: (kind, item, i, field) => h('input', { 'aria-label': `${kind} ${i} ${field}`, value: item[field] ?? '', readOnly: true }),
      onAdd() {}, onRemove() {} })));
  check(editor); assert.match(editor, /data-format-key=/);
  assert.equal(JSON.stringify(sheet), before, 'Changing Matching layout must not erase stored production data');
  const original = render(h(Thumbnail, { sheet, weftCount: count, fullSize: true }));
  for (const label of ['DESIGN NO-', 'Denier', 'YARN', 'R × P', 'W. P/M', 'CARD', 'WIDTH', 'ON LOOM PICK', 'DESIGN HEIGHT', 'TOTAL', 'MTR', 'Weight']) {
    assert.ok(original.includes(label), `Designer must retain ${label}`);
  }
  assert.match(original, /INSERT IMAGE/);
  sheet.swatch = 'data:image/png;base64,test';
  assert.doesNotMatch(render(h(Thumbnail, { sheet, weftCount: count, matching: true, fullSize: true })), /<img|swatch-wrap/);
  assert.match(render(h(Thumbnail, { sheet, weftCount: count, fullSize: true })), /<img/);
}
assert.equal(paperExportHeight({ classList: { contains: () => true }, scrollHeight: 430 }), 430);
assert.equal(paperExportHeight({ classList: { contains: () => false }, scrollHeight: 430 }), 1040);
assert.equal(paperExportHeight({ classList: { contains: () => true }, scrollHeight: 1200 }), 1200);
console.log('PASS: 1–12 Matching papers retain Denier/Yarn, exclude removed fields in editor/thumbnail/export layout, retain cell formatting and stored values; Designer layout unchanged.');

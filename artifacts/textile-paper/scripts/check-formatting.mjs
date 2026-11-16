import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const viteRequire = createRequire(require.resolve('vite/package.json'));
const { build } = viteRequire('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/cell-formatting-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/cell-formatting.tsx')],
  outfile, bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
  external: ['react', 'react-dom', 'react-dom/*'], loader: { '.css': 'empty' },
});
const { createElement: h, Fragment } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { CellFormattingProvider, FormattedTable, FormatBox, updateCellFormat, getCellFormattingProps } = require(outfile);
const key = 'weft:row-b:1';
let formats = updateCellFormat({}, key, 'backgroundColor', '#ffff00');
formats = updateCellFormat(formats, key, 'color', '#c00000');
assert.deepEqual(JSON.parse(JSON.stringify(formats))[key], { backgroundColor: '#ffff00', color: '#c00000' });
const render = (rows, saved = formats) => renderToStaticMarkup(h(CellFormattingProvider, {
  formats: saved, onFormatsChange: () => {},
}, h(FormattedTable, { tableId: 'weft' }, h('tbody', null, rows.map((id) =>
  h('tr', { key: id }, h(Fragment, null, h('td', null, 'label')), h('td', null, '300'), h('td', null)),
)))));
for (const rows of [['row-a', 'row-b'], ['row-b']]) {
  const html = render(rows);
  assert.match(html, /style="background-color:#ffff00;color:#c00000"/);
  assert.ok(html.includes(`data-format-key="${key}"`));
  assert.ok(html.includes(`data-format-key="weft:row-b:2"`), 'blank cell is formattable');
}
const cleared = updateCellFormat(formats, key, 'backgroundColor', 'transparent');
assert.equal(cleared[key].color, '#c00000');
assert.equal(formats[key].backgroundColor, '#ffff00', 'updates must not mutate saved data');
const resetText = updateCellFormat(formats, key, 'color');
assert.equal(resetText[key].color, undefined);
assert.equal(resetText[key].backgroundColor, '#ffff00');
const totalHtml = renderToStaticMarkup(h(CellFormattingProvider, {
  formats: { total: { color: '#4472c4' } }, onFormatsChange: () => {},
}, h(FormatBox, { formatKey: 'total' }, '7200')));
assert.match(totalHtml, /style="color:#4472c4"/);
let opened;
let prevented = false;
const element = { getBoundingClientRect: () => ({ left: 20, bottom: 60 }) };
const props = getCellFormattingProps({ formats, selected: null, open: (...args) => { opened = args; } }, key);
props.onContextMenu({ preventDefault: () => { prevented = true; }, stopPropagation() {}, currentTarget: element, clientX: 40, clientY: 50 });
assert.equal(prevented, true);
assert.deepEqual(opened, [key, element, 40, 50]);
props.onKeyDown({ key: 'F10', shiftKey: true, preventDefault() {}, stopPropagation() {}, currentTarget: element });
assert.deepEqual(opened, [key, element, 20, 60]);
console.log('PASS: fill/text styling, serialization, stable row keys after deletion, blank cells, totals, reset, right-click and keyboard handlers.');
const appSource = readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
const grids = [...appSource.matchAll(/<colgroup>(.*?)<\/colgroup>/g)].map((match) =>
  [...match[1].matchAll(/width: '([\d.]+)%'/g)].map((width) => Number(width[1])));
assert.equal(grids.length, 2);
assert.deepEqual(grids[0], grids[1], 'Warp and Weft columns align');
assert.ok(Math.abs(grids[0].reduce((sum, width) => sum + width, 0) - 100) < 0.001);
assert.ok(grids[0][0] < 24.25 && grids[0][1] < 14.07 && grids[0][3] < 10.63, 'left columns are narrower');
assert.ok(grids[0][2] >= 7.5, 'row-label column has room for 1/2/3');
assert.ok(grids[0][4] >= 26, 'Yarn retains more room than the original narrow column');
assert.deepEqual(grids[0].slice(5), [7.49, 10.48, 10.02], 'calculation columns retain their widths and positions');
const css = readFileSync(path.join(root, 'src/index.css'), 'utf8');
assert.match(css, /\.totals \{[^}]*width: 54%/);
assert.match(css, /grid-template-columns: 26\.01fr 7\.49fr 10\.48fr 10\.02fr/);
console.log('PASS: narrower left columns, wider Yarn, matching Warp/Weft grids and aligned calculation totals.');
const sheetOut = path.join(root, '.cache/sheet-label-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/App.tsx')], outfile: sheetOut,
  bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
  define: { 'import.meta.env.BASE_URL': '"/"' },
  external: ['react', 'react-dom', 'react-dom/*'], loader: { '.css': 'empty' },
});
const App = require(sheetOut).default;
const baseRow = { yarn: 'Test yarn', denier: '300', rxp: '30', wpm: '0.068', card: '900' };
const savedSheet = {
  blankTemplateVersion: 1,
  details: { width: '62', designHeight: '30' }, warpRows: [{ ...baseRow, id: 'warp-one' }],
  weftRows: [
    { ...baseRow, id: 'weft-a', rowLabel: 'A' },
    { ...baseRow, id: 'weft-group', rowLabel: '1/2/3' },
    { ...baseRow, id: 'weft-empty', rowLabel: '' },
    { ...baseRow, id: 'weft-legacy' },
  ], swatch: null, cellFormats: {},
};
globalThis.localStorage = { getItem: (key) => key === 'loom-sheet-v2' ? JSON.stringify(savedSheet) : null };
const sheetHtml = renderToStaticMarkup(h(App));
const inputFor = (html, label) => {
  const textarea = html.match(new RegExp(`<textarea[^>]*aria-label="${label}"[^>]*>(.*?)</textarea>`));
  return textarea ? `value="${textarea[1]}"` : html.match(new RegExp(`<input[^>]*aria-label="${label}"[^>]*>`))?.[0] ?? '';
};
assert.ok(inputFor(sheetHtml, 'Weft wastage percentage').includes('value="10"'), 'legacy sheets default to 10% wastage');
assert.ok(inputFor(sheetHtml, 'Weft 1 R x P').includes('value="30"'));
assert.ok(inputFor(sheetHtml, 'Weft 1 R x P').includes('readOnly=""'), 'Average Pick is derived, not manually editable');
assert.ok(inputFor(sheetHtml, 'Weft 1 W.P/M').includes('value="0.068"'));
assert.ok(inputFor(sheetHtml, 'Weft 1 W.P/M').includes('readOnly=""'));
assert.ok(inputFor(sheetHtml, 'Weft 1 card').includes('value="900"'));
assert.ok(inputFor(sheetHtml, 'Warp 1 W.P/M').includes('value="0.068"'), 'Warp saved weight remains untouched');
assert.ok(!inputFor(sheetHtml, 'Warp 1 R x P').includes('readOnly=""'), 'Warp input remains editable');
const firstLegacy = { ...savedSheet.weftRows[0], card: '', rxp: '15' };
savedSheet.weftRows[0] = firstLegacy;
const migratedHtml = renderToStaticMarkup(h(App));
assert.ok(inputFor(migratedHtml, 'Weft 1 card').includes('value="450"'), 'implicit legacy Card migrates from Pick × Height');
savedSheet.weftFormulaVersion = 1;
const clearedHtml = renderToStaticMarkup(h(App));
assert.ok(inputFor(clearedHtml, 'Weft 1 card').includes('value=""'), 'explicitly cleared Card stays cleared on new-format reload');
assert.ok(inputFor(clearedHtml, 'Weft 1 W.P/M').includes('value=""'));
assert.ok(inputFor(clearedHtml, 'Reference total W.P/M — clear for automatic sum').includes('value=""'), 'invalid rows do not show partial automatic weights');
savedSheet.weftRows[0] = { ...firstLegacy, card: '900' };
savedSheet.details.weftWastage = '5';
const fivePercentHtml = renderToStaticMarkup(h(App));
assert.ok(inputFor(fivePercentHtml, 'Weft wastage percentage').includes('value="5"'));
assert.ok(inputFor(fivePercentHtml, 'Weft 1 W.P/M').includes('value="0.065"'), 'custom saved wastage is used after reload');
console.log('PASS: read-only Weft calculations, editable Card/Wastage, one-time legacy migration, cleared Card persistence and unchanged Warp.');
assert.ok(inputFor(sheetHtml, 'Weft total card').includes('value="3600"'));
assert.ok(inputFor(sheetHtml, 'Weft total card').includes('readOnly=""'), 'total Card is protected from direct editing');
for (const label of ['Warp 1 W.P/M', 'Warp 1 card', 'selvedge R x P', 'selvedge W.P/M', 'lino R x P', 'lino W.P/M', 'Weft 1 R x P', 'Weft 1 W.P/M', 'Weft average pick', 'Reference total W.P/M — clear for automatic sum', 'Reference weight — clear for calculated weight']) {
  const field = inputFor(sheetHtml, label);
  assert.ok(field.includes('readOnly=""'), `${label} is calculated and locked`);
  assert.ok(field.includes('tabindex="-1"'), `${label} is skipped by Tab`);
}
for (const label of ['Width', 'Design height', 'Total meters', 'Warp 1 R x P', 'Warp 1 yarn', 'Warp 1 denier', 'selvedge card', 'selvedge yarn', 'lino card', 'lino yarn', 'Weft 1 card', 'Weft 1 yarn', 'Weft 1 denier', 'Weft wastage percentage']) {
  const field = inputFor(sheetHtml, label);
  assert.ok(field && !field.includes('readOnly=""'), `${label} remains editable`);
}
savedSheet.details.weftTotalCard = '900';
const totalCardHtml = renderToStaticMarkup(h(App));
assert.ok(inputFor(totalCardHtml, 'Weft total card').includes('value="900"'), 'user Total Card survives reload');
assert.ok(inputFor(totalCardHtml, 'Weft average pick').includes('value="30"'), '900 Total Card / 30 height = 30 Average Pick');
assert.ok(totalCardHtml.includes('Entered Total Card differs from row Cards'), 'mismatched Card totals are explicitly explained');
savedSheet.details.designHeight = '60';
const tallerHtml = renderToStaticMarkup(h(App));
assert.ok(inputFor(tallerHtml, 'Weft total card').includes('value="900"'), 'height changes do not replace entered total');
assert.ok(inputFor(tallerHtml, 'Weft average pick').includes('value="15"'));
savedSheet.details.weftTotalCard = '';
const emptyTotalHtml = renderToStaticMarkup(h(App));
assert.ok(inputFor(emptyTotalHtml, 'Weft total card').includes('value=""'), 'clearing total stays blank');
assert.ok(inputFor(emptyTotalHtml, 'Weft average pick').includes('value=""'));
savedSheet.details.weftTotalCard = '0';
assert.ok(inputFor(renderToStaticMarkup(h(App)), 'Weft average pick').includes('value="0"'));
savedSheet.details.weftTotalCard = null;
assert.ok(inputFor(renderToStaticMarkup(h(App)), 'Weft total card').includes('value="3600"'), 'row-sum mode is recoverable without losing row values');
console.log('PASS: calculated cells are read-only, entry cells remain editable, saved Total Card values survive, and blank/zero handling and row-sum fallback remain correct.');
for (const [index, value] of [[1, 'A'], [2, '1/2/3'], [3, ''], [4, '4']]) {
  assert.ok(sheetHtml.includes(`aria-label="Weft ${index} row label"`), 'row label is an editable input');
  const input = sheetHtml.match(new RegExp(`<input[^>]*aria-label="Weft ${index} row label"[^>]*>`))?.[0];
  assert.ok(input?.includes(`value="${value}"`), `saved label ${index} retains "${value}" on reload`);
  assert.ok(input?.includes('type="text"'), 'letters and slash-separated groups are accepted');
}
assert.ok(sheetHtml.includes('>1/2/3</span>'), 'grouped label is visible on the printable paper');
assert.ok(appSource.includes("updateRow('weftRows', row.id, 'rowLabel', value)"), 'label edit uses persisted row state');
assert.ok(appSource.includes('row.rowLabel ?? String(index + 1)'), 'blank custom labels are not replaced with automatic numbers');
// Reproduce the user's screenshot: stale stored Pick=30 must not override
// row 6's 1800 Card / 30-inch height, which is 60 picks per inch.
savedSheet.details = { designHeight: '30', width: '60', weftWastage: '10', weftTotalCard: null };
savedSheet.weftRows = [55, 30, 300, 300, 30, 30, 300, 300].map((denier, index) => ({
  ...baseRow, id: `screenshot-${index}`, denier: String(denier),
  rowLabel: String(index + 1), card: index === 5 ? '1800' : '900',
  rxp: '30', wpm: '0.068',
}));
const screenshotHtml = renderToStaticMarkup(h(App));
for (let index = 0; index < 8; index++) {
  assert.ok(inputFor(screenshotHtml, `Weft ${index + 1} R x P`).includes(`value="${index === 5 ? 60 : 30}"`),
    `row ${index + 1} shows its own Card / height, not the total or stale saved Pick`);
}
assert.ok(inputFor(screenshotHtml, 'Weft 6 W.P/M').includes('value="0.013"'), 'row 6 weight uses 60 Pick and Denier 30');
assert.ok(inputFor(screenshotHtml, 'Weft 1 W.P/M').includes('value="0.012"'), 'row 1 weight uses Denier 55, not stale manual weight');
assert.ok(inputFor(screenshotHtml, 'Weft total card').includes('value="8100"'));
assert.ok(inputFor(screenshotHtml, 'Weft average pick').includes('value="270"'));
console.log('PASS: user screenshot regression — per-row picks per inch, row 6 = 1800/30 = 60, total Pick = 270.');
delete globalThis.localStorage;
const blankHtml = renderToStaticMarkup(h(App));
assert.equal((blankHtml.match(/data-testid="row-warp-/g) ?? []).length, 1);
assert.equal((blankHtml.match(/data-testid="row-weft-/g) ?? []).length, 1);
assert.equal((blankHtml.match(/data-testid="weft-template-\d+"/g) ?? []).length, 12, 'default landing deck shows all twelve selectable Weft papers before editing');
assert.equal((blankHtml.match(/class="pd-paper-preview"/g) ?? []).length, 12, 'choices are miniatures of the actual production paper');
assert.ok(!blankHtml.includes('pd-corner') && !blankHtml.includes('Choose a Weft paper') && !blankHtml.includes('No saved designs yet'), 'no playing-card decoration, large heading or unnecessary empty-state text');
for (let weftCount = 1; weftCount <= 8; weftCount++) {
  assert.ok(blankHtml.includes(`data-testid="weft-template-${weftCount}"`), `${weftCount} Weft card is present`);
}
assert.ok(blankHtml.includes('button-choose-papers'), 'individual Weft choices replace the old maximum-count dropdown');
assert.ok(appSource.includes('readPaperChoices(undefined, tabKeys.paperChoices)'), 'paper choices are saved independently per page set');
assert.match(blankHtml, /<main class="main-wrap"[^>]* hidden=""/, 'editor remains hidden until a template or saved design is chosen');
for (const label of ['Brand', 'Design number', 'Width', 'Design height', 'On loom pick', 'Warp 1 yarn', 'Warp 1 denier', 'Warp 1 R x P', 'Warp 1 card', 'Weft 1 yarn', 'Weft 1 denier', 'Weft 1 card', 'selvedge yarn', 'lino yarn']) {
  assert.ok(inputFor(blankHtml, label).includes('value=""'), `${label} starts blank`);
}
assert.ok(inputFor(blankHtml, 'Weft wastage percentage').includes('value="10"'), 'formula default stays at 10%');
assert.ok(inputFor(blankHtml, 'Total meters').includes('value="100"'), 'length defaults to 100 meters');
assert.equal((blankHtml.match(/data-testid="entry-reminder"/g) ?? []).length, 3, 'blank one-Weft paper highlights Design No, Height and Card');
assert.equal((sheetHtml.match(/data-testid="entry-reminder"/g) ?? []).length, 1, 'filled Height and Cards have no reminder; the still-blank Design No does');
assert.match(blankHtml, /class="design-title-field"><svg class="entry-reminder no-print"/, 'empty Design No gets the same outside reminder');
assert.match(css, /\.entry-reminder rect \{[^}]*fill: none;/, 'fields retain their original background, never a static red fill');
assert.match(css, /filter: drop-shadow\(0 0 2px rgba\(255, 30, 30, \.85\)\) drop-shadow\(0 0 6px rgba\(239, 68, 68, \.4\)\)/, 'only the moving red segment casts light around it');
assert.ok(inputFor(blankHtml, 'Design height').includes('aria-required="true"'));
assert.ok(inputFor(blankHtml, 'Weft 1 card').includes('aria-required="true"'));
assert.match(css, /stroke-dasharray: 16 84/, 'one short red segment travels around the outside');
assert.match(css, /prefers-reduced-motion: reduce[^}]*\.entry-reminder rect[^}]*animation: none/, 'motion preference disables movement');
assert.match(appSource, /className="entry-reminder no-print"/, 'required-entry hints are never printed');
assert.ok(appSource.indexOf('data-testid="button-apply-title"') < appSource.indexOf('data-testid="button-reset-weft"'));
assert.ok(appSource.indexOf('data-testid="button-reset-weft"') < appSource.indexOf('data-testid="button-apply-weft"'));
assert.match(appSource, /if \(weftAction === 'apply'\) applyWeft\(\);\s*else resetWeft\(scope\)/, 'Weft dialog is wired to the scoped state actions');
assert.ok(!inputFor(blankHtml, 'On loom pick').includes('readOnly=""'), 'On Loom Pick allows a manual override');
assert.match(css, /\.on-loom-pick,\s*\.on-loom-pick \*\s*\{\s*color:\s*#c00000 !important;/, 'On Loom Pick label, static value and editing input stay red, including print and saved color overrides');
assert.match(sheetHtml, /class="on-loom-pick"/, 'editable report includes the fixed-red On Loom Pick class');
assert.match(readFileSync(path.join(root, 'src/PaperThumbnail.tsx'), 'utf8'), /<strong className="on-loom-pick">ON LOOM PICK/, 'paper miniatures use the same fixed-red On Loom Pick style');
assert.equal(inputFor(sheetHtml, 'On loom pick').match(/value="([^"]*)"/)?.[1], inputFor(sheetHtml, 'Weft 1 R x P').match(/value="([^"]*)"/)?.[1], 'rendered On Loom Pick matches the first Weft R x P after reload');
assert.match(appSource, /label="On loom pick" value=\{sheet.details.onLoomPick\} onChange=/, 'On Loom Pick displays the saved automatic or manually edited value');
assert.ok(blankHtml.includes('MTR') && blankHtml.includes('Weight') && !blankHtml.includes('waight'), 'correct length and weight labels');
assert.match(readFileSync(path.join(root, 'src/index.css'), 'utf8'), /\.total-line \{[^}]*grid-template-columns: 26\.01fr 7\.49fr 10\.48fr 10\.02fr/);
assert.match(appSource, /formatKey="meters-label">MTR<\/FormatBox>\s*<FormatBox formatKey="total-weight"[^>]*>.*?<\/FormatBox>\s*<FormatBox formatKey="weight-label">Weight<\/FormatBox>/s, '100 MTR and Weight use cells aligned with the total columns');
const netWeightDraft = structuredClone(savedSheet);
netWeightDraft.details.totalMeters = '';
netWeightDraft.details.referenceWpm = '0.778';
netWeightDraft.details.referenceWeight = '999';
globalThis.localStorage = { getItem: (key) => key === 'loom-sheet-v2' ? JSON.stringify(netWeightDraft) : null };
const netWeightHtml = renderToStaticMarkup(h(App));
assert.ok(inputFor(netWeightHtml, 'Total meters').includes('value="100"'), 'existing blank length becomes 100');
assert.ok(inputFor(netWeightHtml, 'Reference weight — clear for calculated weight').includes('value="73.132"'), '100-meter weight deducts 6%, ignoring stale manual weight');
assert.ok(!blankHtml.includes('CREAM HSY-300'), 'no filled sample yarn returns');
assert.ok(!blankHtml.includes('Design Height must be greater than 0 inches.'), 'untouched blank template does not show an input error');
const oldDraft = { ...savedSheet, blankTemplateVersion: undefined, swatch: 'data:image/png;base64,old-example' };
globalThis.localStorage = { getItem: (key) => key === 'loom-sheet-v2' ? JSON.stringify(oldDraft) : null };
const clearedOldHtml = renderToStaticMarkup(h(App));
assert.equal((clearedOldHtml.match(/data-testid="row-weft-/g) ?? []).length, 1, 'old filled paper is cleared once');
assert.ok(inputFor(clearedOldHtml, 'Weft 1 card').includes('value=""'));
assert.ok(!clearedOldHtml.includes(oldDraft.swatch));
savedSheet.details.designNo = 'my new design';
globalThis.localStorage = { getItem: (key) => key === 'loom-sheet-v2' ? JSON.stringify(savedSheet) : null };
const newDraftHtml = renderToStaticMarkup(h(App));
assert.ok(inputFor(newDraftHtml, 'Design number').includes('value="MY NEW DESIGN"'), 'new draft survives reload in capitals');
assert.equal((newDraftHtml.match(/data-testid="row-weft-/g) ?? []).length, 8, 'new added rows survive reload');
savedSheet.details.designNo = 'A VERY LONG DESIGN TITLE '.repeat(10).trim();
const longTitleHtml = renderToStaticMarkup(h(App));
assert.ok(longTitleHtml.includes(`${savedSheet.details.designNo}</textarea>`), 'long title stays intact in editable field');
assert.ok(longTitleHtml.includes(`${savedSheet.details.designNo}\u200b</span>`), 'full title is mirrored for wrapping and printing');
assert.match(css, /\.design-title-copy \{[^}]*white-space: pre-wrap;[^}]*overflow-wrap: anywhere/);
assert.ok(appSource.includes('setSheet(createBlankSheet(sheet.weftRows.length))'), 'Reset keeps the chosen Weft count while clearing only that design');
savedSheet.edgeRows = { selvedge: { ...baseRow, id: 'edge-selvedge', card: '288', denier: '150', wpm: '0.327', wpmManual: false } };
savedSheet.edgeRows.lino = { ...baseRow, id: 'edge-lino', card: '48', denier: '270', wpm: '0.098', wpmManual: false };
for (const width of ['', '62', '100']) {
  savedSheet.details.width = width;
  const edgeHtml = renderToStaticMarkup(h(App));
  assert.ok(inputFor(edgeHtml, 'selvedge R x P').includes('value=""'), 'Selvedge R × P stays visually blank even when CARD is filled');
  assert.ok(inputFor(edgeHtml, 'selvedge W.P/M').includes('value="0.005"'), `Selvedge counts only ends with width "${width}"`);
  assert.ok(inputFor(edgeHtml, 'lino R x P').includes('value=""'), 'Lino R × P stays visually blank even when CARD is filled');
  assert.ok(inputFor(edgeHtml, 'lino W.P/M').includes('value="0.002"'), `Lino counts only ends with width "${width}"`);
}
delete globalThis.localStorage;
console.log('PASS: one-row blank template, one-time clearing of old examples, no imported image, and persistence of newly filled rows.');
console.log('PASS: custom A and 1/2/3 labels, blank labels, legacy numeric defaults, editable text and printable values.');

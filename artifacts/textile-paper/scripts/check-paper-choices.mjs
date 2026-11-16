import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/paper-choices-check.cjs');
await build({
  stdin: {
    contents: "export * from './src/paper-template-preferences'; export * from './src/paper-quality-names'; export {default as PaperDeck} from './src/PaperDeck';",
    resolveDir: root, loader: 'tsx',
  },
  outfile, bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
  loader: { '.css': 'empty' }, external: ['react', 'lucide-react'],
});
const { normalizePaperChoices, readPaperChoices, savePaperChoices, paperChoicesKey, PaperDeck } = require(outfile);
const { readPaperQualityNames, savePaperQualityNames, paperQualityNamesKey } = require(outfile);
const { createElement: h } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const defaults = Array.from({ length: 12 }, (_, i) => i + 1);
const values = new Map();
const store = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
assert.deepEqual(readPaperChoices(store), defaults, 'fresh browser has all 1–12 selected');
values.set('loom-blank-template-count-v1', '8');
values.set('loom-paper-choices-v1', '[1,3,5,8,12]');
assert.deepEqual(readPaperChoices(store), defaults, 'old partial defaults are replaced once by all-selected default');
const archive = JSON.stringify({ documents: [{ id: 'keep-four', weftCount: 4, title: 'Saved report' }] });
values.set('loom-paper-designs-v1', archive);
values.set('loom-sheet-v2', 'existing-sheet');
values.set('loom-yarn-library-v1', 'existing-yarns');
const before = new Map(values);
assert.equal(savePaperChoices([4, 1, 4], store), null);
assert.deepEqual(readPaperChoices(store), [1, 4], 'non-contiguous selection survives reloading preferences');
for (const [key, value] of before) assert.equal(values.get(key), value, `${key} is not changed or deleted`);
assert.equal(savePaperChoices([12], store), null);
assert.deepEqual(readPaperChoices(store), [12], 'single choice including 12 is supported');
assert.equal(savePaperChoices([], store), 'Select at least one paper.');
assert.deepEqual(readPaperChoices(store), [12], 'empty selection cannot overwrite previous choice');
assert.deepEqual(normalizePaperChoices([12, 0, '1', 2.2, null, 1, 12, 13]), [1, 12]);
assert.match(savePaperChoices([1], { getItem: store.getItem, setItem() { throw Error('Quota'); } }), /could not be saved/);
assert.deepEqual(readPaperChoices(store), [12], 'failed save preserves previous choice');
values.set(paperChoicesKey, '{broken');
assert.deepEqual(readPaperChoices(store), defaults, 'corrupt preference never breaks the chooser');
assert.deepEqual(readPaperChoices({ getItem() { throw Error('Blocked'); }, setItem() {} }), defaults);
const html = renderToStaticMarkup(h(PaperDeck, {
  paperChoices: [1, 4], selectedWeft: null, designs: [], activeDesignId: null,
  qualityNames: { 1: 'Silk & Zari', 4: 'Jacquard' }, onQualityNameChange() {},
  editing: false, storageError: null, onChoicesChange: () => null,
  onSelectWeft() {}, onOpenDesign() {}, onDeleteDesign() {}, onBack() {},
}));
assert.ok(html.includes('button-choose-papers'));
assert.deepEqual([...html.matchAll(/data-testid="weft-template-(\d+)"/g)].map(m => Number(m[1])), [1, 4], 'only chosen thumbnails are displayed');
assert.ok(!html.includes('select-template-count'), 'old maximum-count dropdown is removed');
assert.match(html, /aria-label="Quality name for 1 Weft"[^>]*value="Silk &amp; Zari"/, 'each paper has its own editable, escaped name');
assert.ok(html.indexOf('input-quality-4') < html.indexOf('weft-template-4'), 'quality name appears above Weft label and paper');
const preserved = new Map(values);
assert.deepEqual(readPaperQualityNames(store), { names: {}, error: null });
assert.equal(savePaperQualityNames({ 1: 'Silk & Zari', 4: 'Jacquard', 12: 'Long Quality Name' }, store), null);
assert.deepEqual(readPaperQualityNames(store).names, { 1: 'Silk & Zari', 4: 'Jacquard', 12: 'Long Quality Name' }, 'independent names survive reload, including hidden categories');
assert.equal(savePaperQualityNames({ ...readPaperQualityNames(store).names, 4: '' }, store), null);
assert.equal(readPaperQualityNames(store).names[4], '', 'quality name can be cleared');
assert.equal(readPaperQualityNames(store).names[1], 'Silk & Zari', 'clearing a name does not change other categories');
for (const [key, value] of preserved) assert.equal(values.get(key), value, `names do not change ${key}`);
assert.match(savePaperQualityNames({ 1: 'Draft' }, { getItem: store.getItem, setItem() { throw Error('Blocked'); } }), /could not be saved/);
values.set(paperQualityNamesKey, '{broken');
assert.match(readPaperQualityNames(store).error, /could not be read/);
const source = readFileSync(path.join(root, 'src/PaperChoices.tsx'), 'utf8');
assert.match(source, /length: 12/, 'all 12 individual checkboxes are available');
assert.match(source, /disabled=\{!draft.length\}/, 'Apply is disabled when none are selected');
assert.match(source, /e.key === 'Escape'/, 'Escape dismisses without saving');
assert.match(source, /setDraft\(\[\.\.\.selected\]\)/, 'reopening restores applied choices, not cancelled changes');
assert.ok(!readFileSync(path.join(root, 'src/App.tsx'), 'utf8').includes('setTemplateCount'), 'editing a longer report cannot expand the preferred list');
console.log('PASS: defaults, individual 1/4 and 12 choices, reload, legacy preferences, validation, storage failure, selected-only thumbnails and untouched design/yarn archives.');
console.log('PASS: per-Weft quality names, editable labels above paper buttons, reload, hidden categories, clearing, safe escaping and explicit storage errors.');

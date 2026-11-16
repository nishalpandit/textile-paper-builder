import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const { createElement: h, isValidElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/paper-navigation-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/PaperDeck.tsx')], outfile,
  bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
  external: ['react', 'react-dom', 'react-dom/*'], loader: { '.css': 'empty' },
});
const PaperDeck = require(outfile).default;
const blankRow = id => ({ id, marker: '1', yarn: '', denier: '', rxp: '', wpm: '', card: '' });
function design(id, count) {
  return {
    id, title: id.toUpperCase(), isCopy: false, weftCount: count, createdAt: '2026-10-26T12:00:00.000Z', updatedAt: '2026-10-26T12:00:00.000Z',
    sheet: {
      blankTemplateVersion: 1,
      details: { brand: '', date: '', designNo: id.toUpperCase(), width: '', warp: '1', onLoomPick: '', designHeight: '', totalMeters: '100', referenceWpm: '', referenceWeight: '', warpNote: "Lino end's", weftWastage: '10', weftTotalCard: null },
      warpRows: [blankRow(`${id}-warp`)],
      weftRows: Array.from({ length: count }, (_, i) => blankRow(`${id}-weft-${i}`)),
      edgeRows: { selvedge: blankRow(`${id}-edge`), lino: blankRow(`${id}-lino`) },
      swatch: null, swatchScale: 100, swatchScaleY: 100, cellFormats: {},
    },
  };
}
function find(node, testId) {
  if (Array.isArray(node)) return node.map(child => find(child, testId)).find(Boolean);
  if (!isValidElement(node)) return undefined;
  if (node.props['data-testid'] === testId) return node;
  // This navigation-only walker does not execute the preference widget's hooks.
  if (typeof node.type === 'function' && node.type.name === 'PaperChoices') return undefined;
  if (typeof node.type === 'function') return find(node.type(node.props), testId);
  return find(node.props.children, testId);
}
const calls = { selected: [], opened: [], copied: [], deleteRequested: [], newPaper: 0 };
const props = {
  paperChoices: [1, 2, 3, 4, 5, 6, 7, 8], selectedWeft: null, designs: [design('new-five', 5), design('old-five', 5), design('other-three', 3)],
  qualityNames: {}, onQualityNameChange: () => {},
  activeDesignId: 'old-five', editing: false, storageError: null,
  onChoicesChange: () => null, onSelectWeft: count => calls.selected.push(count),
  onOpenDesign: id => calls.opened.push(id),
  onCopyDesign: id => calls.copied.push(id),
  onNewPaper: () => { calls.newPaper += 1; },
  onDeleteDesign: id => calls.deleteRequested.push(id),
};
let tree = PaperDeck(props);
let html = renderToStaticMarkup(h(PaperDeck, props));
assert.equal((html.match(/data-testid="weft-template-/g) ?? []).length, 8);
assert.ok(!html.includes('design-history-'), 'default view shows only 1–8 papers, not all histories');
assert.equal(find(tree, 'quality-design-count-5').props['aria-label'], '2 designs in 5 Weft quality');
assert.match(renderToStaticMarkup(find(tree, 'quality-design-count-5')), /<span class="pd-design-count-number">2<\/span><\/div>$/, 'only the number is visible; the accessible description stays available');
assert.equal(find(tree, 'quality-design-count-3').props['aria-label'], '1 design in 3 Weft quality');
assert.equal(find(tree, 'quality-design-count-1').props['aria-label'], '0 designs in 1 Weft quality', 'blank templates do not count as designs');
assert.ok(html.indexOf('quality-design-count-5') < html.indexOf('input-quality-5'), 'count sits above Quality name');
const fewer = PaperDeck({ ...props, designs: props.designs.filter(d => d.id !== 'new-five') });
assert.equal(find(fewer, 'quality-design-count-5').props['aria-label'], '1 design in 5 Weft quality', 'deletion updates the count');
const more = PaperDeck({ ...props, designs: [...props.designs, design('third-five', 5)] });
assert.equal(find(more, 'quality-design-count-5').props['aria-label'], '3 designs in 5 Weft quality', 'new papers update the count');
assert.equal(find(PaperDeck({ ...props, paperChoices: [5] }), 'quality-design-count-5').props['aria-label'], '2 designs in 5 Weft quality', 'hiding other templates does not change counts');
assert.equal(find(PaperDeck({ ...props, designs: JSON.parse(JSON.stringify(props.designs)) }), 'quality-design-count-5').props['aria-label'], '2 designs in 5 Weft quality', 'restored saved documents give the same count');
const copiedPaper = design('copied-five', 5);
copiedPaper.title = 'NEW-FIVE';
copiedPaper.isCopy = true;
const copiedHtml = renderToStaticMarkup(h(PaperDeck, { ...props, selectedWeft: 5, editing: true, designs: [copiedPaper] }));
assert.match(copiedHtml, /NEW-FIVE<span class="pd-copy-label"> \(Copy\)<\/span>/, 'history title clearly marks an unrenamed copy');
assert.match(copiedHtml, /class="pd-history-paper is-copy"/, 'copied history papers receive a separate icon-position state');
const countCss = readFileSync(path.join(root, 'src/paper-deck.css'), 'utf8');
assert.match(countCss, /\.pd-design-count\s*\{[^}]*font-family: Cambria/, 'count retains Cambria');
assert.match(countCss, /\.pd-design-count\s*\{[^}]*padding: 0; border: 0; background: transparent;/, 'count is plain text without a badge, border or background');
assert.match(countCss, /\.pd-design-count-number\s*\{[^}]*font-size: 20px; font-weight: 700;/, 'count is larger and bold');
assert.match(countCss, /\.pd-quality-name\s*\{[^}]*color: #3055be;/, 'entered Quality names use the count palette');
assert.match(countCss, /\.pd-quality-name::placeholder\s*\{[^}]*color: #3055be;/, 'empty Quality names also use the count palette');
assert.match(countCss, /linear-gradient\(110deg, #168fbd 0%, #286ac4 48%, #4b35c5 100%\); background-clip: text/, 'blue-to-violet gradient colors only the number');
find(tree, 'weft-template-5').props.onClick();
assert.deepEqual(calls.selected, [5]);
assert.deepEqual(calls.opened, [], 'selection uses its own direct-open handler rather than a history click');

const editorProps = { ...props, selectedWeft: 5, editing: true };
tree = PaperDeck(editorProps);
html = renderToStaticMarkup(h(PaperDeck, editorProps));
assert.ok(html.includes('pd-aside') && !html.includes('weft-template-'), 'editor has the vertical history on its right');
assert.ok(!html.includes('weft-paper-list'), 'no separate list-only screen exists');
assert.ok(html.indexOf('design-history-new-five') < html.indexOf('design-history-old-five'), 'newest paper is above the older one');
assert.ok(!html.includes('design-history-other-three'), 'list contains only the chosen Weft');
find(tree, 'design-history-old-five').props.onClick();
assert.deepEqual(calls.opened, ['old-five'], 'clicking a saved paper requests its editor');
const newPaperButton = find(tree, 'button-new-design');
assert.ok(newPaperButton.props.className.includes('btn-primary'), 'New paper uses the same primary blue button style as Print / PDF');
newPaperButton.props.onClick();
assert.equal(calls.newPaper, 1, 'New paper opens a new sheet from the right-hand action area');
find(tree, 'button-copy-design-new-five').props.onClick();
assert.deepEqual(calls.copied, ['new-five'], 'copy button targets the selected history paper without opening the source');
assert.deepEqual(calls.opened, ['old-five'], 'copy button does not trigger the source paper click');
find(tree, 'button-delete-design-new-five').props.onClick();
assert.deepEqual(calls.deleteRequested, ['new-five'], 'delete targets the selected paper ID for confirmation');
assert.deepEqual(calls.opened, ['old-five'], 'delete click does not open another paper');
assert.ok(html.includes('button-new-design') && !html.includes('button-back-to-papers'), 'right-hand action area has New paper instead of Back to papers');
const emptyHtml = renderToStaticMarkup(h(PaperDeck, { ...editorProps, selectedWeft: 7 }));
assert.ok(emptyHtml.includes('button-new-design') && !emptyHtml.includes('design-history-'), 'New paper remains available in an empty category');

const workspaceFile = path.join(root, '.cache/paper-selection-check.cjs');
await build({ entryPoints: [path.join(root, 'src/paper-workspace.ts')], outfile: workspaceFile, bundle: true, platform: 'node', format: 'cjs', external: ['react'] });
const { selectWeftPaper } = require(workspaceFile);
const workspace = {
  sheet: props.designs[1].sheet,
  documents: props.designs.map(({ id, createdAt, updatedAt, sheet }) => ({ id, createdAt, updatedAt, sheet })),
  activeId: 'old-five', editing: false,
};
const blank = count => design('blank', count).sheet;
const selected = selectWeftPaper(workspace, 5, blank);
assert.equal(selected.editing, true, 'selecting a Weft opens the editor in one step');
assert.equal(selected.activeId, 'new-five', 'the newest saved paper opens without overwriting an old design');
assert.deepEqual(selected.documents, workspace.documents, 'choosing an existing category does not create duplicates or reorder history');
assert.equal(selectWeftPaper({ ...selected, editing: false }, 5, blank).documents.length, workspace.documents.length, 'repeated selection does not create unwanted Untitled designs');
const firstSeven = selectWeftPaper(workspace, 7, blank);
assert.equal(firstSeven.editing, true);
assert.equal(firstSeven.sheet.weftRows.length, 7, 'a category without saved papers opens a blank editor with the right row count');
assert.equal(firstSeven.documents.length, workspace.documents.length + 1);
assert.equal(selectWeftPaper({ ...firstSeven, editing: false }, 7, blank).documents.length, firstSeven.documents.length);
assert.equal(selectWeftPaper(workspace, 13, blank), workspace);
assert.equal(selectWeftPaper(workspace, 0, blank), workspace);

const source = readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
const viewportFile = path.join(root, '.cache/paper-viewport-check.cjs');
await build({ entryPoints: [path.join(root, 'src/PaperEditorViewport.tsx')], outfile: viewportFile, bundle: true, platform: 'node', format: 'cjs', external: ['react'] });
const { paperDisplaySize } = require(viewportFile);
const readablePaper = paperDisplaySize(940);
assert.equal(readablePaper.width, 790, 'narrow viewports use the full width beside the history rail');
assert.ok(Math.abs(readablePaper.scale - 790 / 720) < 1e-12, 'narrow viewports enlarge the paper up to the history rail');
const widePaper = paperDisplaySize(1600);
assert.ok(widePaper.scale > 1, 'wide screens enlarge the main paper automatically');
assert.equal(widePaper.width + 150, 1600, 'history rail sits directly beside the working paper');
assert.equal(paperDisplaySize(500).scale, 1, 'small screens do not shrink report text');
const css = readFileSync(path.join(root, 'src/index.css'), 'utf8');
assert.match(css, /\.main-wrap\[data-paper-fit="page"\] \.paper-scroll-pane \{[^}]*display: block;[^}]*overflow: auto;/, 'Fit page keeps the report centered while allowing access to attachments below it');
assert.match(css, /@media print\s*\{\s*\.paper-scroll-pane > \.paper \{ zoom: 1 !important;/, 'automatic enlargement must not change printed report size');
assert.match(css, /\.main-wrap > \.paper-stage \{[^}]*min-height: 0/, 'editor grid is constrained to the remaining viewport height');
assert.match(css, /\.paper-scroll-pane \{[^}]*overflow: auto;[^}]*overscroll-behavior: contain;/, 'main paper has independent bounded scrolling');
assert.match(css, /html, body, #root \{[^}]*height: 100%;[^}]*overflow: hidden;/, 'outer document stays fixed instead of adding a third scrollbar');
assert.match(css, /\.workspace-app \{[^}]*height: 100dvh;[^}]*overflow: hidden;/, 'tab bar and workspace fit within the viewport');
assert.match(css, /\.app-shell \{[^}]*height: 100%;[^}]*overflow: hidden;/, 'the active tab workspace uses the space below the tab bar');
assert.match(css, /\.workspace-tab-bar \{[^}]*flex: 0 0 var\(--workspace-pagebar-height\);/, 'page tabs remain in a fixed bar below the beam bar');
assert.match(css, /\.app-sidebar \{[^}]*inset: var\(--workspace-tabbar-height\) auto 0 0;/, 'sidebar starts below the page tab bar');
assert.match(css, /\.app-sidebar \{[^}]*padding: 54px 8px 20px;/, 'sidebar navigation clears the toggle below the new tab bar');
assert.match(css, /@media print[\s\S]*html, body, #root \{[^}]*overflow: visible !important;/, 'printing restores document flow and page breaks');
const deckCss = readFileSync(path.join(root, 'src/paper-deck.css'), 'utf8');
assert.match(deckCss, /\.pd-aside \.pd-history \{[^}]*overflow-y: auto;[^}]*overscroll-behavior: contain;/, 'history scroll cannot propagate into the working paper');
assert.match(deckCss, /\.pd-aside \.pd-history \{[^}]*padding: 4px 24px 10px;/, 'small-paper previews have a 24px inset on both sides of the scrollbar lane');
assert.match(deckCss, /\.pd-aside-actions \{[^}]*margin-bottom: 4px;/, 'New paper sits close to the thumbnail history');
assert.match(deckCss, /\.pd-aside \.pd-history \{[^}]*margin: 4px auto 0;/, 'thumbnail list starts close to the New paper button');
assert.ok(!deckCss.includes('.pd-aside-title'), 'Weft title is removed from below New paper');
assert.match(deckCss, /\.pd-history-paper\.is-copy \.pd-copy \{ left: -24px; \}/, 'copy icon moves into the left inset only on copied papers');
assert.match(deckCss, /\.pd-copy \{[^}]*left: -10px; bottom: 0;/, 'original paper copy icon retains its approved position');
assert.match(deckCss, /\.pd-delete \{[^}]*right: -8px; bottom: 0; top: auto;/, 'delete icon stays at the lower-right corner of each small paper');
assert.match(css, /\.paper-stage\.has-design-history \{[^}]*150px; gap: 0;/, 'small-paper rail touches the working-paper pane with no gap');
assert.match(css, /\.main-wrap \{[^}]*padding-right: 0;/, 'small-paper history scrollbar reaches the outer frame without a right-side inset');
assert.doesNotMatch(css, /\.paper-scroll-pane \{[^}]*scrollbar-gutter: stable/, 'main paper does not reserve an empty scrollbar gutter');
assert.match(deckCss, /\.pd-aside \.pd-history \{[^}]*scrollbar-color: #4338ca #e8edf7/, 'saved-paper scrollbar matches the New paper button palette');
assert.match(deckCss, /\.pd-aside \.pd-history::-webkit-scrollbar-thumb \{[^}]*background: linear-gradient\(110deg, #27afe7, #4338ca\);/, 'saved-paper scrollbar uses the New paper button gradient');
assert.match(deckCss, /\.pd-aside \.pd-history \{[^}]*scrollbar-gutter: auto/, 'history only uses scrollbar space when needed');
assert.match(deckCss, /\.pd-aside \.pd-history \{[^}]*scrollbar-width: auto/, 'history scrollbar uses the wider native size where custom widths are unavailable');
assert.match(deckCss, /\.pd-aside \.pd-history::-webkit-scrollbar \{ width: 17\.5px; \}/, 'history scrollbar is widened 25 percent from its previous width');
assert.match(css, /\.paper-scroll-pane \{[^}]*scrollbar-color: #7f7f7f #e8edf7/, 'working-paper scrollbar matches the DESIGN NO heading gray');
assert.match(css, /\.paper-scroll-pane::-webkit-scrollbar \{ width: 14px; height: 14px; \}/, 'working-paper scrollbar thickness is widened by about 50 percent');
assert.match(css, /\.paper-scroll-pane::-webkit-scrollbar-thumb \{[^}]*background: #7f7f7f/, 'working-paper scrollbar thumb uses the DESIGN NO heading gray');
assert.match(deckCss, /\.pd-aside-actions \.new-paper-button \{ width: 100%; \}/, 'New paper spans the small-paper thumbnail width');
assert.match(css, /\.main-wrap, \.paper-scroll-pane \{ height: auto !important;[^}]*overflow: visible !important;/, 'printing expands the scroll pane so no report content is clipped');
assert.match(css, /\.workspace-zoom-dock \{[^}]*position: fixed;[^}]*right: 0; bottom: 0;/, 'zoom and Fit screen sit in a bottom-right status dock');
assert.match(css, /\.workspace-zoom-dock \{[^}]*display: grid;[^}]*grid-template-columns: minmax\(0, 1fr\) auto minmax\(0, 1fr\);/, 'bottom dock keeps a true center slot for the selected Weft title');
assert.match(css, /\.workspace-weft-indicator \{[^}]*grid-column: 2;[^}]*justify-self: center;[^}]*color: #7f7f7f; font: 700 17px Cambria, Georgia, serif;/, 'selected Weft title is centered, larger, bold and gray');
assert.match(css, /\.workspace-zoom-controls \{[^}]*display: flex;[^}]*align-items: center;/, 'zoom, slider and Fit screen share one row');
assert.match(source, /<div className="utility-strip no-print">\s*<button className="pd-btn" type="button" onClick=\{backToPapers\} data-testid="button-back-to-papers">Back to papers<\/button>/, 'Back to papers takes the former New paper position at the left of the toolbar');
assert.match(source, /onNewPaper: \(\) => startDesign\(sheet\.weftRows\.length, paperQuality\.names\[sheet\.weftRows\.length\]\)/, 'New paper retains its Weft count and receives that category quality title');
assert.equal((source.match(/<button[^>]*data-testid="button-new-design"/g) ?? []).length, 0, 'New paper is owned by the right-side PaperDeck');
assert.ok(source.includes('className="workspace-zoom-dock no-print"') && source.includes('className="workspace-weft-indicator"') && source.includes('<WorkspaceZoomControls />'), 'the selected Weft title and zoom controls share the bottom dock');
assert.ok(source.includes('{sheet.weftRows.length} Weft</span>'), 'bottom status displays the active paper Weft count');
assert.ok(source.includes('onSelectWeft: (count: number) => selectWeft(count, paperQuality.names[count])'), 'template buttons open the editor using the selected category quality title');
assert.ok(source.includes('function AppWorkspace({ tabId, onPendingUploadsChange }') && source.includes('key={activeTabId} tabId={activeTabId}'), 'switching tabs reloads the matching independent workspace');
assert.ok(source.includes('<WorkspaceTabBar') && source.includes('onAdd={addTab}') && source.includes('onRename={renameTab}'), 'top bar provides add and rename actions');
assert.ok(source.includes('workspaceStorageKeys(tabId)'), 'workspace storage is scoped to the active page set');
assert.ok(source.includes('isCopy: document.copyMarker === true'), 'history receives the saved copy marker state');
assert.ok(source.includes("hidden={activeSection !== 'designer' || !editing}"), 'the large editor stays hidden until a paper is opened');
assert.ok(source.includes('onClick={backToPapers} data-testid="button-back-to-papers"'), 'Back to papers returns directly to the horizontal chooser');
assert.ok(!source.includes('setSelectedWeft'), 'no intermediate category-only screen state remains');
console.log('PASS: Weft selection → editor plus right-hand history in one step, safe latest-paper reopening, blank first-use editor, no duplicates, and direct Back navigation.');

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/workspace-zoom-check.cjs');
await build({
  stdin: {
    contents: `export * from './src/workspace-zoom'; export { default as PaperEditorViewport } from './src/PaperEditorViewport'; export { default as WorkspaceZoomSurface, surfaceDisplayScale } from './src/WorkspaceZoomSurface';`,
    resolveDir: root,
    loader: 'tsx',
  },
  outfile, bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
  external: ['react', 'lucide-react'],
});
const { WorkspaceZoomProvider, WorkspaceZoomControls, PaperEditorViewport, WorkspaceZoomSurface, clampZoomPercent, surfaceDisplayScale } = require(outfile);
const { createElement: h, Fragment } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const html = renderToStaticMarkup(h(WorkspaceZoomProvider, null,
  h(Fragment, null, h(WorkspaceZoomControls),
    h(PaperEditorViewport, { hidden: false }, 'Report'),
    h(WorkspaceZoomSurface, { className: 'sales-section' }, 'Library'))));
for (const id of ['button-zoom-in', 'button-zoom-out', 'zoom-slider', 'zoom-percent', 'button-fit-screen']) {
  assert.ok(html.includes(`data-testid="${id}"`), `${id} is present`);
}
assert.ok(html.includes('100%') && html.includes('Fit screen'));
assert.ok(html.indexOf('button-zoom-out') < html.indexOf('zoom-slider')
  && html.indexOf('zoom-slider') < html.indexOf('button-zoom-in')
  && html.indexOf('button-zoom-in') < html.indexOf('zoom-percent')
  && html.indexOf('zoom-percent') < html.indexOf('button-fit-screen'),
'zoom slider, percentage and Fit screen are presented together in one status-bar row');
assert.ok(!html.includes('Fit page') && !html.includes('Fit width'), 'old per-paper controls are removed');
assert.throws(() => renderToStaticMarkup(h(WorkspaceZoomControls)), /WorkspaceZoomProvider is required/, 'future views must use the shared provider');
assert.equal(clampZoomPercent(0), 10);
assert.equal(clampZoomPercent(450), 300);
assert.equal(clampZoomPercent(Number.NaN), 100);
assert.equal(clampZoomPercent(123.6), 124);
assert.equal(surfaceDisplayScale({ mode: 'manual', percent: 150 }, 800, 600, 800, 1200), 1.5);
assert.equal(surfaceDisplayScale({ mode: 'auto', percent: 100 }, 800, 600, 800, 1200), 1);
assert.equal(surfaceDisplayScale({ mode: 'fit', percent: 100 }, 800, 602, 800, 1200), 0.5);
assert.equal(surfaceDisplayScale({ mode: 'fit', percent: 100 }, 800, 2000, 1600, 600), 0.5);
const app = readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
assert.ok(app.includes('className="workspace-zoom-dock no-print"') && app.includes('className="workspace-weft-indicator"') && app.includes('<WorkspaceZoomControls />'), 'shared controls and active Weft title share the bottom status dock');
assert.ok(!app.includes('PaperFitControls'), 'paper toolbar no longer owns fit buttons');
assert.ok(app.includes('<WorkspaceZoomSurface className="sales-section'), 'Sales uses shared zoom');
assert.ok(app.includes('<WorkspaceZoomSurface className="deck-main'), 'chooser uses shared zoom');
const css = readFileSync(path.join(root, 'src/index.css'), 'utf8');
assert.match(css, /transition: zoom 120ms ease-out/);
assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'), 'smooth zoom respects reduced-motion settings');
assert.match(css, /@media print[\s\S]*zoom: 1 !important;/, 'manual zoom does not alter printed scale');
console.log('PASS: one shared bottom status dock, controls, limits, workspace fit math, Designer/Sales/chooser integration and print isolation.');

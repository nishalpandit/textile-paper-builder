import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/public-sample-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/account/SamplePaperPreview.tsx')],
  outfile, bundle: true, format: 'cjs', platform: 'node', jsx: 'automatic',
  external: ['react', 'react-dom'], loader: { '.css': 'empty' },
  define: { 'import.meta.env.BASE_URL': '"/"' },
});
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  get() { throw new Error('The public sample must never access saved user papers.'); },
});
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const Preview = require(outfile).default;
const html = renderToStaticMarkup(React.createElement(Preview));
assert.match(html, /pd-preview-page/);
assert.match(html, /TEXTILE PAPER BUILDER/);
assert.match(html, /JQ-024/);
assert.match(html, /TEAL POLYESTER/);
assert.match(html, /CRIMSON VISCOSE/);
assert.match(html, /GOLD VISCOSE/);
assert.match(html, /sample-color-jacquard\.jpg/);
assert.doesNotMatch(html, /reference-paper-preview/);
assert.match(html, />112</); // 896 cards / 8-inch design height.
console.log('PASS: real paper renderer, original four-Weft sample, calculated totals and no reads or writes to saved user papers.');

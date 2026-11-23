import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outdir = path.join(root, '.cache/public-sample-check');
await build({
  entryPoints: {
    preview: path.join(root, 'src/account/SamplePaperPreview.tsx'),
    thumbnail: path.join(root, 'src/PaperThumbnail.tsx'),
    catalog: path.join(root, 'src/account/sample-paper-catalog.ts'),
    sheet: path.join(root, 'src/account/sample-paper-sheet.ts'),
    rotation: path.join(root, 'src/account/sample-paper-rotation.ts'),
  },
  outdir, outExtension: { '.js': '.cjs' }, bundle: true, format: 'cjs', platform: 'node', jsx: 'automatic',
  external: ['react', 'react-dom'], loader: { '.css': 'empty' },
  define: { 'import.meta.env.BASE_URL': '"/"' },
});
for (const key of ['localStorage', 'sessionStorage', 'indexedDB']) {
  Object.defineProperty(globalThis, key, {
    configurable: true,
    get() { throw new Error('The public samples must never access saved user papers.'); },
  });
}
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const Preview = require(path.join(outdir, 'preview.cjs')).default;
const Thumbnail = require(path.join(outdir, 'thumbnail.cjs')).default;
const { samplePaperDesigns: designs } = require(path.join(outdir, 'catalog.cjs'));
const { createSamplePaperSheet } = require(path.join(outdir, 'sheet.cjs'));
const { shuffleSampleOrder, nextSampleRotation, shouldPauseSamples, armSampleTimer, SAMPLE_INTERVAL_MS, SAMPLE_FADE_MS } = require(path.join(outdir, 'rotation.cjs'));
const html = renderToStaticMarkup(React.createElement(Preview));
assert.match(html, /pd-preview-page/);
assert.match(html, /TEXTILE PAPER BUILDER/);
assert.match(html, /DEMO-/);
assert.match(html, /welcome-samples\//);
assert.doesNotMatch(html, /reference-paper-preview/);
assert.match(html, />112</); // 896 cards / 8-inch design height.
assert.equal((html.match(/pd-preview-page/g) || []).length, 1, 'Only one paper is mounted initially.');
assert.doesNotMatch(html, /button-pause-samples|button-next-sample|welcome-sample-counter/);
assert.doesNotMatch(html, /<button/);
assert.match(html, /sample-design-name/);
assert.equal(designs.length, 12);
assert.equal(new Set(designs.map(item => item.slug)).size, 12);
const images = new Set();
const freeze = value => {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
};
for (const [index, design] of designs.entries()) {
  const sheet = freeze(createSamplePaperSheet('/example/', design));
  const before = JSON.stringify(sheet);
  assert.match(sheet.swatch, /^\/example\/welcome-samples\//);
  assert.equal(sheet.weftRows.length, 4);
  const paper = renderToStaticMarkup(React.createElement(Thumbnail, { weftCount: 4, sheet }));
  assert.ok(paper.includes(`DEMO-${String(index + 1).padStart(2, '0')}`));
  assert.equal(JSON.stringify(sheet), before, 'Rendering must not modify a sample.');
  const asset = path.join(root, `public/welcome-samples/${design.slug}.jpg`);
  assert.ok(statSync(asset).size < 350_000, 'Keep samples lightweight.');
  const bytes = readFileSync(asset);
  assert.equal(bytes[0], 255); assert.equal(bytes[1], 216);
  images.add(createHash('sha256').update(bytes).digest('hex'));
}
assert.equal(images.size, 12, 'Twelve genuinely different image assets are required.');
assert.throws(() => createSamplePaperSheet('/', { ...designs[0], slug: 'unknown' }), /Unknown/);
for (const count of [0, -1, 1.5, NaN]) assert.throws(() => shuffleSampleOrder(count));
assert.deepEqual(shuffleSampleOrder(1, 0), [0]);
let seed = 53;
const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
let state = { order: shuffleSampleOrder(12, null, random), position: 0 };
let last = null;
const rounds = new Set();
for (let round = 0; round < 200; round++) {
  const seen = [];
  for (let item = 0; item < 12; item++) {
    freeze(state);
    const current = state.order[state.position];
    assert.notEqual(current, last, 'Never repeat adjacent papers, including cycle boundaries.');
    seen.push(current); last = current;
    state = nextSampleRotation(state, random);
  }
  assert.equal(new Set(seen).size, 12, 'Every paper must appear before the next round.');
  rounds.add(seen.join(','));
}
assert.ok(rounds.size > 100, 'The sequence should actually vary.');
const flags = { focused: false, reducedMotion: false, hidden: false };
assert.equal(shouldPauseSamples(flags), false);
for (const key of Object.keys(flags)) assert.equal(shouldPauseSamples({ ...flags, [key]: true }), true);
assert.equal(SAMPLE_INTERVAL_MS, 7000); assert.equal(SAMPLE_FADE_MS, 1200);
let scheduled = 0, cancelled = 0, advanced = 0, tick;
const schedule = (callback, delay) => {
  assert.equal(delay, 7000); scheduled++; tick = callback;
  return () => { cancelled++; };
};
const cleanup = armSampleTimer(() => { advanced++; }, true, schedule);
assert.equal(advanced, 0); tick(); assert.equal(advanced, 1);
cleanup(); assert.equal(cancelled, 1);
armSampleTimer(() => { advanced++; }, false, schedule)();
assert.equal(scheduled, 1, 'Paused or not-ready slides must not schedule a change.');
assert.doesNotMatch(readFileSync(path.join(root, 'src/account/SamplePaperPreview.tsx'), 'utf8'), /onPointerEnter|onMouseEnter|setHovered/);
console.log('PASS: 12 unique original sheets/assets, immutable rendering, 200 non-repeating shuffled rounds, 7-second timing, slower fade, no hover pause, no visible counter or playback controls, cancellation and no saved-paper storage access.');

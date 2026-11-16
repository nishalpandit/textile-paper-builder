import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, '.cache/paper-viewport-regression.cjs');
await build({
  entryPoints: [path.join(root, 'src/PaperEditorViewport.tsx')],
  outfile: output,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  external: ['react'],
});
const { observePaperDisplay, paperDisplaySize } = require(output);
const originals = Object.fromEntries(['ResizeObserver', 'requestAnimationFrame', 'cancelAnimationFrame']
  .map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
const observers = [];
const frames = new Map();
let nextFrame = 0;
globalThis.ResizeObserver = class {
  constructor(callback) { this.callback = callback; observers.push(this); }
  observe(element) { this.element = element; this.observed = [...(this.observed ?? []), element]; }
  disconnect() { this.disconnected = true; }
};
globalThis.requestAnimationFrame = callback => {
  const id = ++nextFrame;
  frames.set(id, callback);
  return id;
};
globalThis.cancelAnimationFrame = id => frames.delete(id);
const flushFrame = () => {
  const callbacks = [...frames.values()];
  frames.clear();
  for (const callback of callbacks) callback();
};
try {
  const writes = [];
  const element = { querySelector: () => null, style: { setProperty: (name, value) => writes.push([name, value]) } };
  const stop = observePaperDisplay(element);
  const observer = observers.at(-1);
  const resize = (width, height = 1000) => observer.callback([{ target: element, contentRect: { width, height } }]);
  assert.equal(observer.element, element);

  resize(1600);
  assert.equal(writes.length, 0, 'observer delivery must not synchronously mutate layout');
  assert.equal(frames.size, 1);
  resize(1600, 2400);
  resize(1580, 2300);
  assert.equal(frames.size, 1, 'rapid resizing coalesces into one animation frame');
  flushFrame();
  assert.deepEqual(writes, [
    ['--paper-display-scale', String(paperDisplaySize(1580).scale)],
    ['--paper-display-width', '1430px'],
  ], 'frame applies the latest measured width');

  resize(1580, 3500);
  resize(1580.1, 3600);
  assert.equal(frames.size, 0, 'height-only zoom feedback and subpixel jitter do not restart the observer loop');
  resize(0);
  resize(Number.NaN);
  resize(-1);
  assert.equal(frames.size, 0, 'hidden and invalid measurements are ignored');

  resize(500);
  flushFrame();
  assert.deepEqual(writes.slice(-2), [
    ['--paper-display-scale', '1'],
    ['--paper-display-width', '720px'],
  ], 'small viewports do not shrink the readable report');
  resize(1600);
  assert.equal(frames.size, 1);
  stop();
  assert.equal(observer.disconnected, true);
  assert.equal(frames.size, 0, 'unmount cancels pending layout work');
  resize(1500);
  assert.equal(frames.size, 0, 'late notifications cannot write after cleanup');
  const scrolledWrites = [];
  const scrollingElement = {
    querySelector: () => ({ offsetWidth: 740, clientWidth: 720 }),
    style: { setProperty: (name, value) => scrolledWrites.push([name, value]) },
  };
  const stopScrolling = observePaperDisplay(scrollingElement);
  observers.at(-1).callback([{ target: scrollingElement, contentRect: { width: 1600 } }]);
  flushFrame();
  assert.deepEqual(scrolledWrites, [
    ['--paper-display-scale', String(1430 / 720)],
    ['--paper-display-width', '1450px'],
  ], 'report fits inside its own scrollbar without moving the right-hand rail');
  assert.deepEqual(paperDisplaySize(500, 20), { scale: 1, width: 740 }, 'narrow screens retain a full-size paper plus scrollbar');
  stopScrolling();
  const pagePane = { offsetWidth: 1380, clientWidth: 1360, clientHeight: 602, scrollTop: 200, scrollLeft: 10 };
  const pagePaper = { offsetHeight: 1200 };
  const pageWrites = [];
  const pageElement = {
    querySelector: selector => selector === '.paper-scroll-pane' ? pagePane : selector === '.design-files' ? null : pagePaper,
    style: { setProperty: (name, value) => pageWrites.push([name, value]) },
  };
  const stopPage = observePaperDisplay(pageElement, 'page');
  const pageObserver = observers.at(-1);
  pageObserver.callback([{ target: pageElement, contentRect: { width: 1600 } }]);
  assert.equal(pageWrites.length, 0, 'Fit page still defers layout writes');
  flushFrame();
  assert.equal(pageWrites.at(-2)[1], '0.5', 'Fit page fits the full natural paper height with a small safety margin');
  assert.equal(pagePane.scrollTop, 0);
  assert.equal(pagePane.scrollLeft, 0);
  pageObserver.callback([{ target: pagePaper }]);
  assert.equal(frames.size, 0, 'unchanged paper measurements do not create zoom feedback');
  pagePaper.offsetHeight = 1500;
  pageObserver.callback([{ target: pagePaper }]);
  flushFrame();
  assert.equal(pageWrites.at(-2)[1], '0.4', 'Fit page updates when more report content increases its height');
  pagePane.clientHeight = 752;
  pageObserver.callback([{ target: pagePane }]);
  flushFrame();
  assert.equal(pageWrites.at(-2)[1], '0.5', 'Fit page responds to available viewport height changes');
  const narrowPage = paperDisplaySize(800, 20, 'page', 2000, 1040);
  assert.equal(narrowPage.scale, 630 / 720, 'Fit page also respects available screen width');
  assert.equal(paperDisplaySize(1600, 20, 'manual', 600, 1040, 150).scale, 1.5, 'manual zoom uses the shared workspace percentage');
  assert.equal(paperDisplaySize(800, 20, 'manual', 600, 1040, 50).scale, 0.5, 'manual zoom permits a smaller overview without changing the report');
  stopPage();
  const attachmentPane = { offsetWidth: 1380, clientWidth: 1360, clientHeight: 602, scrollTop: 120, scrollLeft: 10 };
  let attachmentScale = 1;
  let attachmentBottom = 1000;
  const attachmentPaper = { offsetHeight: 800, getBoundingClientRect: () => ({ top: 0, bottom: 800 * attachmentScale }) };
  const attachmentFiles = { offsetHeight: 180, getBoundingClientRect: () => ({ top: 820 * attachmentScale, bottom: attachmentBottom * attachmentScale }) };
  const attachmentWrites = [];
  const attachmentElement = {
    querySelector: selector => selector === '.paper-scroll-pane' ? attachmentPane : selector === '.design-files' ? attachmentFiles : attachmentPaper,
    style: {
      getPropertyValue: () => String(attachmentScale),
      setProperty: (name, value) => {
        attachmentWrites.push([name, value]);
        if (name === '--paper-display-scale') attachmentScale = Number(value);
      },
    },
  };
  const stopAttachments = observePaperDisplay(attachmentElement, 'page');
  const attachmentObserver = observers.at(-1);
  attachmentObserver.callback([{ target: attachmentElement, contentRect: { width: 1600 } }]);
  flushFrame();
  assert.ok(attachmentObserver.observed.includes(attachmentFiles), 'Fit screen observes the uploaded-files area for changes');
  assert.equal(attachmentWrites.at(-2)[1], '0.6', 'Fit screen scales the paper and uploaded-file area into the viewport together');
  assert.equal(attachmentPane.scrollTop, 0);
  assert.equal(attachmentPane.scrollLeft, 0);
  attachmentBottom = 1200;
  attachmentObserver.callback([{ target: attachmentFiles }]);
  flushFrame();
  assert.equal(attachmentWrites.at(-2)[1], '0.5', 'Fit screen recalculates when uploaded files add height');
  stopAttachments();
  console.log('PASS: deferred viewport layout, latest-width coalescing, height-loop prevention, hidden measurements, readable scale and cleanup.');
} finally {
  for (const [key, descriptor] of Object.entries(originals)) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
}

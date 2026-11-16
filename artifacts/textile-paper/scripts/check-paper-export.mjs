import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/paper-export-check.cjs');
await build({ entryPoints: [path.join(root, 'src/paper-export.ts')], outfile, bundle: true, platform: 'node', format: 'cjs' });
const { exportName, planPaperExport, writePaperJpg } = require(outfile);
assert.equal(exportName('Bright / Beam', 'Beam'), 'Bright - Beam');
assert.equal(exportName('क्वालिटी ४०', 'Page'), 'क्वालिटी ४०');
assert.equal(exportName('CON', 'Page'), '_CON');
assert.equal(exportName('..', 'Page'), 'Page');
assert.equal(exportName('   ', 'Page'), 'Page');
assert.equal(exportName('A:B*?. ', 'Page'), 'A-B--');
const design = (name, isCopy = false, weftCount = 1) => ({
  id: crypto.randomUUID(), isCopy, weftCount, sheet: { details: { designNo: name } },
});
const plan = planPaperExport([design('ABC'), design('abc'), design('ABC', true), design('', false, 4)], 'Roto', 'Page 1');
assert.deepEqual(plan.papers.map(p => p.name), ['ABC.jpg', 'abc (2).jpg', 'ABC (Copy).jpg', 'Untitled-4Weft.jpg']);
assert.deepEqual([plan.beam, plan.page], ['Roto', 'Page 1']);
assert.equal(planPaperExport([], 'Beam', 'Page').papers.length, 0);

const files = new Map([['ABC.jpg', 'original'], ['ABC (2).jpg', 'original two']]);
const folder = {
  async getFileHandle(name, options) {
    if (!options?.create && !files.has(name)) throw new DOMException('Not found', 'NotFoundError');
    return { async createWritable() { return {
      async write(blob) { files.set(name, await blob.text()); },
      async close() {}, async abort() {},
    }; } };
  },
};
assert.equal(await writePaperJpg(folder, 'ABC.jpg', new Blob(['new'])), 'ABC (3).jpg');
assert.equal(files.get('ABC.jpg'), 'original');
assert.equal(files.get('ABC (2).jpg'), 'original two');
assert.equal(files.get('ABC (3).jpg'), 'new');
let writes = 0;
await assert.rejects(writePaperJpg({
  async getFileHandle() { throw new DOMException('Denied', 'NotAllowedError'); },
}, 'ABC.jpg', new Blob()), { name: 'NotAllowedError' });
await assert.rejects(writePaperJpg({
  async getFileHandle(_, options) {
    if (!options?.create) throw new DOMException('Not found', 'NotFoundError');
    return { async createWritable() { return {
      async write() { writes++; throw new Error('Disk full'); },
      async close() { assert.fail('Must not close after failed write'); },
      async abort() { writes++; },
    }; } };
  },
}, 'ABC.jpg', new Blob()), /Disk full/);
assert.equal(writes, 2, 'failed write aborts the stream and is reported');
console.log('Paper export naming, hierarchy, duplicate safety, permissions and failed-write checks passed.');

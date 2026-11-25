import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = new URL('../', import.meta.url).pathname;
const outfile = `${root}.cache/matching-paper-numbers.cjs`;
await build({ stdin: { contents: `
 export * from './src/matching/paper-numbers';
 export * from './src/matching/paper-workspace-storage';
 export * from './src/paper-workspace';
 export * from './src/workspace-tabs';
`, resolveDir: root, loader: 'ts' }, outfile, bundle: true, platform: 'node', format: 'cjs', external: ['react'] });
const { nextMatchingPaperNumber: next, matchingNumbersKey, matchingBeamsKey, workspaceStorageKeys,
  workspaceFromLegacy, startPaperDesign, copyPaperDesign, openPaperDesign, numberNewPaper } = require(outfile);
const values = new Map([['loom-paper-designs-v1', 'Designer data untouched']]);
const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
assert.equal(next(1, storage), 'M1-1');
assert.equal(next(1, storage), 'M1-1', 'Without a saved paper the first number remains available');
assert.equal(next(2, storage), 'M2-1');
for (let i = 3; i <= 12; i++) assert.equal(next(i, storage), `M${i}-1`);
const row = i => ({ id: `row-${i}`, marker: String(i + 1), rowLabel: String(i + 1), denier: '', yarn: '', rxp: '', wpm: '', card: '' });
const blank = count => ({ blankTemplateVersion: 1, weftFormulaVersion: 1,
  details: { brand: '', date: '2026-11-25', designNo: '', width: '', warp: '1', onLoomPick: '', designHeight: '', totalMeters: '100',
    referenceWpm: '', referenceWeight: '', warpNote: "Lino end's", weftWastage: '10', weftTotalCard: null },
  warpRows: [row(20)], weftRows: Array.from({ length: count }, (_, i) => row(i)), edgeRows: { selvedge: row(21), lino: row(22) },
  swatch: null, swatchScale: 100, swatchScaleY: 100, cellFormats: {} });
const before = workspaceFromLegacy(blank(1));
const created = numberNewPaper(before, startPaperDesign(before, blank(1), 'Renamed quality'), 'M1-7');
assert.equal(created.sheet.details.designNo, 'M1-7');
assert.equal(created.documents[0].designNoReviewBase, undefined);
const copied = numberNewPaper(created, copyPaperDesign(created, created.activeId), 'M1-8');
assert.equal(copied.sheet.details.designNo, 'M1-8');
assert.equal(copied.documents.find(doc => doc.id === created.activeId).sheet.details.designNo, 'M1-7');
const opened = openPaperDesign(copied, created.activeId);
assert.equal(numberNewPaper(copied, opened, 'M1-999').sheet.details.designNo, 'M1-7', 'Reopening must never renumber');
const archiveKey = workspaceStorageKeys('matching-another-page').archive;
storage.setItem(matchingBeamsKey, JSON.stringify({ version: 1, activeBeamId: 'beam-2',
  beams: [{ id: 'beam-2', name: 'Beam 2', activeTabId: 'matching-another-page', tabs: [{ id: 'matching-another-page', name: 'Page 1' }] }] }));
storage.setItem(archiveKey, JSON.stringify({ version: 1, activeId: copied.activeId, documents: copied.documents }));
assert.equal(next(1, storage), 'M1-9', 'Scan all Matching pages for existing/edited numbers');
const saveDocuments = documents => storage.setItem(archiveKey, JSON.stringify({
  version: 1, activeId: documents[0]?.id ?? null, documents,
}));
saveDocuments([]);
let sequence = before;
for (let i = 1; i <= 3; i++) {
  const number = next(1, storage);
  assert.equal(number, `M1-${i}`, 'Each successfully saved new paper advances the series');
  sequence = numberNewPaper(sequence, startPaperDesign(sequence, blank(1), 'M1'), number);
  saveDocuments(sequence.documents);
}
saveDocuments([created.documents[0]]);
assert.equal(next(1, storage), 'M1-8', 'Deleting the last paper makes its number available again');
const middle = numberNewPaper(created, copyPaperDesign(created, created.activeId), 'M1-6').documents.find(document => document.sheet.details.designNo === 'M1-6');
const highestPaper = copied.documents.find(document => document.sheet.details.designNo === 'M1-8');
saveDocuments([middle, created.documents[0], highestPaper]);
const beforeMiddleDeletion = JSON.stringify([middle, highestPaper]);
saveDocuments([middle, highestPaper]);
assert.equal(next(1, storage), 'M1-9', 'A gap in the middle must not renumber surviving papers');
assert.equal(JSON.stringify([middle, highestPaper]), beforeMiddleDeletion);
saveDocuments([]);
assert.equal(next(1, storage), 'M1-1', 'Deleting every paper in the series restarts at 1');
saveDocuments([highestPaper]);
assert.equal(next(1, storage), 'M1-9', 'Numbers on another surviving page must still be respected');
values.delete(archiveKey);
assert.equal(next(1, storage), 'M1-1', 'Removing the page containing the last papers restarts at 1');
const raw = storage.getItem(matchingNumbersKey);
assert.throws(() => next(1, { ...storage, setItem() { throw new Error('Quota exceeded'); } }), /Quota/);
assert.equal(storage.getItem(matchingNumbersKey), raw);
for (const count of [0, 13, 1.5]) assert.throws(() => next(count, storage));
storage.setItem(matchingNumbersKey, '{invalid');
assert.throws(() => next(1, storage));
assert.equal(storage.getItem(matchingNumbersKey), '{invalid');
assert.equal(storage.getItem('loom-paper-designs-v1'), 'Designer data untouched');
assert.equal(startPaperDesign(before, blank(1)).sheet.details.designNo, '', 'Designer numbering remains manual');
console.log('PASS: independent M1–M12 series; new/copy/reopen; reuse last deleted number, restart empty series/page, preserve middle gaps and surviving numbers, quota/corruption safeguards and unchanged Designer.');

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const viteRequire = createRequire(require.resolve('vite/package.json'));
const { build } = viteRequire('esbuild');

const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/paper-workspace-check.cjs');
await build({ entryPoints: [path.join(root, 'src/paper-workspace.ts')], outfile, bundle: true, platform: 'node', format: 'cjs', external: ['react'] });
const { workspaceFromLegacy, startPaperDesign, updatePaperDesign, openPaperDesign, copyPaperDesign, parsePaperArchive, hasSheetEntries, removePaperDesign, selectWeftPaper, applyWarpDetails, resetWarpDetails, applyTitleDetails, resetTitleDetails, needsDesignNumberEntry, applyWeftDetails, resetWeftDetails } = require(outfile);

const row = () => ({ id: crypto.randomUUID(), marker: '1', yarn: '', denier: '', rxp: '', wpm: '', card: '' });
function blank(count = 1) {
  return {
    blankTemplateVersion: 1, weftFormulaVersion: 1,
    details: { brand: '', date: '2026-10-26', designNo: '', width: '', warp: '1', onLoomPick: '', designHeight: '', totalMeters: '100', referenceWpm: '', referenceWeight: '', warpNote: "Lino end's", weftWastage: '10', weftTotalCard: null },
    warpRows: [row()], weftRows: Array.from({ length: count }, (_, i) => ({ ...row(), marker: String(i + 1), rowLabel: String(i + 1) })),
    edgeRows: { selvedge: row(), lino: row() }, swatch: null, swatchScale: 100, swatchScaleY: 100, cellFormats: {},
  };
}

assert.equal(hasSheetEntries(blank()), false, 'operational defaults do not create a phantom saved design');
let workspace = workspaceFromLegacy(blank());
assert.equal(workspace.documents.length, 0);
assert.equal(workspace.editing, false, 'landing deck is always first');

const legacy = blank();
legacy.details.designNo = 'EXISTING REPORT';
legacy.details.width = '62';
legacy.weftRows[0].card = '900';
legacy.swatch = 'data:image/png;base64,test-image';
workspace = workspaceFromLegacy(legacy);
const legacyId = workspace.activeId;
assert.equal(workspace.documents.length, 1, 'existing filled sheet is imported once');
assert.deepEqual(workspace.sheet, legacy);

workspace = startPaperDesign(workspace, blank(5));
const olderId = workspace.activeId;
assert.equal(workspace.sheet.weftRows.length, 5);
assert.equal(workspace.editing, true);
let edited = structuredClone(workspace.sheet);
edited.details.designNo = 'OLDER FIVE';
edited.details.width = '60';
edited.weftRows[4].card = '750';
workspace = updatePaperDesign(workspace, edited);
const fifthRowId = workspace.sheet.weftRows[4].id;
workspace = startPaperDesign(workspace, blank(5));
const newerId = workspace.activeId;
edited = structuredClone(workspace.sheet);
edited.details.designNo = 'NEWER FIVE';
edited.weftRows[0].yarn = 'Viscose';
workspace = updatePaperDesign(workspace, edited);
assert.deepEqual(workspace.documents.map(item => item.id), [newerId, olderId, legacyId], 'new same-Weft design is prepended without overwriting older design');

workspace = openPaperDesign(workspace, olderId);
assert.equal(workspace.sheet.details.designNo, 'OLDER FIVE');
assert.equal(workspace.sheet.weftRows[4].card, '750');
assert.equal(workspace.sheet.weftRows[4].id, fifthRowId);
const createdAt = workspace.documents.find(item => item.id === olderId).createdAt;
edited = structuredClone(workspace.sheet);
edited.details.width = '64';
workspace = updatePaperDesign(workspace, edited);
assert.deepEqual(workspace.documents.map(item => item.id), [newerId, olderId, legacyId], 'editing/opening older design does not reorder creation history');
assert.equal(workspace.documents.find(item => item.id === olderId).createdAt, createdAt);
assert.equal(workspace.documents.find(item => item.id === newerId).sheet.details.width, '', 'typing corrections stays local until explicit Apply');
assert.equal(workspace.documents.find(item => item.id === legacyId).sheet.swatch, legacy.swatch);

const archive = parsePaperArchive(JSON.stringify({ version: 1, documents: workspace.documents, activeId: olderId }));
assert.equal(archive.documents.length, 3);
assert.equal(archive.documents.find(item => item.id === olderId).sheet.details.width, '64');
assert.equal(archive.documents.find(item => item.id === olderId).sheet.weftRows[4].id, fifthRowId, 'reload preserves row identity and entered values');
const copySource = {
  ...workspace,
  documents: workspace.documents.map(document => {
    if (document.id !== olderId) return document;
    const sheet = structuredClone(document.sheet);
    sheet.details.designHeight = '20';
    sheet.weftRows[0].card = '600';
    sheet.details.onLoomPick = '30';
    return { ...document, sheet, designFileOwners: ['existing-file-owner'] };
  }),
};
const originalPaper = copySource.documents.find(document => document.id === olderId);
const copiedWorkspace = copyPaperDesign(copySource, olderId);
const copiedId = copiedWorkspace.activeId;
const copiedPaper = copiedWorkspace.documents.find(document => document.id === copiedId);
assert.ok(copiedId && copiedId !== olderId, 'copy receives a new paper ID');
assert.equal(copiedWorkspace.editing, true, 'copy opens ready for editing');
assert.deepEqual(copiedWorkspace.documents.map(document => document.id), [newerId, olderId, copiedId, legacyId], 'copy is placed immediately below its source paper in history');
assert.equal(copiedPaper.copyMarker, true, 'new copy is visibly marked until its Design No changes');
assert.deepEqual(copiedPaper.sheet, originalPaper.sheet, 'copy preserves all paper entries, image and formatting');
assert.notEqual(copiedPaper.sheet, originalPaper.sheet, 'copy has an independent sheet object');
assert.equal(copiedPaper.designFileOwners, undefined, 'separate Design Files stay with the original paper');
const copiedArchive = parsePaperArchive(JSON.stringify({ version: 1, documents: copiedWorkspace.documents, activeId: copiedId }));
assert.equal(copiedArchive.documents.find(document => document.id === copiedId).copyMarker, true, 'copy marker survives reload');
const changedCopy = structuredClone(copiedWorkspace.sheet);
changedCopy.weftRows[0].card = '620';
const afterEditingCopy = updatePaperDesign(copiedWorkspace, changedCopy);
assert.equal(afterEditingCopy.documents.find(document => document.id === copiedId).sheet.weftRows[0].card, '620');
assert.equal(afterEditingCopy.documents.find(document => document.id === copiedId).sheet.details.onLoomPick, '31', 'editing a copied Weft Card recalculates its Average Pick');
assert.equal(afterEditingCopy.documents.find(document => document.id === copiedId).copyMarker, true, 'ordinary paper edits keep the copy marker');
assert.equal(afterEditingCopy.documents.find(document => document.id === olderId).sheet.weftRows[0].card, '600', 'editing the copy cannot change the original');
assert.equal(afterEditingCopy.documents.find(document => document.id === olderId).sheet.details.onLoomPick, '30', 'the original Average Pick remains unchanged');
const renamedCopySheet = structuredClone(afterEditingCopy.sheet);
renamedCopySheet.details.designNo = 'RENAMED COPY';
const renamedCopy = updatePaperDesign(afterEditingCopy, renamedCopySheet);
assert.equal(renamedCopy.documents.find(document => document.id === copiedId).copyMarker, false, 'changing Design No removes the copy marker');
assert.equal(renamedCopy.documents.find(document => document.id === olderId).copyMarker, undefined, 'renaming a copy does not mark the original');
assert.equal(copyPaperDesign(copySource, 'missing-id'), copySource, 'unknown paper IDs do not create copies');
for (const count of [1, 8, 12]) {
  workspace = startPaperDesign(workspace, blank(count));
  assert.equal(workspace.sheet.weftRows.length, count);
}
assert.throws(() => parsePaperArchive('{bad json'), 'malformed archive is rejected rather than silently cleared');
assert.throws(() => parsePaperArchive(JSON.stringify({ version: 1, documents: archive.documents, activeId: 'missing' })));
assert.throws(() => parsePaperArchive(JSON.stringify({ version: 1, documents: [archive.documents[0], archive.documents[0]], activeId: newerId })));
const broken = structuredClone(archive);
broken.documents[0].sheet.weftRows = [];
assert.throws(() => parsePaperArchive(JSON.stringify(broken)));
const deletionSource = { documents: archive.documents, activeId: olderId, sheet: archive.documents.find(item => item.id === olderId).sheet, editing: true };
const sourceSnapshot = JSON.stringify(deletionSource);
const deleteInactive = removePaperDesign(deletionSource, newerId, blank);
assert.equal(deleteInactive.activeId, olderId);
assert.equal(deleteInactive.sheet.details.width, '64', 'deleting another paper leaves open entries untouched');
assert.deepEqual(deleteInactive.documents.map(item => item.id), [olderId, legacyId]);
let deleteActive = removePaperDesign(deletionSource, olderId, blank);
assert.equal(deleteActive.activeId, newerId, 'deleting open paper selects newest remaining same-Weft paper');
assert.equal(deleteActive.editing, true);
assert.equal(deleteActive.sheet.details.designNo, 'NEWER FIVE');
deleteActive = removePaperDesign(deleteActive, newerId, blank);
assert.equal(deleteActive.activeId, null);
assert.equal(deleteActive.editing, false, 'deleting last same-Weft paper returns to the chooser');
assert.deepEqual(deleteActive.documents.map(item => item.id), [legacyId], 'other Weft categories are not deleted');
assert.equal(hasSheetEntries(deleteActive.sheet), false, 'deleted data is not kept in the legacy mirror');
const deleteLast = removePaperDesign(openPaperDesign(deleteActive, legacyId), legacyId, blank);
assert.equal(deleteLast.documents.length, 0, 'deleting last paper does not create a replacement draft');
assert.equal(deleteLast.activeId, null);
assert.equal(deleteLast.editing, false);
assert.deepEqual(parsePaperArchive(JSON.stringify({ version: 1, documents: deleteLast.documents, activeId: null })).documents, [], 'empty archive persists without resurrecting deleted reports');
assert.equal(removePaperDesign(deletionSource, 'missing-id', blank), deletionSource);
assert.equal(JSON.stringify(deletionSource), sourceSnapshot, 'deletion never mutates other saved reports');
console.log('PASS: legacy migration, independent drafts, newest-created order, persistence, invalid-archive protection and targeted active/inactive/last-paper deletion.');

let named = selectWeftPaper(workspaceFromLegacy(blank()), 4, blank, '  Silk Jacquard  ');
assert.equal(named.sheet.details.designNo, 'SILK JACQUARD', 'first paper inherits its category quality as the uppercase design title');
assert.equal(named.sheet.weftRows.length, 4);
assert.equal(needsDesignNumberEntry(named.sheet, named.documents[0]), true, 'auto-filled Quality name still needs a design number');
const pendingArchive = parsePaperArchive(JSON.stringify({ version: 1, documents: named.documents, activeId: named.activeId }));
assert.equal(needsDesignNumberEntry(pendingArchive.documents[0].sheet, pendingArchive.documents[0]), true, 'reminder survives reload');
const onlySpaces = { ...named.sheet, details: { ...named.sheet.details, designNo: ' SILK JACQUARD ' } };
assert.equal(needsDesignNumberEntry(onlySpaces, named.documents[0]), true, 'adding spaces does not complete a design number');
const firstNamedId = named.activeId;
const originalRowId = named.sheet.weftRows[0].id;
named = updatePaperDesign(named, { ...named.sheet, details: { ...named.sheet.details, designNo: 'MY EDITED TITLE' } });
assert.equal(needsDesignNumberEntry(named.sheet, named.documents[0]), false, 'designer customization removes the reminder');
named = openPaperDesign(named, firstNamedId, 'Changed Quality');
assert.equal(named.sheet.details.designNo, 'MY EDITED TITLE', 'later quality changes do not overwrite user-edited titles');
named = updatePaperDesign(named, { ...named.sheet, details: { ...named.sheet.details, designNo: '' } });
const storedNamed = parsePaperArchive(JSON.stringify({ version: 1, documents: named.documents, activeId: named.activeId }));
named = { ...named, documents: storedNamed.documents };
named = openPaperDesign(named, firstNamedId, 'Changed Quality');
assert.equal(named.sheet.details.designNo, '', 'an intentionally cleared title stays cleared after saving and reopening');
assert.equal(needsDesignNumberEntry(named.sheet, named.documents[0]), true, 'clearing a customized title restores reminder');
assert.equal(named.sheet.weftRows[0].id, originalRowId, 'default title never recreates rows');
named = startPaperDesign(named, blank(4), 'Changed Quality');
assert.equal(named.sheet.details.designNo, 'CHANGED QUALITY', 'New paper uses the current category quality name');
assert.equal(needsDesignNumberEntry(named.sheet, named.documents[0]), true, 'every new paper needs its own number despite auto-filled name');
assert.equal(named.documents[1].sheet.details.designNo, '', 'new default does not mutate previous papers');
let untitled = startPaperDesign(workspaceFromLegacy(blank()), blank(2));
const untitledId = untitled.activeId;
untitled = openPaperDesign(untitled, untitledId, 'Two Weft Quality');
assert.equal(untitled.sheet.details.designNo, 'TWO WEFT QUALITY', 'an older untitled paper gets its initial quality title when opened');
const customSheet = blank(3);
customSheet.details.designNo = 'EXISTING CUSTOM TITLE';
let custom = startPaperDesign(workspaceFromLegacy(blank()), customSheet);
custom = selectWeftPaper(custom, 3, blank, 'Do Not Replace');
assert.equal(custom.sheet.details.designNo, 'EXISTING CUSTOM TITLE', 'existing nonempty titles are preserved');
assert.equal(needsDesignNumberEntry(custom.sheet, custom.documents[0]), false, 'existing custom titles do not get newly forced reminders');
const invalidReminder = structuredClone(pendingArchive);
invalidReminder.documents[0].designNoReviewBase = false;
assert.throws(() => parsePaperArchive(JSON.stringify(invalidReminder)), 'invalid reminder metadata is rejected safely');
assert.equal(startPaperDesign(named, blank(1)).sheet.details.designNo, '', 'unnamed categories retain blank title defaults');
console.log('PASS: category Quality name seeds editable titles for new/untitled papers; manual edits and clears persist; existing titles, row identity and other designs stay intact.');

// Start in any category, including one chosen before the common Warp was entered.
let common = selectWeftPaper(workspaceFromLegacy(blank()), 2, blank, 'TWO');
const preexistingBlankId = common.activeId;
common = selectWeftPaper(common, 7, blank, 'SEVEN');
const sourceId = common.activeId;
common = updatePaperDesign(common, { ...common.sheet, details: { ...common.sheet.details, warp: 'A' } });
assert.equal(common.sharedWarp, undefined, 'editing an empty row label does not establish a blank common base');
const entered = structuredClone(common.sheet);
entered.details.width = '62';
entered.warpRows[0] = { ...entered.warpRows[0], yarn: 'Chiko', denier: '300', rxp: '168', wpm: '0.382', card: '10416' };
entered.warpRows.push({ ...row(), marker: '2', yarn: 'Bright', denier: '85', rxp: '40', wpm: '0.026', card: '2480' });
entered.edgeRows.selvedge = { ...entered.edgeRows.selvedge, yarn: 'Roto Jari', denier: '310', card: '240', rxp: '240', wpm: '0.009' };
entered.edgeRows.lino = { ...entered.edgeRows.lino, yarn: 'Roto Jari', denier: '310', card: '24', rxp: '24', wpm: '0.001' };
common = updatePaperDesign(common, entered);
assert.equal(common.sharedWarp, undefined, 'typing Warp never publishes automatically');
assert.equal(common.documents.find(d => d.id === preexistingBlankId).sheet.details.width, '', 'other papers stay unchanged before Apply');
common = applyWarpDetails(common);
assert.equal(common.sharedWarp.sourceId, sourceId);
assert.equal(common.documents.find(d => d.id === preexistingBlankId).sheet.details.width, '62', 'previously opened blank Warp inherits too');
for (let count = 1; count <= 12; count++) {
  common = selectWeftPaper(common, count, blank, `QUALITY ${count}`);
  assert.equal(common.sheet.details.width, '62');
  assert.equal(common.sheet.warpRows.length, 2, 'all Warp rows are copied');
  assert.equal(common.sheet.warpRows[1].rxp, '40');
  assert.equal(common.sheet.edgeRows.selvedge.card, '240');
  assert.equal(common.sheet.edgeRows.lino.yarn, 'Roto Jari');
  assert.equal(common.sheet.weftRows.length, count, 'each paper retains its own Weft count');
  assert.equal(common.sheet.weftRows[0].card, '');
  assert.equal(common.sheet.details.designHeight, '', 'Weft inputs never copied');
}
assert.equal(new Set(common.documents.map(d => d.sheet.warpRows[0].id)).size, 12, 'inherited rows have per-paper IDs');
const customId = common.activeId;
common = updatePaperDesign(common, {
  ...common.sheet, details: { ...common.sheet.details, width: '70', designHeight: '8' },
  swatch: 'data:image/png;base64,local', cellFormats: { 'local-cell': { color: '#123456' } },
});
const customSnapshot = JSON.stringify(common.sheet);
assert.equal(common.documents.find(d => d.id === customId).warpMode, 'custom');
assert.equal(common.sharedWarp.width, '62', 'local edit cannot change the common base');
common = openPaperDesign(common, preexistingBlankId);
const inheritedWarpId = common.sheet.warpRows[0].id;
const inheritedWeftId = common.sheet.weftRows[0].id;
common = updatePaperDesign(common, {
  ...common.sheet, details: { ...common.sheet.details, designHeight: '10', designNo: 'MY DESIGN' },
  weftRows: common.sheet.weftRows.map((r, i) => i ? r : { ...r, card: '900', yarn: 'My Weft' }),
});
assert.equal(common.documents.find(d => d.id === preexistingBlankId).warpMode, 'shared', 'Weft and title edits do not detach Warp');
common = openPaperDesign(common, sourceId);
common = updatePaperDesign(common, { ...common.sheet, details: { ...common.sheet.details, width: '64' } });
assert.equal(common.sharedWarp.width, '62', 'even source corrections wait for explicit Apply');
assert.equal(common.documents.find(d => d.id === preexistingBlankId).sheet.details.width, '62');
common = applyWarpDetails(common);
const inherited = common.documents.find(d => d.id === preexistingBlankId).sheet;
assert.equal(inherited.details.width, '64');
assert.equal(inherited.details.designNo, 'MY DESIGN');
assert.equal(inherited.details.designHeight, '10');
assert.equal(inherited.weftRows[0].yarn, 'My Weft');
assert.equal(inherited.weftRows[0].id, inheritedWeftId);
assert.equal(inherited.warpRows[0].id, inheritedWarpId);
const overwrittenCustom = common.documents.find(d => d.id === customId).sheet;
assert.equal(overwrittenCustom.details.width, '64', 'confirmed Apply explicitly replaces separately edited Warp');
const customBefore = JSON.parse(customSnapshot);
assert.deepEqual(overwrittenCustom.weftRows, customBefore.weftRows);
assert.equal(overwrittenCustom.details.designHeight, customBefore.details.designHeight);
assert.equal(overwrittenCustom.swatch, customBefore.swatch);
assert.deepEqual(overwrittenCustom.cellFormats, customBefore.cellFormats);
const storedCommon = parsePaperArchive(JSON.stringify({
  version: 1, documents: common.documents, activeId: common.activeId, sharedWarp: common.sharedWarp,
}));
common = { ...common, ...storedCommon };
common = startPaperDesign(common, blank(4), 'NEW FOUR');
assert.equal(common.sheet.details.width, '64', 'common information survives archive reload and seeds future papers');
assert.equal(common.sheet.details.designNo, 'NEW FOUR');
assert.equal(common.sheet.swatch, null);
const beforeResetShared = JSON.stringify(common.sharedWarp);
common = updatePaperDesign(common, blank(4), false);
assert.equal(common.sheet.details.width, '', 'Reset can blank just the current paper');
assert.equal(JSON.stringify(common.sharedWarp), beforeResetShared);
common = removePaperDesign(common, sourceId, blank);
common = startPaperDesign(common, blank(1));
assert.equal(common.sheet.details.width, '64', 'deleting the source report does not lose common defaults');
const preserved = blank(3);
preserved.details.width = '99';
preserved.warpRows[0].yarn = 'Existing yarn';
common = startPaperDesign(common, preserved);
const preservedId = common.activeId;
assert.equal(common.sheet.details.width, '99', 'existing filled Warp is not overwritten when opening a report');
common = updatePaperDesign(common, { ...common.sheet, details: { ...common.sheet.details, width: '98' } });
assert.equal(common.sharedWarp.width, '64');
assert.equal(common.documents.find(d => d.id === preservedId).sheet.warpRows[0].yarn, 'Existing yarn');
const malformedShared = { ...storedCommon, sharedWarp: { ...storedCommon.sharedWarp, warpRows: [] } };
assert.throws(() => parsePaperArchive(JSON.stringify(malformedShared)), 'corrupt shared defaults block writes rather than being silently replaced');
console.log('PASS: common Width/all Warp/Selvedge/Lino across 12 categories, independent overrides, saved defaults, source deletion, Reset safety, preserved Weft/title/image/formatting/row IDs, invalid shared archive protection.');

// Reset scopes must preserve every non-Warp input and prevent cleared defaults reappearing.
let resetCase = openPaperDesign(common, preservedId);
const beforeLocalReset = structuredClone(resetCase);
resetCase = resetWarpDetails(resetCase, 'current', blank);
assert.equal(resetCase.sheet.details.width, '');
assert.equal(resetCase.sheet.warpRows.length, 1);
assert.equal(resetCase.sheet.warpRows[0].yarn, '');
assert.equal(resetCase.sheet.edgeRows.selvedge.card, '');
assert.equal(resetCase.sheet.edgeRows.lino.yarn, '');
assert.deepEqual(resetCase.sharedWarp, beforeLocalReset.sharedWarp, 'local Reset keeps the approved default');
assert.deepEqual(resetCase.documents.filter(d => d.id !== preservedId), beforeLocalReset.documents.filter(d => d.id !== preservedId));
resetCase = openPaperDesign(resetCase, preservedId);
assert.equal(resetCase.sheet.details.width, '', 'reopening a locally reset paper must not refill it');
const beforeAllReset = structuredClone(resetCase);
resetCase = resetWarpDetails(resetCase, 'all', blank);
assert.equal(resetCase.sharedWarp, undefined, 'global Reset also clears future template defaults');
for (const document of resetCase.documents) {
  const original = beforeAllReset.documents.find(d => d.id === document.id);
  assert.equal(document.sheet.details.width, '');
  assert.equal(document.sheet.warpRows.length, 1);
  assert.equal(document.sheet.warpRows[0].yarn, '');
  assert.equal(document.sheet.edgeRows.selvedge.card, '');
  assert.equal(document.sheet.edgeRows.lino.card, '');
  assert.deepEqual(document.sheet.weftRows, original.sheet.weftRows);
  assert.equal(document.sheet.details.designHeight, original.sheet.details.designHeight);
  assert.equal(document.sheet.details.designNo, original.sheet.details.designNo);
  assert.equal(document.sheet.details.brand, original.sheet.details.brand);
  assert.equal(document.sheet.swatch, original.sheet.swatch);
  assert.deepEqual(document.sheet.cellFormats, original.sheet.cellFormats);
}
const resetArchive = parsePaperArchive(JSON.stringify({ version: 1, documents: resetCase.documents, activeId: resetCase.activeId }));
resetCase = { ...resetCase, ...resetArchive };
resetCase = startPaperDesign(resetCase, blank(8));
assert.equal(resetCase.sheet.details.width, '', 'new papers stay Warp-blank after global Reset and reload');
assert.equal(applyWarpDetails(resetCase), resetCase, 'empty Warp cannot replace the approved defaults');
console.log('PASS: explicit Apply, corrections and overwrite; current/all Reset isolation, reload and future defaults.');

let one = selectWeftPaper(workspaceFromLegacy(blank()), 1, blank, 'QUALITY ONE');
const oneSourceId = one.activeId;
one = updatePaperDesign(one, {
  ...one.sheet,
  details: { ...one.sheet.details, width: '62', designHeight: '8', onLoomPick: '30', weftWastage: '5', weftTotalCard: '900', referenceWpm: '2', referenceWeight: '188' },
  weftRows: [{ ...one.sheet.weftRows[0], yarn: 'Silk', denier: '150', rowLabel: 'A', card: '900', rxp: '112.5', wpm: '0.122' }],
  swatch: 'data:image/png;base64,source', cellFormats: { local: { color: 'red' } },
});
one = applyWarpDetails(one);
const sourceOneSheet = JSON.stringify(one.sheet);
const oneSourceRowId = one.sheet.weftRows[0].id;
one = startPaperDesign(one, blank(1), 'QUALITY ONE');
const localOneId = one.activeId;
assert.equal(one.sheet.weftRows[0].yarn, 'Silk');
assert.equal(one.sheet.weftRows[0].denier, '150');
assert.equal(one.sheet.weftRows[0].rowLabel, 'A');
assert.notEqual(one.sheet.weftRows[0].id, oneSourceRowId, 'new Weft row has its own identity');
assert.equal(one.sheet.details.width, '62', 'Warp defaults still apply together with Weft yarn defaults');
assert.equal(one.sheet.details.onLoomPick, '', 'new paper has no On Loom Pick until new Card and Height are entered');
assert.equal(one.sheet.details.weftWastage, '5');
assert.equal(one.sheet.details.designNo, 'QUALITY ONE');
assert.equal(one.sheet.details.designHeight, '');
assert.equal(one.sheet.details.weftTotalCard, null);
assert.equal(one.sheet.details.referenceWpm, '');
assert.equal(one.sheet.details.referenceWeight, '');
assert.deepEqual(['card', 'rxp', 'wpm'].map(key => one.sheet.weftRows[0][key]), ['', '', ''], 'Card, Pick and weight are design-specific, not yarn defaults');
assert.equal(one.sheet.swatch, null);
assert.deepEqual(one.sheet.cellFormats, {});
assert.equal(JSON.stringify(one.documents.find(d => d.id === oneSourceId).sheet), sourceOneSheet);
one = updatePaperDesign(one, {
  ...one.sheet, details: { ...one.sheet.details, designHeight: '12' },
  weftRows: [{ ...one.sheet.weftRows[0], yarn: 'My Local Yarn', denier: '200', card: '1200' }],
});
one = startPaperDesign(one, blank(1));
assert.equal(one.sheet.weftRows[0].yarn, 'Silk', 'editing an inherited paper cannot replace the first paper defaults');
assert.equal(one.documents.find(d => d.id === localOneId).sheet.weftRows[0].card, '1200', 'new papers never clear existing design Cards');
one = startPaperDesign(one, blank(2));
assert.equal(one.sheet.weftRows[0].yarn, '', '1-Weft defaults do not leak into other categories');
one = openPaperDesign(one, oneSourceId);
one = updatePaperDesign(one, {
  ...one.sheet, weftRows: [{ ...one.sheet.weftRows[0], yarn: 'Updated Silk', denier: '180' }],
});
const oneArchive = parsePaperArchive(JSON.stringify({ version: 1, documents: one.documents, activeId: one.activeId, sharedWarp: one.sharedWarp, weftOneDefaults: one.weftOneDefaults }));
one = { ...one, ...oneArchive };
one = startPaperDesign(one, blank(1));
assert.equal(one.sheet.weftRows[0].yarn, 'Updated Silk', 'source yarn changes and defaults persist through reload');
const beforeResetDefaults = JSON.stringify(one.weftOneDefaults);
one = openPaperDesign(one, oneSourceId);
one = updatePaperDesign(one, blank(1), false);
assert.equal(JSON.stringify(one.weftOneDefaults), beforeResetDefaults, 'Reset never clears reusable Weft defaults');
one = removePaperDesign(one, oneSourceId, blank);
one = startPaperDesign(one, blank(1));
assert.equal(one.sheet.weftRows[0].denier, '180', 'deleting the source does not lose default yarn details');
const oldOne = blank(1);
oldOne.weftRows[0].yarn = 'Existing First Yarn';
oldOne.weftRows[0].denier = '85';
oldOne.weftRows[0].card = '500';
oldOne.details.designHeight = '6';
const migratedOne = startPaperDesign(workspaceFromLegacy(oldOne), blank(1));
assert.equal(migratedOne.sheet.weftRows[0].yarn, 'Existing First Yarn', 'existing first 1-Weft entries seed new papers without needing re-entry');
assert.equal(migratedOne.sheet.weftRows[0].card, '');
assert.equal(migratedOne.sheet.details.designHeight, '');
assert.throws(() => parsePaperArchive(JSON.stringify({ ...oneArchive, weftOneDefaults: { yarn: 'incomplete' } })), 'invalid saved defaults block writes');
console.log('PASS: first 1-Weft yarn/Denier/label/loom/wastage reused on new editable papers; Card/height/Pick/weight blank; other categories and existing designs untouched; persistence, source edits, reset, deletion and old archive compatibility.');

let qualities = workspaceFromLegacy(blank());
for (let count = 2; count <= 12; count++) {
  qualities = selectWeftPaper(qualities, count, blank);
  assert.ok(qualities.sheet.weftRows.every(row => !row.yarn), 'another category cannot supply its yarn setup');
  const setupId = qualities.activeId;
  qualities = updatePaperDesign(qualities, {
    ...qualities.sheet,
    details: { ...qualities.sheet.details, designHeight: '20', weftWastage: String(count), onLoomPick: '90', onLoomPickManual: true },
    weftRows: qualities.sheet.weftRows.map((row, index) => ({
      ...row, yarn: `QUALITY ${count} YARN ${index}`, denier: String(100 + index),
      card: String(900 + index), rxp: '45', wpm: '0.1', rowLabel: `R${index + 1}`,
    })),
    swatch: 'data:image/png;base64,test', cellFormats: { yarn: { color: '#123456' } },
  });
  const original = structuredClone(qualities.sheet);
  qualities = startPaperDesign(qualities, blank(count));
  assert.equal(qualities.sheet.weftRows.length, count);
  assert.equal(qualities.sheet.details.designHeight, '');
  assert.equal(qualities.sheet.details.onLoomPick, '');
  assert.equal(qualities.sheet.details.onLoomPickManual, false);
  assert.equal(qualities.sheet.details.weftWastage, String(count));
  assert.equal(qualities.sheet.swatch, null);
  assert.deepEqual(qualities.sheet.cellFormats, {});
  for (let i = 0; i < count; i++) {
    const row = qualities.sheet.weftRows[i];
    assert.equal(row.yarn, original.weftRows[i].yarn);
    assert.equal(row.denier, original.weftRows[i].denier);
    assert.equal(row.rowLabel, original.weftRows[i].rowLabel);
    assert.notEqual(row.id, original.weftRows[i].id);
    assert.deepEqual([row.card, row.rxp, row.wpm], ['', '', '']);
  }
  assert.deepEqual(qualities.documents.find(d => d.id === setupId).sheet, original, 'new paper does not alter its source');
  qualities = updatePaperDesign(qualities, {
    ...qualities.sheet, weftRows: qualities.sheet.weftRows.map((row, i) => i ? row : { ...row, yarn: 'LOCAL EDIT' }),
  });
  qualities = startPaperDesign(qualities, blank(count));
  assert.equal(qualities.sheet.weftRows[0].yarn, original.weftRows[0].yarn, 'local override stays local');
  qualities = openPaperDesign(qualities, setupId);
  qualities = updatePaperDesign(qualities, {
    ...qualities.sheet, weftRows: qualities.sheet.weftRows.map((row, i) => i ? row : { ...row, yarn: 'UPDATED SOURCE' }),
  });
  const saved = parsePaperArchive(JSON.stringify({
    version: 1, documents: qualities.documents, activeId: qualities.activeId, weftDefaults: qualities.weftDefaults,
  }));
  qualities = { ...qualities, ...saved };
  const beforeReset = structuredClone(qualities.weftDefaults);
  qualities = updatePaperDesign(qualities, blank(count), false);
  assert.deepEqual(qualities.weftDefaults, beforeReset, 'Reset keeps reusable category setup');
  qualities = removePaperDesign(qualities, setupId, blank);
  qualities = startPaperDesign(qualities, blank(count));
  assert.equal(qualities.sheet.weftRows[0].yarn, 'UPDATED SOURCE', 'setup survives reload, reset and source deletion');
}
const priorMulti = blank(6);
priorMulti.weftRows[5].yarn = 'EXISTING SIXTH YARN';
const migratedMulti = startPaperDesign(workspaceFromLegacy(priorMulti), blank(6));
assert.equal(migratedMulti.sheet.weftRows[5].yarn, 'EXISTING SIXTH YARN', 'existing multi-Weft reports seed setup without re-entry');
for (const badDefaults of [
  { 13: { sourceId: 'x', weftWastage: '10', rows: [] } },
  { 2: { sourceId: 'x', weftWastage: '10', rows: [{ yarn: '', denier: '', marker: '1', rowLabel: '1' }] } },
  { 2: { sourceId: 'x', weftWastage: '10', rows: [null, null] } },
]) {
  assert.throws(() => parsePaperArchive(JSON.stringify({
    version: 1, documents: qualities.documents, activeId: qualities.activeId, weftDefaults: badDefaults,
  })), 'invalid category defaults must not overwrite the archive');
}
console.log('PASS: isolated defaults for all 2–12 qualities, every row inherited, blank Card/Height/derived values, unique row IDs, local overrides, source corrections, archive reload, reset and source deletion.');

for (let count = 1; count <= 12; count++) {
  let colors = startPaperDesign(workspaceFromLegacy(blank()), blank(count));
  const sourceId = colors.activeId;
  const sourceRow = colors.sheet.weftRows[0].id;
  const sourceFormats = { [`warp:${colors.sheet.warpRows[0].id}:4`]: { backgroundColor: '#ff0000' } };
  colors.sheet.weftRows.forEach((row, index) => {
    sourceFormats[`weft:${row.id}:4`] = { backgroundColor: index % 2 ? '#d9ead3' : '#f4cccc', color: '#7030a0' };
    sourceFormats[`weft:${row.id}:7`] = { backgroundColor: '#ffe39b' };
  });
  colors = updatePaperDesign(colors, {
    ...colors.sheet, details: { ...colors.sheet.details, designHeight: '20' },
    weftRows: colors.sheet.weftRows.map(row => ({ ...row, yarn: 'QUALITY YARN', denier: '150', card: '900' })),
    cellFormats: sourceFormats,
  });
  const originalColors = structuredClone(colors.sheet);
  // Simulate archives created before color inheritance was supported.
  if (count === 1) delete colors.weftOneDefaults.rowFormats;
  else delete colors.weftDefaults[count].rowFormats;
  colors = startPaperDesign(colors, blank(count));
  assert.equal(colors.sheet.details.designHeight, '');
  assert.equal(Object.keys(colors.sheet.cellFormats).length, count * 2, 'only Weft formatting is inherited');
  colors.sheet.weftRows.forEach((row, index) => {
    assert.notEqual(row.id, originalColors.weftRows[index].id);
    assert.deepEqual(colors.sheet.cellFormats[`weft:${row.id}:4`], originalColors.cellFormats[`weft:${originalColors.weftRows[index].id}:4`]);
    assert.deepEqual(colors.sheet.cellFormats[`weft:${row.id}:7`], { backgroundColor: '#ffe39b' });
    assert.equal(row.card, '', 'color transfer must not copy Card values');
  });
  const localRow = colors.sheet.weftRows[0].id;
  colors = updatePaperDesign(colors, {
    ...colors.sheet, cellFormats: { ...colors.sheet.cellFormats, [`weft:${localRow}:4`]: { backgroundColor: '#92d050' } },
  });
  assert.deepEqual(colors.documents.find(d => d.id === sourceId).sheet, originalColors, 'changing an inherited fill never changes its source');
  colors = openPaperDesign(colors, sourceId);
  colors = updatePaperDesign(colors, {
    ...colors.sheet, cellFormats: { ...colors.sheet.cellFormats, [`weft:${sourceRow}:4`]: { backgroundColor: '#00b0f0', color: '#000000' } },
  });
  const archive = parsePaperArchive(JSON.stringify({
    version: 1, documents: colors.documents, activeId: colors.activeId,
    weftOneDefaults: colors.weftOneDefaults, weftDefaults: colors.weftDefaults,
  }));
  colors = { ...colors, ...archive };
  colors = removePaperDesign(colors, sourceId, blank);
  colors = startPaperDesign(colors, blank(count));
  assert.deepEqual(colors.sheet.cellFormats[`weft:${colors.sheet.weftRows[0].id}:4`], { backgroundColor: '#00b0f0', color: '#000000' }, 'color-only source edits survive reload and deletion for future papers');
}
assert.throws(() => parsePaperArchive(JSON.stringify({
  ...oneArchive, weftOneDefaults: { ...oneArchive.weftOneDefaults, rowFormats: [{ 4: { position: 'fixed' } }] },
})), 'invalid color metadata must block unsafe archive writes');
console.log('PASS: Weft fill/text colors for all 1–12 categories, target-row remapping, legacy cached defaults, independent edits, color-only source edits, persistence and deleted-source defaults.');
const filesArchive = { version: 1, activeId: one.activeId, documents: one.documents.map(document => ({ ...document, designFileOwners: ['sample-owner'] })) };
assert.ok(parsePaperArchive(JSON.stringify(filesArchive)).documents.every(document => document.designFileOwners.includes('sample-owner')));
assert.throws(() => parsePaperArchive(JSON.stringify({
  ...filesArchive, documents: filesArchive.documents.map(document => ({ ...document, designFileOwners: [123] })),
})), 'malformed file ownership must not overwrite the saved papers');

for (const count of [1, 4, 12]) {
  let actions = startPaperDesign(workspaceFromLegacy(blank()), blank(count));
  const originalId = actions.activeId;
  actions = updatePaperDesign(actions, {
    ...actions.sheet, details: { ...actions.sheet.details, designHeight: '20', weftWastage: '7', designNo: 'KEEP TITLE' },
    weftRows: actions.sheet.weftRows.map(row => ({ ...row, yarn: 'SHARED YARN', denier: '300', card: '900' })),
    cellFormats: { [`weft:${actions.sheet.weftRows[0].id}:4`]: { backgroundColor: '#ff0000' } },
    swatch: 'data:image/png;base64,keep-image',
  });
  actions = startPaperDesign(actions, blank(count));
  const siblingId = actions.activeId;
  actions = updatePaperDesign(actions, {
    ...actions.sheet, details: { ...actions.sheet.details, designHeight: '15', designNo: 'SIBLING' },
    weftRows: actions.sheet.weftRows.map(row => ({ ...row, card: '450', yarn: 'LOCAL YARN' })),
  });
  actions = startPaperDesign(actions, blank(2));
  const otherId = actions.activeId;
  const otherSnapshot = JSON.stringify(actions.sheet);
  actions = openPaperDesign(actions, originalId);
  const siblingBefore = structuredClone(actions.documents.find(d => d.id === siblingId).sheet);
  actions = applyWeftDetails(actions);
  const siblingAfter = actions.documents.find(d => d.id === siblingId).sheet;
  assert.equal(siblingAfter.details.designHeight, '15');
  assert.equal(siblingAfter.details.designNo, 'SIBLING');
  assert.deepEqual(siblingAfter.warpRows, siblingBefore.warpRows);
  assert.deepEqual(siblingAfter.edgeRows, siblingBefore.edgeRows);
  siblingAfter.weftRows.forEach((row, index) => {
    assert.equal(row.yarn, 'SHARED YARN');
    assert.equal(row.denier, '300');
    assert.equal(row.card, '450', 'Apply never replaces another design Card');
    assert.equal(row.id, siblingBefore.weftRows[index].id);
  });
  assert.deepEqual(siblingAfter.cellFormats[`weft:${siblingAfter.weftRows[0].id}:4`], { backgroundColor: '#ff0000' });
  assert.equal(JSON.stringify(actions.documents.find(d => d.id === otherId).sheet), otherSnapshot);
  const defaultsBefore = JSON.stringify([actions.weftOneDefaults, actions.weftDefaults]);
  actions = resetWeftDetails(actions, 'current', blank);
  assert.equal(actions.sheet.weftRows[0].yarn, '');
  assert.equal(actions.sheet.weftRows[0].card, '900');
  assert.equal(actions.sheet.details.designHeight, '20');
  assert.equal(actions.sheet.details.designNo, 'KEEP TITLE');
  assert.equal(actions.sheet.swatch, 'data:image/png;base64,keep-image');
  assert.equal(actions.sheet.cellFormats[`weft:${actions.sheet.weftRows[0].id}:4`], undefined);
  assert.equal(actions.documents.find(d => d.id === siblingId).sheet.weftRows[0].yarn, 'SHARED YARN');
  assert.equal(JSON.stringify([actions.weftOneDefaults, actions.weftDefaults]), defaultsBefore);
  actions = updatePaperDesign(actions, {
    ...actions.sheet, weftRows: actions.sheet.weftRows.map(row => ({ ...row, card: '800' })),
  });
  assert.equal(JSON.stringify([actions.weftOneDefaults, actions.weftDefaults]), defaultsBefore, 'Card-only editing after Reset cannot publish an empty setup');
  actions = startPaperDesign(actions, blank(count));
  assert.equal(actions.sheet.weftRows[0].yarn, 'SHARED YARN', 'local Reset retains the future default');
  actions = resetWeftDetails(actions, 'all', blank);
  actions.documents.filter(d => d.sheet.weftRows.length === count).forEach(document => {
    assert.ok(document.sheet.weftRows.every(row => row.yarn === '' && row.denier === ''));
    assert.equal(document.sheet.details.weftWastage, '10');
  });
  assert.equal(actions.documents.find(d => d.id === siblingId).sheet.weftRows[0].card, '450');
  assert.equal(actions.documents.find(d => d.id === originalId).sheet.details.designHeight, '20');
  assert.equal(JSON.stringify(actions.documents.find(d => d.id === otherId).sheet), otherSnapshot);
  const archive = parsePaperArchive(JSON.stringify({
    version: 1, documents: actions.documents, activeId: actions.activeId,
    weftOneDefaults: actions.weftOneDefaults, weftDefaults: actions.weftDefaults,
  }));
  actions = startPaperDesign({ ...actions, ...archive }, blank(count));
  assert.ok(actions.sheet.weftRows.every(row => !row.yarn && !row.card));
  assert.deepEqual(actions.sheet.cellFormats, {});
}
console.log('PASS: Apply/Reset Weft in 1/4/12 qualities, current/all scope, Card/Height/title/image/row identity safety, colors, isolated other qualities and future defaults after reload.');

let loom = startPaperDesign(workspaceFromLegacy(blank()), blank(2));
loom = updatePaperDesign(loom, {
  ...loom.sheet, details: { ...loom.sheet.details, designHeight: '30', onLoomPick: '999', weftTotalCard: '9000' },
  weftRows: loom.sheet.weftRows.map((r, index) => ({ ...r, card: index ? '1800' : '900' })),
});
assert.equal(loom.sheet.details.onLoomPick, '30', 'On Loom Pick is first Weft Card / Height, not manual input, another row or total Card');
loom = updatePaperDesign(loom, { ...loom.sheet, details: { ...loom.sheet.details, designHeight: '20' } });
assert.equal(loom.sheet.details.onLoomPick, '45', 'changing Height updates On Loom Pick');
loom = updatePaperDesign(loom, { ...loom.sheet, weftRows: loom.sheet.weftRows.map((r, i) => i ? r : { ...r, card: '1200' }) });
assert.equal(loom.sheet.details.onLoomPick, '60', 'changing first Card updates On Loom Pick');
loom = updatePaperDesign(loom, { ...loom.sheet, weftRows: loom.sheet.weftRows.slice(1) });
assert.equal(loom.sheet.details.onLoomPick, '90', 'removing first Weft follows the new first row');
const loomStored = parsePaperArchive(JSON.stringify({ version: 1, documents: loom.documents, activeId: loom.activeId }));
assert.equal(loomStored.documents[0].sheet.details.onLoomPick, '90', 'calculated On Loom Pick is persisted');
for (const [card, height, expected] of [['0', '30', '0'], ['', '30', ''], ['900', '', ''], ['900', '0', ''], ['-1', '30', ''], ['1', '3', '0.333']]) {
  loom = updatePaperDesign(loom, { ...loom.sheet, details: { ...loom.sheet.details, designHeight: height }, weftRows: [{ ...loom.sheet.weftRows[0], card }] });
  assert.equal(loom.sheet.details.onLoomPick, expected);
}
console.log('PASS: On Loom Pick tracks first Weft R x P, including Card/Height edits, first-row removal, zero/invalid/blank inputs, rounding and persistence.');

loom = updatePaperDesign(loom, {
  ...loom.sheet, details: { ...loom.sheet.details, onLoomPick: '42', onLoomPickManual: true },
});
assert.equal(loom.sheet.details.onLoomPick, '42', 'manual entry overrides the automatic result');
const manualRowSnapshot = JSON.stringify(loom.sheet.weftRows);
loom = updatePaperDesign(loom, { ...loom.sheet, details: { ...loom.sheet.details, designHeight: '10' } });
assert.equal(loom.sheet.details.onLoomPick, '42', 'changing Height does not erase manual On Loom Pick');
assert.equal(JSON.stringify(loom.sheet.weftRows), manualRowSnapshot, 'manual On Loom Pick never changes row Card or formula inputs');
let manualArchive = parsePaperArchive(JSON.stringify({
  version: 1, documents: loom.documents, activeId: loom.activeId,
}));
loom = openPaperDesign({ ...loom, documents: manualArchive.documents }, loom.activeId);
assert.equal(loom.sheet.details.onLoomPick, '42', 'manual entry survives archive reload and opening');
assert.equal(loom.sheet.details.onLoomPickManual, true);
loom = updatePaperDesign(loom, { ...loom.sheet, details: { ...loom.sheet.details, onLoomPick: '0', onLoomPickManual: true } });
assert.equal(loom.sheet.details.onLoomPick, '0', 'zero is a valid manual override');
const oldManualId = loom.activeId;
loom = updatePaperDesign(loom, {
  ...loom.sheet, details: { ...loom.sheet.details, onLoomPick: '', onLoomPickManual: false },
});
assert.equal(loom.sheet.details.onLoomPick, '0.1', 'clearing the manual entry restores first Card / Height');
assert.equal(loom.sheet.details.onLoomPickManual, false);
loom = updatePaperDesign(loom, { ...loom.sheet, details: { ...loom.sheet.details, onLoomPick: '75', onLoomPickManual: true } });
loom = startPaperDesign(loom, blank(1));
assert.equal(loom.sheet.details.onLoomPick, '', 'new designs do not inherit manual On Loom Pick');
assert.notEqual(loom.sheet.details.onLoomPickManual, true);
assert.equal(loom.documents.find(d => d.id === oldManualId).sheet.details.onLoomPick, '75', 'new paper leaves the old override untouched');
manualArchive = parsePaperArchive(JSON.stringify({ version: 1, documents: loom.documents, activeId: loom.activeId }));
manualArchive.documents[0].sheet.details.onLoomPickManual = 'invalid';
assert.throws(() => parsePaperArchive(JSON.stringify(manualArchive)), 'invalid override flags are rejected safely');
console.log('PASS: editable manual On Loom Pick, zero entry, input-change/reload persistence, clear-to-auto, independent new designs and unchanged Weft inputs.');

let heading = selectWeftPaper(workspaceFromLegacy(blank()), 2, blank, 'QUALITY TWO');
const headingBlankId = heading.activeId;
heading = selectWeftPaper(heading, 8, blank, 'QUALITY EIGHT');
const headingSourceId = heading.activeId;
heading = updatePaperDesign(heading, {
  ...heading.sheet, details: { ...heading.sheet.details, brand: 'LITTLE KRISHNA' },
});
assert.equal(heading.sharedHeading, undefined, 'typing a main title does not silently publish it');
assert.equal(heading.documents.find(d => d.id === headingBlankId).sheet.details.brand, '');
let unapprovedTitle = startPaperDesign(heading, blank(3));
assert.equal(unapprovedTitle.sheet.details.brand, '', 'a local title must not seed future papers without Apply');
heading = applyTitleDetails(heading);
assert.equal(heading.sharedHeading.text, 'LITTLE KRISHNA');
assert.equal(heading.sharedHeading.sourceId, headingSourceId);
assert.equal(heading.documents.find(d => d.id === headingBlankId).sheet.details.brand, 'LITTLE KRISHNA', 'already opened blank headings inherit the first entry');
assert.equal(heading.documents.find(d => d.id === headingBlankId).sheet.details.designNo, 'QUALITY TWO', 'sharing main heading never replaces Design No');
for (let count = 1; count <= 12; count++) {
  heading = selectWeftPaper(heading, count, blank, `QUALITY ${count}`);
  assert.equal(heading.sheet.details.brand, 'LITTLE KRISHNA', `main heading is present on ${count}-Weft paper`);
  assert.equal(heading.sheet.weftRows.length, count);
}
const localHeadingId = heading.activeId;
heading = updatePaperDesign(heading, { ...heading.sheet, details: { ...heading.sheet.details, brand: 'MY LOCAL HEADING' } });
const localHeadingSnapshot = JSON.stringify(heading.sheet);
assert.equal(heading.sharedHeading.text, 'LITTLE KRISHNA', 'local edit cannot replace the common heading');
heading = openPaperDesign(heading, headingBlankId);
heading = updatePaperDesign(heading, { ...heading.sheet, details: { ...heading.sheet.details, brand: '' } });
heading = openPaperDesign(heading, headingSourceId);
const headingRowId = heading.sheet.warpRows[0].id;
heading = updatePaperDesign(heading, { ...heading.sheet, details: { ...heading.sheet.details, brand: 'UPDATED MAIN HEADING' } });
assert.equal(heading.sharedHeading.text, 'LITTLE KRISHNA', 'source corrections stay local until Apply');
assert.equal(heading.sheet.warpRows[0].id, headingRowId, 'heading changes do not recreate rows');
assert.equal(JSON.stringify(heading.documents.find(d => d.id === localHeadingId).sheet), localHeadingSnapshot, 'local heading and every other field stay untouched');
assert.equal(heading.documents.find(d => d.id === headingBlankId).sheet.details.brand, '', 'deliberately cleared local headings stay blank');
assert.equal(heading.documents.find(d => d.sheet.weftRows.length === 4).sheet.details.brand, 'LITTLE KRISHNA', 'typing does not change other reports');
heading = applyTitleDetails(heading);
assert.equal(heading.documents.find(d => d.sheet.weftRows.length === 4).sheet.details.brand, 'UPDATED MAIN HEADING', 'confirmed Apply updates every category');
assert.equal(heading.documents.find(d => d.id === localHeadingId).sheet.details.brand, 'UPDATED MAIN HEADING', 'confirmed Apply replaces local titles too');
const localAfterApply = structuredClone(heading.documents.find(d => d.id === localHeadingId).sheet);
localAfterApply.details.brand = JSON.parse(localHeadingSnapshot).details.brand;
assert.deepEqual(localAfterApply, JSON.parse(localHeadingSnapshot), 'bulk title changes touch no other sheet data');
const headingArchive = parsePaperArchive(JSON.stringify({
  version: 1, documents: heading.documents, activeId: heading.activeId, sharedHeading: heading.sharedHeading,
}));
heading = { ...heading, ...headingArchive };
heading = startPaperDesign(heading, blank(5), 'NEW DESIGN FIVE');
assert.equal(heading.sheet.details.brand, 'UPDATED MAIN HEADING', 'common heading persists for new papers after reload');
assert.equal(heading.sheet.details.designNo, 'NEW DESIGN FIVE');
const headingDefaultBeforeReset = JSON.stringify(heading.sharedHeading);
heading = updatePaperDesign(heading, blank(5), false);
assert.equal(heading.sheet.details.brand, '', 'Reset blanks only this main heading');
assert.equal(JSON.stringify(heading.sharedHeading), headingDefaultBeforeReset);
heading = openPaperDesign(heading, localHeadingId);
assert.equal(heading.sheet.details.brand, 'UPDATED MAIN HEADING', 'reopening retains explicitly applied heading');
heading = removePaperDesign(heading, headingSourceId, blank);
heading = startPaperDesign(heading, blank(6));
assert.equal(heading.sheet.details.brand, 'UPDATED MAIN HEADING', 'deleting source does not lose the default heading');
const oldHeadingSheet = blank(3);
oldHeadingSheet.details.brand = 'EXISTING COMPANY';
oldHeadingSheet.details.designNo = 'EXISTING DESIGN';
let oldHeading = startPaperDesign(workspaceFromLegacy(oldHeadingSheet), blank(4), 'FOUR');
assert.equal(oldHeading.sheet.details.brand, 'EXISTING COMPANY', 'old saved heading seeds new papers without re-entry');
const historical = blank(9);
historical.details.brand = 'OTHER COMPANY';
oldHeading = startPaperDesign(oldHeading, historical);
assert.equal(oldHeading.sheet.details.brand, 'OTHER COMPANY', 'an existing different heading is preserved');
assert.throws(() => parsePaperArchive(JSON.stringify({ ...headingArchive, sharedHeading: { text: 5 } })), 'invalid shared heading is rejected');
const badHeadingMode = structuredClone(headingArchive);
badHeadingMode.documents[0].headingMode = 'invalid';
assert.throws(() => parsePaperArchive(JSON.stringify(badHeadingMode)), 'invalid per-paper heading metadata is rejected');
const beforeTitleReset = structuredClone(heading);
heading = resetTitleDetails(heading, 'current');
assert.equal(heading.sheet.details.brand, '');
assert.deepEqual(heading.sharedHeading, beforeTitleReset.sharedHeading);
assert.deepEqual(heading.documents.filter(d => d.id !== heading.activeId), beforeTitleReset.documents.filter(d => d.id !== heading.activeId));
heading = openPaperDesign(heading, heading.activeId);
assert.equal(heading.sheet.details.brand, '', 'local Reset stays blank when reopened');
const beforeAllTitleReset = structuredClone(heading);
heading = resetTitleDetails(heading, 'all');
assert.equal(heading.sharedHeading.text, '', 'global Reset clears the shared default');
for (const document of heading.documents) {
  const original = beforeAllTitleReset.documents.find(d => d.id === document.id);
  assert.equal(document.sheet.details.brand, '');
  const restored = structuredClone(document.sheet);
  restored.details.brand = original.sheet.details.brand;
  assert.deepEqual(restored, original.sheet, 'Reset Title preserves Warp, Weft, Design No, image, styles and row identity');
}
const clearedTitleArchive = parsePaperArchive(JSON.stringify({
  version: 1, documents: heading.documents, activeId: heading.activeId, sharedHeading: heading.sharedHeading,
}));
heading = { ...heading, ...clearedTitleArchive };
heading = startPaperDesign(heading, blank(12), 'QUALITY TWELVE');
assert.equal(heading.sheet.details.brand, '', 'new title remains blank after global Reset and archive reload');
assert.equal(heading.sheet.details.designNo, 'QUALITY TWELVE', 'Quality-name Design No defaults remain independent');
assert.equal(applyTitleDetails(heading), heading, 'blank title Apply is a no-op');
heading = updatePaperDesign(heading, { ...heading.sheet, details: { ...heading.sheet.details, brand: 'CORRECT COMPANY' } });
heading = applyTitleDetails(heading);
heading = startPaperDesign(heading, blank(1));
assert.equal(heading.sheet.details.brand, 'CORRECT COMPANY', 'any paper can establish a corrected default after Reset');
console.log('PASS: explicit Apply Title across 12 qualities, no automatic publication, local/all Reset, corrected defaults, reload, legacy headings and unchanged Design No/row identity.');

import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { accountStorage as localStorage } from './account-storage';
import { hydrationEvent } from './sync-hydration';
import type { SavedSheet } from './sheet-types';
import { synchronizeLoomPick } from './weft-calculations';
import { applySharedWarp, captureSharedWarp, hasWarpEntries, warpInputs, type SharedWarp } from './shared-warp';
import { applyWeftOneDefaults, captureWeftOneDefaults, firstWeftOneDefaults, type WeftOneDefaults } from './weft-one-defaults';
import { applyWeftDefaults, captureWeftDefaults, firstWeftDefaults, replaceWeftSetup, restoreWeftDefaultColors, type WeftDefaultsMap } from './weft-one-defaults';
import { applySharedHeading, firstSharedHeading, inheritHeading, type SharedHeading } from './shared-heading';

export const paperArchiveKey = 'loom-paper-designs-v1';
export const legacySheetKey = 'loom-sheet-v2';

export type PaperDocument = {
  id: string;
  createdAt: string;
  updatedAt: string;
  sheet: SavedSheet;
  qualityTitleInitialized?: boolean;
  designNoReviewBase?: string;
  copyMarker?: boolean;
  warpMode?: 'shared' | 'custom';
  headingMode?: 'shared' | 'custom';
  designFileOwners?: string[];
};
export type PaperWorkspace = {
  sheet: SavedSheet;
  documents: PaperDocument[];
  activeId: string | null;
  editing: boolean;
  sharedWarp?: SharedWarp;
  weftOneDefaults?: WeftOneDefaults;
  weftDefaults?: WeftDefaultsMap;
  sharedHeading?: SharedHeading;
};
type PaperArchive = { version: 1; documents: PaperDocument[]; activeId: string | null; sharedWarp?: SharedWarp; weftOneDefaults?: WeftOneDefaults; weftDefaults?: WeftDefaultsMap; sharedHeading?: SharedHeading };
type Factory = (weftCount?: number) => SavedSheet;
type Hydrate = (sheet?: SavedSheet) => SavedSheet;

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function validWeftColors(value: unknown, count: number): boolean {
  return value === undefined || (Array.isArray(value) && value.length === count
    && value.every(row => object(row) && Object.entries(row).every(([column, style]) =>
      /^[0-7]$/.test(column) && object(style)
      && Object.entries(style).every(([property, color]) =>
        (property === 'backgroundColor' || property === 'color') && typeof color === 'string'))));
}
function validRow(value: unknown) {
  return object(value) && ['id', 'marker', 'yarn', 'denier', 'rxp', 'wpm', 'card'].every(key => typeof value[key] === 'string');
}
function validSheet(value: unknown): value is SavedSheet {
  if (!object(value) || value.blankTemplateVersion !== 1 || !object(value.details)) return false;
  const details = value.details;
  if (!['brand', 'date', 'designNo', 'width', 'warp', 'onLoomPick', 'designHeight', 'totalMeters', 'referenceWpm', 'referenceWeight', 'warpNote', 'weftWastage'].every(key => typeof details[key] === 'string')) return false;
  if (details.weftTotalCard !== null && typeof details.weftTotalCard !== 'string') return false;
  if (details.onLoomPickManual !== undefined && typeof details.onLoomPickManual !== 'boolean') return false;
  return Array.isArray(value.warpRows) && value.warpRows.length > 0 && value.warpRows.every(validRow)
    && Array.isArray(value.weftRows) && value.weftRows.length > 0 && value.weftRows.every(validRow)
    && object(value.edgeRows) && validRow(value.edgeRows.selvedge) && validRow(value.edgeRows.lino)
    && (value.swatch === null || typeof value.swatch === 'string')
    && typeof value.swatchScale === 'number' && Number.isFinite(value.swatchScale)
    && typeof value.swatchScaleY === 'number' && Number.isFinite(value.swatchScaleY)
    && object(value.cellFormats);
}

export function parsePaperArchive(raw: string): PaperArchive {
  const parsed: unknown = JSON.parse(raw);
  if (!object(parsed) || parsed.version !== 1 || !Array.isArray(parsed.documents)
    || (parsed.activeId !== null && typeof parsed.activeId !== 'string')) throw new Error('Invalid saved paper archive');
  const ids = new Set<string>();
  for (const item of parsed.documents) {
    if (!object(item) || typeof item.id !== 'string' || !item.id || ids.has(item.id)
      || typeof item.createdAt !== 'string' || !Number.isFinite(Date.parse(item.createdAt))
      || typeof item.updatedAt !== 'string' || !Number.isFinite(Date.parse(item.updatedAt))
      || !validSheet(item.sheet)) throw new Error('Invalid saved paper design');
    if (item.designNoReviewBase !== undefined && typeof item.designNoReviewBase !== 'string') {
      throw new Error('Invalid design-number reminder');
    }
    if (item.copyMarker !== undefined && typeof item.copyMarker !== 'boolean') {
      throw new Error('Invalid copy marker');
    }
    if (item.designFileOwners !== undefined && (!Array.isArray(item.designFileOwners)
      || item.designFileOwners.some(owner => typeof owner !== 'string' || !owner))) {
      throw new Error('Invalid design-file ownership');
    }
    ids.add(item.id);
  }
  if (parsed.activeId !== null && !ids.has(parsed.activeId)) throw new Error('Missing active design');
  if (parsed.sharedWarp !== undefined) {
    const warp = parsed.sharedWarp;
    if (!object(warp) || !['sourceId', 'width', 'warp', 'warpNote'].every(key => typeof warp[key] === 'string')
      || !Array.isArray(warp.warpRows) || !warp.warpRows.length || !warp.warpRows.every(validRow)
      || !object(warp.edgeRows) || !validRow(warp.edgeRows.selvedge) || !validRow(warp.edgeRows.lino)) {
      throw new Error('Invalid shared Warp information');
    }
  }
  if (parsed.documents.some(item => item.warpMode !== undefined && item.warpMode !== 'shared' && item.warpMode !== 'custom')) {
    throw new Error('Invalid Warp inheritance');
  }
  if (parsed.weftOneDefaults !== undefined && (!object(parsed.weftOneDefaults)
    || !['sourceId', 'yarn', 'denier', 'marker', 'rowLabel', 'onLoomPick', 'weftWastage']
      .every(key => typeof (parsed.weftOneDefaults as Record<string, unknown>)[key] === 'string')
    || !validWeftColors(parsed.weftOneDefaults.rowFormats, 1))) {
    throw new Error('Invalid 1-Weft defaults');
  }
  if (parsed.weftDefaults !== undefined) {
    if (!object(parsed.weftDefaults) || Object.entries(parsed.weftDefaults).some(([key, setup]) =>
      !/^(?:[2-9]|1[0-2])$/.test(key) || !object(setup)
      || typeof setup.sourceId !== 'string' || typeof setup.weftWastage !== 'string'
      || !validWeftColors(setup.rowFormats, Number(key))
      || !Array.isArray(setup.rows) || setup.rows.length !== Number(key)
      || setup.rows.some(row => !object(row)
        || !['yarn', 'denier', 'marker', 'rowLabel'].every(field => typeof row[field] === 'string')))) {
      throw new Error('Invalid Weft quality defaults');
    }
  }
  if (parsed.sharedHeading !== undefined && (!object(parsed.sharedHeading)
    || typeof parsed.sharedHeading.sourceId !== 'string' || typeof parsed.sharedHeading.text !== 'string')) {
    throw new Error('Invalid shared heading');
  }
  if (parsed.documents.some(item => item.headingMode !== undefined && item.headingMode !== 'shared' && item.headingMode !== 'custom')) {
    throw new Error('Invalid heading inheritance');
  }
  return parsed as PaperArchive;
}

export function hasSheetEntries(sheet: SavedSheet) {
  return (['brand', 'designNo', 'width', 'onLoomPick', 'designHeight', 'referenceWpm', 'referenceWeight'] as const).some(key => sheet.details[key].trim())
    || Boolean(sheet.swatch) || Object.keys(sheet.cellFormats).length > 0
    || sheet.warpRows.length > 1 || sheet.weftRows.length > 1
    || [...sheet.warpRows, ...sheet.weftRows, ...Object.values(sheet.edgeRows)].some(row =>
      [row.yarn, row.denier, row.rxp, row.wpm, row.card].some(value => value.trim()));
}

export function workspaceFromLegacy(sheet: SavedSheet): PaperWorkspace {
  sheet = synchronizeLoomPick(sheet);
  const stamp = new Date().toISOString();
  const document = hasSheetEntries(sheet) ? { id: crypto.randomUUID(), createdAt: stamp, updatedAt: stamp, sheet } : null;
  const sharedHeading = document ? firstSharedHeading([document]) : undefined;
  return { sheet, documents: document ? [inheritHeading(document, sharedHeading)] : [], activeId: document?.id ?? null, editing: false, sharedHeading };
}

function initializeQualityTitle(document: PaperDocument, qualityName: string): PaperDocument {
  const title = qualityName.trim().toUpperCase();
  if (!title || document.qualityTitleInitialized) return document;
  // Seed only once. A user's later edit, including an intentionally blank title,
  // must not be replaced when the paper is reopened or the quality is renamed.
  if (document.sheet.details.designNo.trim()) return { ...document, qualityTitleInitialized: true };
  return {
    ...document,
    qualityTitleInitialized: true,
    designNoReviewBase: title,
    updatedAt: new Date().toISOString(),
    sheet: { ...document.sheet, details: { ...document.sheet.details, designNo: title } },
  };
}

export function needsDesignNumberEntry(sheet: SavedSheet, document?: PaperDocument): boolean {
  const value = sheet.details.designNo.trim().toUpperCase();
  return !value || (document?.designNoReviewBase !== undefined
    && value === document.designNoReviewBase.trim().toUpperCase());
}

export function startPaperDesign(current: PaperWorkspace, sheet: SavedSheet, qualityName = ''): PaperWorkspace {
  const stamp = new Date().toISOString();
  const sharedHeading = current.sharedHeading ?? firstSharedHeading(current.documents);
  const weftOneDefaults = restoreWeftDefaultColors(
    current.weftOneDefaults ?? firstWeftOneDefaults(current.documents), 1, current.documents);
  const weftDefaults = { ...firstWeftDefaults(current.documents), ...current.weftDefaults };
  for (const key of Object.keys(weftDefaults)) {
    const count = Number(key);
    weftDefaults[count] = restoreWeftDefaultColors(weftDefaults[count], count, current.documents);
  }
  sheet = applyWeftOneDefaults(sheet, weftOneDefaults);
  sheet = applyWeftDefaults(sheet, weftDefaults[sheet.weftRows.length]);
  sheet = synchronizeLoomPick(sheet);
  const inherit = current.sharedWarp && !hasWarpEntries(sheet);
  const document = inheritHeading(initializeQualityTitle({
    id: crypto.randomUUID(), createdAt: stamp, updatedAt: stamp,
    sheet: inherit ? applySharedWarp(sheet, current.sharedWarp!) : sheet,
    ...(inherit ? { warpMode: 'shared' as const } : {}),
  }, qualityName), sharedHeading);
  return { ...current, weftOneDefaults, weftDefaults, sharedHeading, sheet: document.sheet, documents: [document, ...current.documents], activeId: document.id, editing: true };
}

export function updatePaperDesign(current: PaperWorkspace, sheet: SavedSheet, shareWarp = true): PaperWorkspace {
  sheet = synchronizeLoomPick(sheet);
  const changed = warpInputs(current.sheet) !== warpInputs(sheet);
  const active = current.documents.find(document => document.id === current.activeId);
  // Typing is always local. Only the explicit, confirmed Apply action publishes Warp.
  const sharedWarp = current.sharedWarp;
  const headingChanged = current.sheet.details.brand !== sheet.details.brand;
  // Main-title edits also remain local until the user confirms Apply Title.
  const sharedHeading = current.sharedHeading;
  let weftOneDefaults = current.weftOneDefaults;
  let weftDefaults = current.weftDefaults;
  if (shareWarp && active && sheet.weftRows.length === 1) {
    if (!weftOneDefaults) {
      weftOneDefaults = firstWeftOneDefaults(current.documents.map(document =>
        document.id === active.id ? { ...document, sheet } : document));
    } else if (weftOneDefaults.sourceId === active.id
      && JSON.stringify(captureWeftOneDefaults(current.sheet, active.id))
        !== JSON.stringify(captureWeftOneDefaults(sheet, active.id))) {
      weftOneDefaults = captureWeftOneDefaults(sheet, active.id);
    }
  }
  const count = sheet.weftRows.length;
  if (shareWarp && active && count >= 2 && count <= 12) {
    const setup = weftDefaults?.[count];
    if (!setup) {
      weftDefaults = {
        ...firstWeftDefaults(current.documents.map(document =>
          document.id === active.id ? { ...document, sheet } : document)),
        ...weftDefaults,
      };
    } else if (setup.sourceId === active.id) {
      const captured = captureWeftDefaults(sheet, active.id);
      if (JSON.stringify(captured) !== JSON.stringify(captureWeftDefaults(current.sheet, active.id))) {
        weftDefaults = { ...weftDefaults, [count]: captured };
      }
    }
  }
  const stamp = new Date().toISOString();
  return {
    ...current,
    sheet,
    sharedWarp,
    weftOneDefaults,
    weftDefaults,
    sharedHeading,
    // Creation order is intentional: editing/opening an old design must not move it above a newly created one.
    documents: current.documents.map(document => {
      if (document.id === current.activeId) return {
        ...document, sheet, updatedAt: stamp,
        ...(changed ? { warpMode: 'custom' as const } : {}),
        ...(headingChanged ? { headingMode: 'custom' as const } : {}),
        ...(document.copyMarker && current.sheet.details.designNo !== sheet.details.designNo
          ? { copyMarker: false } : {}),
      };
      // Heading and Warp inheritance are separate; a local edit to one cannot
      // detach the other or change the per-design number/title.
      return document;
    }),
  };
}

export function applyTitleDetails(current: PaperWorkspace): PaperWorkspace {
  if (!current.activeId || !current.sheet.details.brand.trim()) return current;
  const sharedHeading = { sourceId: current.activeId, text: current.sheet.details.brand };
  const stamp = new Date().toISOString();
  const documents = current.documents.map(document => ({
    ...document, sheet: applySharedHeading(document.sheet, sharedHeading),
    headingMode: 'shared' as const, updatedAt: stamp,
  }));
  return {
    ...current, sharedHeading, documents,
    sheet: documents.find(document => document.id === current.activeId)?.sheet ?? current.sheet,
  };
}

export function resetTitleDetails(current: PaperWorkspace, scope: 'current' | 'all'): PaperWorkspace {
  if (!current.activeId) return current;
  const emptyHeading = { sourceId: current.activeId, text: '' };
  const stamp = new Date().toISOString();
  const documents = current.documents.map(document =>
    scope === 'all' || document.id === current.activeId
      ? { ...document, sheet: applySharedHeading(document.sheet, emptyHeading),
        headingMode: 'custom' as const, updatedAt: stamp }
      : document);
  return {
    ...current, documents, sharedHeading: scope === 'all' ? emptyHeading : current.sharedHeading,
    sheet: documents.find(document => document.id === current.activeId)?.sheet ?? current.sheet,
  };
}

export function applyWeftDetails(current: PaperWorkspace): PaperWorkspace {
  if (!current.activeId) return current;
  const count = current.sheet.weftRows.length;
  const setup = captureWeftDefaults(current.sheet, current.activeId);
  const stamp = new Date().toISOString();
  const documents = current.documents.map(document => document.sheet.weftRows.length === count
    ? { ...document, sheet: replaceWeftSetup(document.sheet, setup), updatedAt: stamp }
    : document);
  return {
    ...current, documents,
    sheet: documents.find(document => document.id === current.activeId)?.sheet ?? current.sheet,
    weftOneDefaults: count === 1 ? captureWeftOneDefaults(current.sheet, current.activeId) : current.weftOneDefaults,
    weftDefaults: count > 1 ? { ...current.weftDefaults, [count]: setup } : current.weftDefaults,
  };
}

export function resetWeftDetails(current: PaperWorkspace, scope: 'current' | 'all', createBlank: Factory): PaperWorkspace {
  if (!current.activeId) return current;
  const count = current.sheet.weftRows.length;
  const empty = createBlank(count);
  const setup = captureWeftDefaults(empty, current.activeId);
  const stamp = new Date().toISOString();
  const documents = current.documents.map(document =>
    document.id === current.activeId || (scope === 'all' && document.sheet.weftRows.length === count)
      ? { ...document, sheet: replaceWeftSetup(document.sheet, setup), updatedAt: stamp }
      : document);
  return {
    ...current, documents,
    sheet: documents.find(document => document.id === current.activeId)?.sheet ?? current.sheet,
    weftOneDefaults: scope === 'all' && count === 1
      ? captureWeftOneDefaults(empty, current.activeId) : current.weftOneDefaults,
    weftDefaults: scope === 'all' && count > 1
      ? { ...current.weftDefaults, [count]: setup } : current.weftDefaults,
  };
}

/** Confirmed bulk action: replace Warp only, including previous local overrides. */
export function applyWarpDetails(current: PaperWorkspace): PaperWorkspace {
  if (!current.activeId || !hasWarpEntries(current.sheet)) return current;
  const sharedWarp = captureSharedWarp(current.sheet, current.activeId);
  const stamp = new Date().toISOString();
  const documents = current.documents.map(document => ({
    ...document, sheet: applySharedWarp(document.sheet, sharedWarp),
    warpMode: 'shared' as const, updatedAt: stamp,
  }));
  return {
    ...current, sharedWarp, documents,
    sheet: documents.find(document => document.id === current.activeId)?.sheet ?? current.sheet,
  };
}

export function resetWarpDetails(current: PaperWorkspace, scope: 'current' | 'all', createBlank: Factory): PaperWorkspace {
  if (!current.activeId) return current;
  const emptyWarp = captureSharedWarp(createBlank(1), current.activeId);
  const stamp = new Date().toISOString();
  const documents = current.documents.map(document =>
    scope === 'all' || document.id === current.activeId
      ? { ...document, sheet: applySharedWarp(document.sheet, emptyWarp), warpMode: 'custom' as const, updatedAt: stamp }
      : document);
  return {
    ...current, documents, sharedWarp: scope === 'all' ? undefined : current.sharedWarp,
    sheet: documents.find(document => document.id === current.activeId)?.sheet ?? current.sheet,
  };
}

export function openPaperDesign(current: PaperWorkspace, id: string, qualityName = ''): PaperWorkspace {
  const document = current.documents.find(item => item.id === id);
  if (!document) return current;
  const inherit = current.sharedWarp && !document.warpMode && !hasWarpEntries(document.sheet);
  let opened = initializeQualityTitle(inherit
    ? { ...document, sheet: applySharedWarp(document.sheet, current.sharedWarp!), warpMode: 'shared' }
    : document, qualityName);
  const calculated = synchronizeLoomPick(opened.sheet);
  if (calculated !== opened.sheet) opened = { ...opened, sheet: calculated };
  opened = inheritHeading(opened, current.sharedHeading);
  return {
    ...current, sheet: opened.sheet, activeId: opened.id, editing: true,
    documents: opened === document ? current.documents : current.documents.map(item => item.id === id ? opened : item),
  };
}

export function copyPaperDesign(current: PaperWorkspace, id: string): PaperWorkspace {
  const source = current.documents.find(document => document.id === id);
  if (!source) return current;
  const sourceIndex = current.documents.findIndex(document => document.id === id);
  const stamp = new Date().toISOString();
  const copy: PaperDocument = {
    id: crypto.randomUUID(),
    createdAt: stamp,
    updatedAt: stamp,
    sheet: structuredClone(source.sheet),
    copyMarker: true,
    ...(source.qualityTitleInitialized !== undefined ? { qualityTitleInitialized: source.qualityTitleInitialized } : {}),
    ...(source.designNoReviewBase !== undefined ? { designNoReviewBase: source.designNoReviewBase } : {}),
    ...(source.warpMode !== undefined ? { warpMode: source.warpMode } : {}),
    ...(source.headingMode !== undefined ? { headingMode: source.headingMode } : {}),
  };
  // Design Files belong to their original paper ID; the user uploads new files to this copy.
  const documents = [...current.documents];
  documents.splice(sourceIndex + 1, 0, copy);
  return {
    ...current,
    sheet: copy.sheet,
    documents,
    activeId: copy.id,
    editing: true,
  };
}

export function selectWeftPaper(current: PaperWorkspace, count: number, createBlank: Factory, qualityName = ''): PaperWorkspace {
  if (!Number.isInteger(count) || count < 1 || count > 12) return current;
  const latest = current.documents.find(document => document.sheet.weftRows.length === count);
  return latest ? openPaperDesign(current, latest.id, qualityName) : startPaperDesign(current, createBlank(count), qualityName);
}

export function numberNewPaper(before: PaperWorkspace, after: PaperWorkspace, number?: string): PaperWorkspace {
  if (!number || !after.activeId || before.documents.some(document => document.id === after.activeId)) return after;
  const sheet = { ...after.sheet, details: { ...after.sheet.details, designNo: number } };
  return { ...after, sheet, documents: after.documents.map(document => document.id === after.activeId
    ? { ...document, sheet, copyMarker: false, qualityTitleInitialized: true, designNoReviewBase: undefined }
    : document) };
}

export function removePaperDesign(current: PaperWorkspace, id: string, createBlank: Factory): PaperWorkspace {
  if (!current.documents.some(document => document.id === id)) return current;
  const documents = current.documents.filter(document => document.id !== id);
  if (current.activeId !== id) return { ...current, documents };
  const next = documents.find(document => document.sheet.weftRows.length === current.sheet.weftRows.length);
  // Do not create another saved blank design when the last paper is deleted.
  return next
    ? { ...current, documents, sheet: next.sheet, activeId: next.id }
    : { ...current, documents, sheet: createBlank(), activeId: null, editing: false };
}

export function loadWorkspace(readLegacy: Hydrate, createBlank: Factory, archiveStorageKey: string) {
  const legacy = readLegacy();
  try {
    const raw = localStorage.getItem(archiveStorageKey);
    if (!raw) return { workspace: workspaceFromLegacy(legacy), error: null, blocked: false };
    const archive = parsePaperArchive(raw);
    let documents = archive.documents
      .map(document => ({ ...document, sheet: synchronizeLoomPick(readLegacy(document.sheet)) }))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const sharedHeading = archive.sharedHeading ?? firstSharedHeading(documents);
    documents = documents.map(document => inheritHeading(document, sharedHeading));
    const active = documents.find(document => document.id === archive.activeId) ?? documents[0];
    return {
      // An empty archive can still have a draft in the sheet key. Replacing it
      // with a freshly generated blank sheet loses that draft and changes every
      // row ID on each shared-workspace reload.
      workspace: { documents, sheet: active?.sheet ?? legacy, activeId: active?.id ?? null, editing: false, sharedWarp: archive.sharedWarp, weftOneDefaults: archive.weftOneDefaults, weftDefaults: archive.weftDefaults, sharedHeading },
      error: null,
      blocked: false,
    };
  } catch {
    return {
      workspace: workspaceFromLegacy(legacy),
      error: 'Saved design history could not be read. Existing stored data has not been changed. New changes will remain in this tab only.',
      blocked: true,
    };
  }
}

export function usePaperWorkspace(
  readLegacy: Hydrate,
  createBlank: Factory,
  archiveStorageKey = paperArchiveKey,
  legacyStorageKey = legacySheetKey,
  createPaperNumber?: (count: number) => string,
) {
  const [boot] = useState(() => loadWorkspace(readLegacy, createBlank, archiveStorageKey));
  const [workspace, setWorkspace] = useState<PaperWorkspace>(boot.workspace);
  const [storageError, setStorageError] = useState<string | null>(boot.error);
  useEffect(() => {
    const hydrate = (event: Event) => {
      if ((event as CustomEvent).detail !== (archiveStorageKey.startsWith('loom-matching:') ? 'matching' : 'papers')) return;
      const latest = loadWorkspace(readLegacy, createBlank, archiveStorageKey);
      if (latest.blocked) { setStorageError(latest.error); return; }
      setWorkspace(current => {
        if (!current.editing || archiveStorageKey.startsWith('loom-matching:')) return current.editing ? current : latest.workspace;
        const active = latest.workspace.documents.find(document => document.id === current.activeId);
        // Keep this computer's paper selection while receiving the merged
        // document; the sync controller protects edits made during download.
        return active ? { ...latest.workspace, activeId: active.id, sheet: active.sheet, editing: true } : latest.workspace;
      });
    };
    window.addEventListener(hydrationEvent, hydrate);
    return () => window.removeEventListener(hydrationEvent, hydrate);
  }, [archiveStorageKey, readLegacy, createBlank]);

  useEffect(() => {
    if (boot.blocked) return;
    try {
      const archive: PaperArchive = { version: 1, documents: workspace.documents, activeId: workspace.activeId, sharedWarp: workspace.sharedWarp, weftOneDefaults: workspace.weftOneDefaults, weftDefaults: workspace.weftDefaults, sharedHeading: workspace.sharedHeading };
      // Write the complete archive first. A quota failure cannot partially overwrite its previous value.
      localStorage.setItem(archiveStorageKey, JSON.stringify(archive));
      localStorage.setItem(legacyStorageKey, JSON.stringify(workspace.sheet));
      setStorageError(null);
    } catch {
      setStorageError('Some changes could not be saved in this browser. Keep this page open; your current changes remain in this tab.');
    }
  }, [workspace, boot.blocked, archiveStorageKey, legacyStorageKey]);

  const setSheet: Dispatch<SetStateAction<SavedSheet>> = useCallback(update => {
    // Direct sheet replacements are Reset, not new shared defaults.
    setWorkspace(current => updatePaperDesign(current, typeof update === 'function' ? update(current.sheet) : update, typeof update === 'function'));
  }, []);
  const reserveNumber = useCallback((count: number) => {
    try { return createPaperNumber?.(count); }
    catch (error) {
      setStorageError(`Matching No. could not be generated. ${error instanceof Error ? error.message : 'Browser storage is unavailable.'} No new paper was created.`);
      return null;
    }
  }, [createPaperNumber]);
  const startDesign = useCallback((count: number, qualityName = '') => {
    if (!Number.isInteger(count) || count < 1 || count > 12) return;
    const number = reserveNumber(count);
    if (number === null) return;
    setWorkspace(current => numberNewPaper(current, startPaperDesign(current, createBlank(count), qualityName), number));
  }, [createBlank, reserveNumber]);
  const openDesign = useCallback((id: string, qualityName = '') => setWorkspace(current => openPaperDesign(current, id, qualityName)), []);
  const copyDesign = useCallback((id: string) => {
    const source = workspace.documents.find(document => document.id === id);
    if (!source) return;
    const number = reserveNumber(source.sheet.weftRows.length);
    if (number === null) return;
    setWorkspace(current => numberNewPaper(current, copyPaperDesign(current, id), number));
  }, [workspace.documents, reserveNumber]);
  const selectWeft = useCallback((count: number, qualityName = '') => {
    if (!Number.isInteger(count) || count < 1 || count > 12) return;
    const number = workspace.documents.some(document => document.sheet.weftRows.length === count) ? undefined : reserveNumber(count);
    if (number === null) return;
    setWorkspace(current => numberNewPaper(current, selectWeftPaper(current, count, createBlank, qualityName), number));
  }, [createBlank, workspace.documents, reserveNumber]);
  const deleteDesign = useCallback((id: string) => setWorkspace(current => removePaperDesign(current, id, createBlank)), [createBlank]);
  const backToPapers = useCallback(() => setWorkspace(current => ({ ...current, editing: false })), []);
  const applyWarp = useCallback(() => setWorkspace(current => applyWarpDetails(current)), []);
  const resetWarp = useCallback((scope: 'current' | 'all') =>
    setWorkspace(current => resetWarpDetails(current, scope, createBlank)), [createBlank]);
  const applyTitle = useCallback(() => setWorkspace(current => applyTitleDetails(current)), []);
  const resetTitle = useCallback((scope: 'current' | 'all') =>
    setWorkspace(current => resetTitleDetails(current, scope)), []);
  const applyWeft = useCallback(() => setWorkspace(current => applyWeftDetails(current)), []);
  const resetWeft = useCallback((scope: 'current' | 'all') =>
    setWorkspace(current => resetWeftDetails(current, scope, createBlank)), [createBlank]);
  const recordFileOwner = useCallback((paperId: string, owner: string, hasFiles: boolean) => {
    setWorkspace(current => {
      const target = current.documents.find(document => document.id === paperId);
      if (!target || Boolean(target.designFileOwners?.includes(owner)) === hasFiles) return current;
      const owners = (target.designFileOwners ?? []).filter(id => id !== owner);
      if (hasFiles) owners.push(owner);
      return { ...current, documents: current.documents.map(document =>
        document.id === paperId ? { ...document, designFileOwners: owners } : document) };
    });
  }, []);

  return { ...workspace, setSheet, startDesign, openDesign, copyDesign, selectWeft, deleteDesign, backToPapers, applyWarp, resetWarp, applyTitle, resetTitle, applyWeft, resetWeft, recordFileOwner, storageError };
}

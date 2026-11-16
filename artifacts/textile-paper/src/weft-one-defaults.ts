import type { SavedSheet } from './sheet-types';
import type { CellFormat, CellFormats } from './cell-formatting';

type WeftRowFormats = Record<string, CellFormat>;

function captureWeftColors(sheet: SavedSheet): WeftRowFormats[] {
  return sheet.weftRows.map(row => {
    const formats: WeftRowFormats = {};
    for (let column = 0; column < 8; column++) {
      const saved = sheet.cellFormats[`weft:${row.id}:${column}`];
      if (saved) formats[column] = { ...saved };
    }
    return formats;
  });
}

function applyWeftColors(sheet: SavedSheet, colors?: WeftRowFormats[]): CellFormats {
  const formats = { ...sheet.cellFormats };
  colors?.forEach((row, index) => {
    const target = sheet.weftRows[index];
    if (!target) return;
    Object.entries(row).forEach(([column, style]) => {
      formats[`weft:${target.id}:${column}`] = { ...style };
    });
  });
  return formats;
}

/** Older cached defaults predate colors; recover them from their original paper, if available. */
export function restoreWeftDefaultColors<T extends { sourceId: string; rowFormats?: WeftRowFormats[] }>(
  defaults: T | undefined, count: number, documents: { id: string; sheet: SavedSheet }[],
): T | undefined {
  if (!defaults || defaults.rowFormats !== undefined) return defaults;
  const source = documents.find(document => document.id === defaults.sourceId && document.sheet.weftRows.length === count);
  return source ? { ...defaults, rowFormats: captureWeftColors(source.sheet) } : defaults;
}

/** Reusable yarn setup for new 1-Weft papers, not design-specific dimensions or picks. */
export type WeftOneDefaults = {
  sourceId: string;
  yarn: string;
  denier: string;
  marker: string;
  rowLabel: string;
  onLoomPick: string;
  weftWastage: string;
  rowFormats?: WeftRowFormats[];
};

export function captureWeftOneDefaults(sheet: SavedSheet, sourceId: string): WeftOneDefaults {
  const row = sheet.weftRows[0];
  return {
    sourceId, yarn: row.yarn, denier: row.denier, marker: row.marker,
    rowLabel: row.rowLabel ?? '1',
    onLoomPick: '', weftWastage: sheet.details.weftWastage,
    rowFormats: captureWeftColors(sheet),
  };
}

export function firstWeftOneDefaults(documents: { id: string; sheet: SavedSheet }[]): WeftOneDefaults | undefined {
  const first = [...documents].reverse().find(({ sheet }) =>
    sheet.weftRows.length === 1 && Boolean(sheet.weftRows[0].yarn.trim() || sheet.weftRows[0].denier.trim()));
  return first ? captureWeftOneDefaults(first.sheet, first.id) : undefined;
}

export function applyWeftOneDefaults(sheet: SavedSheet, defaults?: WeftOneDefaults): SavedSheet {
  if (!defaults || sheet.weftRows.length !== 1) return sheet;
  const row = sheet.weftRows[0];
  // New blank papers only: never replace an existing report's entries.
  if ([row.yarn, row.denier, row.card, row.rxp, row.wpm, sheet.details.designHeight].some(value => value.trim())) return sheet;
  return {
    ...sheet,
    cellFormats: applyWeftColors(sheet, defaults.rowFormats),
    details: {
      ...sheet.details, onLoomPick: '', onLoomPickManual: false, weftWastage: defaults.weftWastage,
      designHeight: '', weftTotalCard: null, referenceWpm: '', referenceWeight: '',
    },
    weftRows: [{
      ...row, yarn: defaults.yarn, denier: defaults.denier,
      marker: defaults.marker, rowLabel: defaults.rowLabel,
      card: '', rxp: '', wpm: '', cardManual: false, wpmManual: false,
    }],
  };
}

/** Separate yarn setup for each multi-Weft quality. Existing 1-Weft metadata stays compatible. */
export type WeftDefaults = {
  sourceId: string;
  weftWastage: string;
  rowFormats?: WeftRowFormats[];
  rows: { yarn: string; denier: string; marker: string; rowLabel: string }[];
};
export type WeftDefaultsMap = Partial<Record<number, WeftDefaults>>;

export function captureWeftDefaults(sheet: SavedSheet, sourceId: string): WeftDefaults {
  return {
    sourceId, weftWastage: sheet.details.weftWastage, rowFormats: captureWeftColors(sheet),
    rows: sheet.weftRows.map((row, index) => ({
      yarn: row.yarn, denier: row.denier, marker: row.marker,
      rowLabel: row.rowLabel ?? String(index + 1),
    })),
  };
}

export function firstWeftDefaults(documents: { id: string; sheet: SavedSheet }[]): WeftDefaultsMap {
  const defaults: WeftDefaultsMap = {};
  for (const document of [...documents].reverse()) {
    const count = document.sheet.weftRows.length;
    if (count >= 2 && count <= 12 && !defaults[count]
      && document.sheet.weftRows.some(row => row.yarn.trim() || row.denier.trim())) {
      defaults[count] = captureWeftDefaults(document.sheet, document.id);
    }
  }
  return defaults;
}

export function applyWeftDefaults(sheet: SavedSheet, defaults?: WeftDefaults): SavedSheet {
  if (!defaults || defaults.rows.length !== sheet.weftRows.length
    || sheet.details.designHeight.trim()
    || sheet.weftRows.some(row => [row.yarn, row.denier, row.card, row.rxp, row.wpm].some(value => value.trim()))) return sheet;
  return {
    ...sheet,
    cellFormats: applyWeftColors(sheet, defaults.rowFormats),
    details: {
      ...sheet.details, onLoomPick: '', onLoomPickManual: false, weftWastage: defaults.weftWastage,
      designHeight: '', weftTotalCard: null, referenceWpm: '', referenceWeight: '',
    },
    weftRows: sheet.weftRows.map((row, index) => ({
      ...row, ...defaults.rows[index], card: '', rxp: '', wpm: '', cardManual: false, wpmManual: false,
    })),
  };
}

/** Explicit Apply/Reset replaces setup only, never the design's Card/Height or row identity. */
export function replaceWeftSetup(sheet: SavedSheet, setup: WeftDefaults): SavedSheet {
  if (setup.rows.length !== sheet.weftRows.length) return sheet;
  const cellFormats = { ...sheet.cellFormats };
  sheet.weftRows.forEach(row => {
    for (let column = 0; column < 8; column++) delete cellFormats[`weft:${row.id}:${column}`];
  });
  return {
    ...sheet,
    details: {
      ...sheet.details, weftWastage: setup.weftWastage, referenceWpm: '', referenceWeight: '',
    },
    weftRows: sheet.weftRows.map((row, index) => ({
      ...row, ...setup.rows[index], wpm: '', wpmManual: false,
    })),
    cellFormats: applyWeftColors({ ...sheet, cellFormats }, setup.rowFormats),
  };
}

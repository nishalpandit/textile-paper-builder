import type { SavedSheet, YarnRow } from './sheet-types';

/** Only the green-marked Warp chart is shared; Weft, title and image are never copied. */
export type SharedWarp = {
  sourceId: string;
  width: string;
  warp: string;
  warpNote: string;
  warpRows: YarnRow[];
  edgeRows: SavedSheet['edgeRows'];
};

export function captureSharedWarp(sheet: SavedSheet, sourceId: string): SharedWarp {
  return {
    sourceId, width: sheet.details.width, warp: sheet.details.warp,
    warpNote: sheet.details.warpNote,
    warpRows: sheet.warpRows.map(row => ({ ...row })),
    edgeRows: { selvedge: { ...sheet.edgeRows.selvedge }, lino: { ...sheet.edgeRows.lino } },
  };
}

export function hasWarpEntries(sheet: SavedSheet): boolean {
  return Boolean(sheet.details.width.trim()) || sheet.warpRows.length > 1
    || [...sheet.warpRows, ...Object.values(sheet.edgeRows)].some(row =>
      [row.yarn, row.denier, row.rxp, row.card, row.wpm].some(value => value.trim()));
}

export function warpInputs(sheet: SavedSheet): string {
  const inputs = (row: YarnRow) => [
    row.marker, row.yarn, row.denier, row.rxp, row.card, Boolean(row.cardManual),
    row.wpmManual ? row.wpm : '',
  ];
  return JSON.stringify([
    sheet.details.width, sheet.details.warp, sheet.details.warpNote,
    sheet.warpRows.map(inputs), inputs(sheet.edgeRows.selvedge), inputs(sheet.edgeRows.lino),
  ]);
}

export function applySharedWarp(sheet: SavedSheet, shared: SharedWarp): SavedSheet {
  const copyRow = (row: YarnRow, target?: YarnRow): YarnRow => ({
    ...row, id: target?.id ?? crypto.randomUUID(), highlight: target?.highlight ?? false,
  });
  return {
    ...sheet,
    details: {
      ...sheet.details, width: shared.width, warp: shared.warp, warpNote: shared.warpNote,
      referenceWpm: '', referenceWeight: '',
    },
    warpRows: shared.warpRows.map((row, index) => copyRow(row, sheet.warpRows[index])),
    edgeRows: {
      selvedge: copyRow(shared.edgeRows.selvedge, sheet.edgeRows.selvedge),
      lino: copyRow(shared.edgeRows.lino, sheet.edgeRows.lino),
    },
  };
}

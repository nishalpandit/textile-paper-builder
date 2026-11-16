import type { SavedSheet } from './sheet-types';

/** Only the requested design inputs; never paper identity, Warp or file ownership. */
export type CopiedDesign = {
  weftCount: number;
  designNo: string;
  onLoomPick: string;
  onLoomPickManual?: boolean;
  designHeight: string;
  weftTotalCard: string | null;
  rows: { denier: string; yarn: string; card: string }[];
  swatch: string | null;
  swatchScale: number;
  swatchScaleY: number;
};

export function captureDesign(sheet: SavedSheet): CopiedDesign {
  return {
    weftCount: sheet.weftRows.length,
    designNo: sheet.details.designNo,
    onLoomPick: sheet.details.onLoomPick,
    onLoomPickManual: sheet.details.onLoomPickManual,
    designHeight: sheet.details.designHeight,
    weftTotalCard: sheet.details.weftTotalCard,
    rows: sheet.weftRows.map(({ denier, yarn, card }) => ({ denier, yarn, card })),
    swatch: sheet.swatch,
    swatchScale: sheet.swatchScale,
    swatchScaleY: sheet.swatchScaleY,
  };
}

export function pasteDesign(target: SavedSheet, copied: CopiedDesign): SavedSheet {
  if (target.weftRows.length !== copied.weftCount || copied.rows.length !== copied.weftCount) {
    throw new Error(`Open a ${copied.weftCount}-Weft paper to paste this design.`);
  }
  return {
    ...target,
    details: {
      ...target.details,
      designNo: copied.designNo,
      onLoomPick: copied.onLoomPick,
      onLoomPickManual: copied.onLoomPickManual,
      designHeight: copied.designHeight,
      weftTotalCard: copied.weftTotalCard,
      referenceWpm: '',
      referenceWeight: '',
    },
    // Preserve target row identity, labels and formatting; recalculate using its width/wastage.
    weftRows: target.weftRows.map((row, index) => ({
      ...row,
      ...copied.rows[index],
      rxp: '',
      wpm: '',
      wpmManual: false,
      cardManual: false,
    })),
    weftFormulaVersion: 1,
    swatch: copied.swatch,
    swatchScale: copied.swatchScale,
    swatchScaleY: copied.swatchScaleY,
  };
}

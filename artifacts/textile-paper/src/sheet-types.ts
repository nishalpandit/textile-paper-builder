import type { CellFormats } from './cell-formatting';

export type SheetDetails = {
  brand: string;
  date: string;
  designNo: string;
  width: string;
  warp: string;
  onLoomPick: string;
  onLoomPickManual?: boolean;
  designHeight: string;
  totalMeters: string;
  referenceWpm: string;
  referenceWeight: string;
  warpNote: string;
  weftWastage: string;
  weftTotalCard: string | null;
};

export type YarnRow = {
  id: string;
  marker: string;
  rowLabel?: string;
  yarn: string;
  denier: string;
  rxp: string;
  wpm: string;
  wpmManual?: boolean;
  card: string;
  cardManual?: boolean;
  highlight?: boolean;
};

export type EdgeKind = 'selvedge' | 'lino';
export type SavedSheet = {
  blankTemplateVersion: 1;
  details: SheetDetails;
  warpRows: YarnRow[];
  weftRows: YarnRow[];
  edgeRows: Record<EdgeKind, YarnRow>;
  swatch: string | null;
  swatchScale: number;
  swatchScaleY: number;
  cellFormats: CellFormats;
  weftFormulaVersion?: 1;
};

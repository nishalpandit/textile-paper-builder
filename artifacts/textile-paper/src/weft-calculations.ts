import type { SavedSheet } from './sheet-types';

/** Default to the first Weft row; keep a user's explicit per-design override. */
export function synchronizeLoomPick(sheet: SavedSheet): SavedSheet {
  if (sheet.details.onLoomPickManual && sheet.details.onLoomPick.trim()) return sheet;
  const pick = calculateAveragePick(sheet.weftRows[0]?.card ?? '', sheet.details.designHeight).value;
  const onLoomPick = pick === null ? '' : String(Number(pick.toFixed(3)));
  return sheet.details.onLoomPick === onLoomPick && !sheet.details.onLoomPickManual ? sheet
    : { ...sheet, details: { ...sheet.details, onLoomPick, onLoomPickManual: false } };
}

function validNumber(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function roundAveragePick(value: string): string {
  const parsed = validNumber(value);
  if (parsed === null || parsed < 0) return '';
  const rounded = Math.round(parsed * 4) / 4;
  return Number.isFinite(rounded) ? String(rounded) : '';
}

export function averagePickFromCard(card: string, designHeight: string): string {
  const cardValue = validNumber(card);
  const heightValue = validNumber(designHeight);
  if (cardValue === null || cardValue < 0 || heightValue === null || heightValue <= 0) return '';
  const averagePick = cardValue / heightValue;
  if (!Number.isFinite(averagePick)) return '';
  return roundAveragePick(String(averagePick));
}

export function cardFromAveragePick(averagePick: string, designHeight: string): string {
  const pickValue = validNumber(averagePick);
  const heightValue = validNumber(designHeight);
  if (pickValue === null || pickValue < 0 || heightValue === null || heightValue <= 0) return '';
  const cardValue = Math.round(pickValue * heightValue);
  return Number.isFinite(cardValue) ? String(cardValue) : '';
}

type WeftInputs = { card: string; denier: string };

export type WeftCalculation = { averagePick: number | null; wpm: number | null; error: string | null };

export function migrateWeftCard<T extends { card: string; rxp: string }>(row: T, heightText: string): T {
  if (row.card.trim()) return row;
  const pick = quantity(row.rxp);
  const height = quantity(heightText);
  if (pick === null || height === null || height <= 0) return row;
  const card = Math.round(pick * height);
  return Number.isFinite(card) ? { ...row, card: String(card) } : row;
}

export function calculateWeft(row: WeftInputs, details: WeftDetails): WeftCalculation {
  const empty = { averagePick: null, wpm: null };
  if (!row.card.trim() && !row.denier.trim()) return { ...empty, error: null };
  const card = quantity(row.card);
  if (card === null) return { ...empty, error: 'Enter a non-negative Weft Card.' };
  const height = quantity(details.designHeight);
  if (height === null || height <= 0) return { ...empty, error: 'Design Height must be greater than 0 inches.' };
  const averagePick = card / height;
  if (!Number.isFinite(averagePick)) return { ...empty, error: 'Average Pick is too large.' };
  const denier = quantity(row.denier);
  if (denier === null || denier <= 0) return { averagePick, wpm: null, error: 'Denier must be greater than 0.' };
  const width = quantity(details.width);
  if (width === null || width <= 0) return { averagePick, wpm: null, error: 'Width must be greater than 0.' };
  const wastage = quantity(details.weftWastage);
  if (wastage === null) return { averagePick, wpm: null, error: 'Weft Wastage must be a non-negative percentage.' };
  const wpm = averagePick * denier * width * (1 + wastage / 100) / 9_000_000;
  if (!Number.isFinite(wpm)) return { averagePick, wpm: null, error: 'Calculated Weft weight is too large.' };
  return { averagePick, wpm, error: null };
}

function quantity(text: string): number | null {
  const trimmed = text.trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

export function calculateAveragePick(cardText: string, heightText: string): { value: number | null; error: string | null } {
  const card = quantity(cardText);
  if (card === null) return { value: null, error: 'Enter a non-negative Total Card.' };
  const height = quantity(heightText);
  if (height === null || height <= 0) return { value: null, error: 'Design Height must be greater than 0 inches.' };
  const value = card / height;
  return Number.isFinite(value) ? { value, error: null } : { value: null, error: 'Average Pick is too large.' };
}

type WeftDetails = { designHeight: string; width: string; weftWastage: string };

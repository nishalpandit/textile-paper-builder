import type { SavedSheet } from './sheet-types';

export type SharedHeading = { sourceId: string; text: string };
type HeadingDocument = { id: string; sheet: SavedSheet; headingMode?: 'shared' | 'custom' };

export function firstSharedHeading(documents: HeadingDocument[]): SharedHeading | undefined {
  const first = [...documents].reverse().find(document =>
    document.headingMode !== 'custom' && document.sheet.details.brand.trim());
  return first ? { sourceId: first.id, text: first.sheet.details.brand } : undefined;
}

export function applySharedHeading(sheet: SavedSheet, heading: SharedHeading): SavedSheet {
  return sheet.details.brand === heading.text ? sheet
    : { ...sheet, details: { ...sheet.details, brand: heading.text } };
}

/** Preserve existing filled headings and explicit per-paper edits, including clearing. */
export function inheritHeading<T extends HeadingDocument>(document: T, heading?: SharedHeading): T {
  if (!heading || document.headingMode === 'custom') return document;
  if (!document.headingMode && document.id !== heading.sourceId && document.sheet.details.brand.trim()) return document;
  const sheet = applySharedHeading(document.sheet, heading);
  return sheet === document.sheet && document.headingMode === 'shared' ? document
    : { ...document, sheet, headingMode: 'shared' };
}

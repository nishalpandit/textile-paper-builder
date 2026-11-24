import { normalizeYarnName, totalYarnRate, type LibraryYarn } from './yarn-library-store';
import type { SavedSheet, YarnRow } from './sheet-types';
import { calculateWeft } from './weft-calculations';

export function salesYarnCost(row: Pick<YarnRow, 'yarn' | 'denier'>, wpm: string | number | null, yarns: LibraryYarn[]) {
  const name = normalizeYarnName(row.yarn).toLowerCase();
  if (!name) return { value: null, reason: 'Select a yarn.' };
  const denier = row.denier.trim() ? Number(row.denier) : null;
  const matches = yarns.filter(yarn => normalizeYarnName(yarn.name).toLowerCase() === name && yarn.denier === denier);
  if (matches.length !== 1) return { value: null, reason: 'The Yarn Library needs a single match for this yarn name and Denier.' };
  const rate = totalYarnRate(matches[0]);
  if (rate === null) return { value: null, reason: 'Enter the Rate and GST for this yarn in the Yarn Library.' };
  if (wpm === null || (typeof wpm === 'string' && !wpm.trim())) return { value: null, reason: 'W. P/M is missing.' };
  const weight = typeof wpm === 'number' ? wpm : /^\d+(?:\.\d+)?$/.test(wpm.trim()) ? Number(wpm) : NaN;
  const cost = rate * weight;
  if (!Number.isFinite(weight) || weight < 0 || !Number.isFinite(cost)) return { value: null, reason: 'Enter a valid W. P/M.' };
  return { value: cost, reason: `₹${rate.toFixed(2)}/kg × ${weight} kg/m = ₹${cost.toFixed(2)}/m` };
}

export function salesPaperCost(sheet: SavedSheet, yarns: LibraryYarn[]) {
  const lines = [
    ...sheet.warpRows.map(row => ({ row, wpm: row.wpm })),
    ...Object.values(sheet.edgeRows).map(row => ({ row, wpm: row.wpm })),
    ...sheet.weftRows.map(row => ({ row, wpm: calculateWeft(row, sheet.details).wpm })),
  ].filter(({ row, wpm }) => [row.yarn, row.denier, row.card, row.rxp, wpm]
    .some(value => value !== null && value !== undefined && String(value).trim() !== ''));
  if (!lines.length) return { value: null, reason: 'Enter yarn and weight to calculate the cost.' };
  let paise = 0;
  for (const { row, wpm } of lines) {
    const cost = salesYarnCost(row, wpm, yarns);
    if (cost.value === null) return { value: null, reason: `Total cost is incomplete: ${cost.reason}` };
    // Sum the displayed two-decimal line costs so the total agrees with the COST column.
    paise += Math.round(Number(cost.value.toFixed(2)) * 100);
  }
  return { value: paise / 100, reason: 'Total Warp, Selvedge, Lino, and Weft costs (₹ per metre).' };
}

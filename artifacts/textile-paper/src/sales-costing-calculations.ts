import type { SavedSheet } from './sheet-types';
import type { LibraryYarn } from './yarn-library-store';
import { salesPaperCost } from './sales-yarn-cost';
import { calculateWeavingCharge, type SalesPickCharges } from './sales-pick-charges';
import { calculateFabricCost, calculateSalesMetreTotal, resolveFabricGst, resolvePickRate } from './sales-fabric-pricing';
import { calculateAveragePick } from './weft-calculations';

export type SalesPagePricing = {
  overrides: SalesPickCharges;
  gst: Record<string, string>;
  weftDefaults: Record<string, string>;
  gstWeftDefaults?: Record<string, string>;
  error?: string;
};

export function calculateSalesRate(sheet: SavedSheet, id: string, yarns: LibraryYarn[], page: SalesPagePricing,
  globalDefault: string | null, globalError = '', globalGstDefault: string | null = null, globalGstError = '') {
  if (page.error) return { value: null, reason: page.error };
  const yarn = salesPaperCost(sheet, yarns);
  if (yarn.value === null) return yarn;
  const needsGlobal = page.overrides[id] === undefined && page.weftDefaults[String(sheet.weftRows.length)] === undefined;
  if (needsGlobal && globalError) return { value: null, reason: globalError };
  const rate = resolvePickRate(id, sheet.weftRows.length, page.overrides, page.weftDefaults, globalDefault);
  // Use the same Total Card (including an explicit override) as the Sales paper,
  // never the manually overridden On Loom Pick.
  const totalCard = sheet.details.weftTotalCard ?? String(sheet.weftRows.reduce((sum, row) => {
    // Unused template rows do not contribute Card. Incomplete populated rows
    // have already been rejected by salesPaperCost above.
    if (!row.card.trim()) return sum;
    const pick = calculateAveragePick(row.card, sheet.details.designHeight);
    return pick.value === null ? NaN : sum + Number(row.card);
  }, 0));
  const pick = calculateAveragePick(totalCard, sheet.details.designHeight);
  const weaving = calculateWeavingCharge(rate, pick.value);
  if (weaving.value === null) return weaving;
  const scopedGst = page.gstWeftDefaults?.[String(sheet.weftRows.length)];
  if (page.gst[id] === undefined && scopedGst === undefined && globalGstError) return { value: null, reason: globalGstError };
  const fabric = calculateFabricCost(yarn.value, weaving.value, resolveFabricGst(page.gst[id], scopedGst, globalGstDefault));
  if (fabric.total !== null && !Number.isFinite(fabric.total)) return { value: null, reason: 'The fabric cost is too large. Check the rate and weight.' };
  return { value: fabric.total, reason: fabric.reason };
}

export function calculateSalesTotal(rate: number | null, metres: string) {
  if (rate === null) return { value: null, reason: 'Complete the cost per metre.' };
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(metres)) return { value: null, reason: 'Enter the length in metres to calculate the total cost.' };
  const value = calculateSalesMetreTotal(rate, metres);
  if (value === null) return { value: null, reason: 'The total cost is too large. Check the length entered.' };
  return { value, reason: `₹${rate.toFixed(2)}/m × ${metres} m` };
}

import { useEffect, useRef, useState } from 'react';
import { accountStorage as localStorage } from './account-storage';
import { calculateWeavingCharge, validPickCharge, type SalesPickCharges } from './sales-pick-charges';
import type { SavedSheet } from './sheet-types';
import type { LibraryYarn } from './yarn-library-store';
import { salesPaperCost } from './sales-yarn-cost';
import { calculateAveragePick } from './weft-calculations';

export const globalPickDefaultKey = 'loom-sales-global-pick-default-v1';
export const globalGstDefaultKey = 'loom-sales-global-gst-default-v1';
export const defaultFabricGst = '5';
// Only a never-entered value receives the default. Preserve explicit 0 and
// deliberate clearing so users can freely edit or remove their GST entry.
export const resolveFabricGst = (value: string | undefined, weftDefault?: string, globalDefault?: string | null): string =>
  value ?? weftDefault ?? globalDefault ?? defaultFabricGst;
type Pricing = { version: 1; gst: Record<string, string>; weftDefaults: Record<string, string>; gstWeftDefaults?: Record<string, string>; rpm?: Record<string, string> };
const emptyPricing = (): Pricing => ({ version: 1, gst: {}, weftDefaults: {} });
export const validFabricGst = (value: unknown): value is string => validPickCharge(value) && (value === '' || Number(value) <= 100);
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

export function parseFabricPricing(raw: string | null): Pricing {
  if (raw === null) return emptyPricing();
  const value: unknown = JSON.parse(raw);
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.gst) || !isRecord(value.weftDefaults)
    || Object.values(value.gst).some(rate => !validFabricGst(rate))
    || (value.rpm !== undefined && (!isRecord(value.rpm) || Object.values(value.rpm).some(rate => !validPickCharge(rate))))
    || (value.gstWeftDefaults !== undefined && (!isRecord(value.gstWeftDefaults) ||
      Object.entries(value.gstWeftDefaults).some(([count, rate]) => !/^(?:[1-9]|1[0-2])$/.test(count) || !validFabricGst(rate) || rate === '')))
    || Object.entries(value.weftDefaults).some(([count, rate]) => !/^(?:[1-9]|1[0-2])$/.test(count) || !validPickCharge(rate) || rate === '')) {
    throw new Error('Invalid Sales pricing');
  }
  return value as Pricing;
}

function parseGlobalDefault(raw: string | null): { rate: string | null } {
  if (raw === null) return { rate: null };
  const value: unknown = JSON.parse(raw);
  if (!isRecord(value) || (value.rate !== null && (!validPickCharge(value.rate) || value.rate === ''))) throw new Error('Invalid global Pick Rate');
  return { rate: value.rate as string | null };
}

function parseGlobalGstDefault(raw: string | null): { rate: string | null } {
  const parsed = parseGlobalDefault(raw);
  if (parsed.rate !== null && !validFabricGst(parsed.rate)) throw new Error('Invalid global GST');
  return parsed;
}

export function resolvePickRate(id: string, count: number, overrides: SalesPickCharges, weftDefaults: Record<string, string>, globalDefault: string | null) {
  return overrides[id] !== undefined ? overrides[id] : weftDefaults[String(count)] ?? globalDefault ?? '';
}

export function calculateFabricCost(yarnCost: number | null, weavingCost: number | null, gst: string | undefined) {
  if (yarnCost === null || weavingCost === null || !Number.isFinite(yarnCost) || !Number.isFinite(weavingCost) || yarnCost < 0 || weavingCost < 0) {
    return { subtotal: null, gstAmount: null, total: null, reason: 'Complete the yarn cost and Pick Charge.' };
  }
  // Match the two-decimal amounts shown on the paper.
  const subtotal = Number((Number(yarnCost.toFixed(2)) + Number(weavingCost.toFixed(2))).toFixed(2));
  if (!gst || !validFabricGst(gst)) return { subtotal, gstAmount: null, total: null, reason: 'Enter the fabric GST percentage. Use 0 if GST does not apply.' };
  const gstAmount = Number((subtotal * Number(gst) / 100).toFixed(2));
  return { subtotal, gstAmount, total: Number((subtotal + gstAmount).toFixed(2)), reason: `₹${subtotal.toFixed(2)} Fabric Cost + ${gst}% GST (₹${gstAmount.toFixed(2)})` };
}

/** Use exactly the same line costs, total Card and GST as the Sales paper. */
export function calculateSheetFabricCost(sheet: SavedSheet, yarns: LibraryYarn[], rate: string | undefined, gst: string | undefined) {
  const yarn = salesPaperCost(sheet, yarns);
  const cards = sheet.details.weftTotalCard ?? String(sheet.weftRows.reduce((sum, row) => sum + (Number(row.card) || 0), 0));
  const pick = calculateAveragePick(cards, sheet.details.designHeight);
  const weaving = calculateWeavingCharge(rate, pick.value);
  const result = calculateFabricCost(yarn.value, weaving.value, resolveFabricGst(gst));
  return { ...result, reason: yarn.value === null ? yarn.reason : weaving.value === null ? weaving.reason : result.reason };
}

export function calculateSalesMetreTotal(rate: number | null, metres: string): number | null {
  if (rate === null || !Number.isFinite(rate) || rate < 0 || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(metres)) return null;
  const quantity = Number(metres);
  const paise = Math.round(Math.round(rate * 100) * quantity);
  return Number.isFinite(quantity) && quantity >= 0 && Number.isSafeInteger(paise) ? paise / 100 : null;
}

function usePricingStore<T>(key: string, parse: (raw: string | null) => T, empty: () => T) {
  const [state, setState] = useState(() => {
    try { return { value: parse(localStorage.getItem(key)), error: '', blocked: false }; }
    catch { return { value: empty(), error: 'Could not open saved Sales data. Existing data was not changed.', blocked: true }; }
  });
  const pending = useRef<Array<(value: T) => T>>([]);
  useEffect(() => {
    const refresh = (event: StorageEvent) => {
      if ((event.key !== key && event.key !== null) || pending.current.length) return;
      try { setState({ value: parse(localStorage.getItem(key)), error: '', blocked: false }); }
      catch { setState(current => ({ ...current, error: 'Could not open updated Sales data. Existing data is safe.', blocked: true })); }
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [key, parse]);
  const update = (change: (value: T) => T) => {
    if (state.blocked) return false;
    pending.current.push(change);
    const value = change(state.value);
    try {
      const merged = pending.current.reduce((current, apply) => apply(current), parse(localStorage.getItem(key)));
      localStorage.setItem(key, JSON.stringify(merged));
      pending.current = [];
      setState({ value: merged, error: '', blocked: false });
      return true;
    } catch {
      setState({ value, error: 'Could not save this Sales entry. Keep this tab open; the entry is still here.', blocked: false });
      return false;
    }
  };
  return { ...state, update, reportError: (error: string) => setState(current => ({ ...current, error })) };
}

export function useSalesFabricPricing(key: string) {
  const page = usePricingStore(key, parseFabricPricing, emptyPricing);
  const global = usePricingStore(globalPickDefaultKey, parseGlobalDefault, () => ({ rate: null }));
  const globalGst = usePricingStore(globalGstDefaultKey, parseGlobalGstDefault, () => ({ rate: null }));
  const setGst = (id: string, value: string) => {
    if (!validFabricGst(value)) { page.reportError('Enter a GST percentage from 0 to 100.'); return; }
    page.update(current => ({ ...current, gst: { ...current.gst, [id]: value } }));
  };
  const setRpm = (id: string, value: string) => {
    if (!validPickCharge(value)) { page.reportError('Enter a valid, non-negative RPM.'); return; }
    page.update(current => ({ ...current, rpm: { ...current.rpm, [id]: value } }));
  };
  const setDefault = (scope: 'weft' | 'all', count: number, rate: string | null) => {
    if (rate !== null && (!validPickCharge(rate) || rate === '')) { page.reportError('Enter a Pick Rate before setting the default.'); return false; }
    if (scope === 'all') return global.update(() => ({ rate }));
    return page.update(current => {
      const weftDefaults = { ...current.weftDefaults };
      if (rate === null) delete weftDefaults[String(count)]; else weftDefaults[String(count)] = rate;
      return { ...current, weftDefaults };
    });
  };
  const setGstDefault = (scope: 'weft' | 'all', count: number, rate: string | null) => {
    if (rate !== null && (!validFabricGst(rate) || rate === '')) {
      page.reportError('Enter a GST percentage from 0 to 100 before setting the default.'); return false;
    }
    if (scope === 'all') return globalGst.update(() => ({ rate }));
    return page.update(current => {
      const gstWeftDefaults = { ...current.gstWeftDefaults };
      if (rate === null) delete gstWeftDefaults[String(count)]; else gstWeftDefaults[String(count)] = rate;
      return { ...current, gstWeftDefaults };
    });
  };
  return { gst: page.value.gst, rpm: page.value.rpm ?? {}, setRpm, weftDefaults: page.value.weftDefaults, globalDefault: global.value.rate,
    gstWeftDefaults: page.value.gstWeftDefaults ?? {}, globalGstDefault: globalGst.value.rate, globalGstBlocked: globalGst.blocked,
    pageBlocked: page.blocked, globalBlocked: global.blocked, error: [page.error, global.error, globalGst.error].filter(Boolean).join(' '),
    setGst, setDefault, setGstDefault };
}

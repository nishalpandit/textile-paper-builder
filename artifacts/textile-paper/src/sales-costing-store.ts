import { useEffect, useMemo, useRef, useState } from 'react';
import { accountStorage as localStorage } from './account-storage';
import { parsePaperArchive, type PaperDocument } from './paper-workspace';
import { workspaceStorageKeys } from './workspace-tabs';
import type { WorkspaceBeam } from './workspace-beams';
import type { SalesCostRow } from './SalesCostingView';
import type { LibraryYarn } from './yarn-library-store';
import { parsePickCharges } from './sales-pick-charges';
import { parseFabricPricing } from './sales-fabric-pricing';
import { calculateSalesRate, type SalesPagePricing } from './sales-costing-calculations';

type CostingPricing = {
  yarns: LibraryYarn[];
  currentPage: SalesPagePricing;
  globalDefault: string | null;
  globalError?: string;
  globalGstDefault?: string | null;
  globalGstError?: string;
  yarnError?: string | null;
  error?: string | null;
};

export const salesMetresKey = 'loom-sales-metres-v1';
const validMetres = (value: unknown): value is string =>
  typeof value === 'string' && /^\d*(?:\.\d*)?$/.test(value)
    && (value === '' || value === '.' || Number.isFinite(Number(value)));

export function parseSalesMetres(raw: string): Record<string, string> {
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid Sales metres');
  const data = value as Record<string, unknown>;
  if (data.version !== 1 || !data.metres || typeof data.metres !== 'object' || Array.isArray(data.metres)
    || !Object.values(data.metres).every(validMetres)) throw new Error('Invalid Sales metres');
  return data.metres as Record<string, string>;
}

function readSalesMetres() {
  try {
    const raw = localStorage.getItem(salesMetresKey);
    return { metres: raw ? parseSalesMetres(raw) : {}, error: null as string | null, blocked: false };
  } catch {
    return { metres: {} as Record<string, string>, error: 'Could not read the saved Sales lengths. Existing data was not changed.', blocked: true };
  }
}

/** Read Designer's canonical archives; never create a second set of papers for Sales. */
export function collectSalesRows(beams: WorkspaceBeam[], currentPageId: string, currentDocuments: PaperDocument[],
  metres: Record<string, string>, storage: Pick<Storage, 'getItem'> = localStorage, pricing?: CostingPricing) {
  const rows: SalesCostRow[] = [];
  const errors: string[] = [];
  for (const beam of beams) for (const page of beam.tabs) {
    try {
      const raw = page.id === currentPageId ? null : storage.getItem(workspaceStorageKeys(page.id).archive);
      const documents = page.id === currentPageId ? currentDocuments : raw ? parsePaperArchive(raw).documents : [];
      let pagePricing = pricing?.currentPage;
      if (pricing && page.id !== currentPageId) {
        try {
          const keys = workspaceStorageKeys(page.id);
          const saved = parseFabricPricing(storage.getItem(keys.salesFabricPricing));
          pagePricing = { ...saved, overrides: parsePickCharges(storage.getItem(keys.salesPickCharges)) };
        } catch {
          pagePricing = { overrides: {}, gst: {}, weftDefaults: {}, error: 'Could not read the Pick Rate / GST settings for this page.' };
          errors.push(`Could not read Sales pricing for ${beam.name} / ${page.name}.`);
        }
      }
      for (const document of documents) {
        const key = JSON.stringify([beam.id, page.id, document.id]);
        const rate = pricing && pagePricing
          ? pricing.yarnError ? { value: null, reason: 'Could not read the Yarn Library.' }
            : calculateSalesRate(document.sheet, document.id, pricing.yarns, pagePricing, pricing.globalDefault, pricing.globalError, pricing.globalGstDefault, pricing.globalGstError)
          : { value: null, reason: 'Cost information is not available.' };
        rows.push({
          key, designId: document.id, designNo: document.sheet.details.designNo.trim() || 'Untitled design',
          beamId: beam.id, beamName: beam.name, pageId: page.id, pageName: page.name,
          weftCount: document.sheet.weftRows.length, metres: metres[key] ?? '',
          rate: rate.value, rateReason: rate.reason,
        });
      }
    } catch {
      errors.push(`Could not read designs for ${beam.name} / ${page.name}.`);
    }
  }
  return { rows, error: errors.length ? errors.join(' ') : null };
}

export function useSalesCosting(beams: WorkspaceBeam[], currentPageId: string, documents: PaperDocument[], pricing: CostingPricing) {
  const [state, setState] = useState(readSalesMetres);
  const pendingMetres = useRef<Record<string, string>>({});
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = (event: StorageEvent) => {
      if (event.key === salesMetresKey || event.key === null) {
        const fresh = readSalesMetres();
        setState(current => ({ ...fresh, metres: { ...fresh.metres, ...pendingMetres.current },
          error: Object.keys(pendingMetres.current).length ? current.error : fresh.error }));
      }
      setRevision(value => value + 1);
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);
  const collected = useMemo(() => collectSalesRows(beams, currentPageId, documents, state.metres, localStorage, pricing),
    [beams, currentPageId, documents, state.metres, revision, pricing]);
  const onMetresChange = (key: string, value: string) => {
    if (!validMetres(value)) return;
    pendingMetres.current[key] = value;
    const metres = { ...state.metres, [key]: value };
    if (state.blocked) {
      setState({ ...state, metres });
      return;
    }
    try {
      // Merge freshly read values to avoid replacing another tab's recently saved quantities.
      const raw = localStorage.getItem(salesMetresKey);
      const merged = { ...(raw ? parseSalesMetres(raw) : {}), ...pendingMetres.current };
      localStorage.setItem(salesMetresKey, JSON.stringify({ version: 1, metres: merged }));
      pendingMetres.current = {};
      setState({ metres: merged, error: null, blocked: false });
    } catch {
      setState({ metres, error: 'Could not save the lengths in this browser. Keep this tab open; the values are still here.', blocked: false });
    }
  };
  return { rows: collected.rows, storageError: [state.error, collected.error, pricing.error].filter(Boolean).join(' ') || null, onMetresChange };
}

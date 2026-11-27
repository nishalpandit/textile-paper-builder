import { useEffect, useState } from 'react';
import { accountStorage as localStorage } from './account-storage';
import { yarnCatalogueMigrations, mergeDefaultYarns } from './default-yarns';
import { getCompanyYarns, getSharedYarnNames, isDesignerWorkspace } from './team-runtime';

export type YarnPricing = { rate: number | null; gstPercent: number | null; transportation?: number | null };
export type YarnAttributes = { filament?: string; tpm?: string; color?: string; shadeNo?: string; lotNo?: string };
export type YarnDetails = YarnPricing & YarnAttributes;
export type LibraryYarn = { id: string; name: string; denier: number | null } & YarnDetails;
export function validateYarnAttributes(attributes: YarnAttributes): string | null {
  for (const [key, label] of [['filament', 'Filament'], ['tpm', 'TPM'], ['color', 'Color'], ['shadeNo', 'Shade No.'], ['lotNo', 'Lot No.']] as const) {
    const value = attributes[key];
    if (value !== undefined && (typeof value !== 'string' || value.length > 100)) {
      return `${label} must be text with at most 100 characters.`;
    }
  }
  return null;
}
export function normalizeYarnAttributes(attributes: YarnAttributes): YarnAttributes {
  return Object.fromEntries((['filament', 'tpm', 'color', 'shadeNo', 'lotNo'] as const)
    .filter(key => attributes[key] !== undefined).map(key => [key, attributes[key]!.trim()]));
}
// Keep the existing key: older name-only entries are upgraded without deleting names.
export const yarnLibraryStorageKey = 'loom-yarn-library-v1';

export function validateDenier(denier: number | null): string | null {
  if (denier !== null && (!Number.isFinite(denier) || denier <= 0 || denier > 1_000_000_000 ||
      Math.abs(denier * 100 - Math.round(denier * 100)) > 0.0001)) {
    return 'Denier must be greater than 0 and at most 1,000,000,000, with up to 2 decimal places.';
  }
  return null;
}

export function parseDenier(text: string, required = false): number | null | string {
  if (!text.trim()) return required ? 'Enter a denier value.' : null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(text.trim())) return 'Enter a positive denier number with up to 2 decimal places.';
  const value = Number(text);
  return validateDenier(value) ?? value;
}

export function validateYarnPricing({ rate, gstPercent, transportation }: YarnPricing): string | null {
  if (transportation != null && (!Number.isFinite(transportation) || transportation < 0 || transportation > 1_000_000_000 ||
      Math.abs(transportation * 100 - Math.round(transportation * 100)) > 0.0001)) {
    return 'Transportation must be between 0 and 1,000,000,000 with at most 2 decimal places.';
  }
  if (rate !== null && (!Number.isFinite(rate) || rate < 0 || rate > 1_000_000_000 ||
      Math.abs(rate * 100 - Math.round(rate * 100)) > 0.0001)) {
    return 'Rate must be between 0 and 1,000,000,000 with at most 2 decimal places.';
  }
  if (gstPercent !== null && (!Number.isFinite(gstPercent) || gstPercent < 0 || gstPercent > 100 ||
      Math.abs(gstPercent * 100 - Math.round(gstPercent * 100)) > 0.0001)) {
    return 'GST must be between 0 and 100 with at most 2 decimal places.';
  }
  return null;
}

export function parseTransportation(text: string): number | null | string {
  if (!text.trim()) return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(text.trim())) return 'Enter non-negative Transportation with up to 2 decimal places.';
  const value = Number(text);
  return validateYarnPricing({ rate: null, gstPercent: null, transportation: value }) ?? value;
}

export function parseYarnPricing(rateText: string, gstText: string, transportationText?: string): YarnPricing | string {
  if (!rateText.trim() || !gstText.trim()) return 'Enter both Rate and GST (use 0 for no GST).';
  if (![rateText, gstText].every((value) => /^\d+(?:\.\d{1,2})?$/.test(value.trim()))) {
    return 'Use non-negative numbers with at most 2 decimal places for Rate and GST.';
  }
  const transportation = transportationText === undefined ? undefined : parseTransportation(transportationText);
  if (typeof transportation === 'string') return transportation;
  const pricing = { rate: Number(rateText), gstPercent: Number(gstText), ...(transportation === undefined ? {} : { transportation }) };
  return validateYarnPricing(pricing) ?? pricing;
}

export function totalYarnRate({ rate, gstPercent, transportation }: YarnPricing): number | null {
  if (rate === null || gstPercent === null || validateYarnPricing({ rate, gstPercent, transportation })) return null;
  return (Math.round(Math.round(rate * 100) * (10_000 + Math.round(gstPercent * 100)) / 10_000)
    + Math.round((transportation ?? 0) * 100)) / 100;
}

export function normalizeYarnName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function getYarnSuggestions(yarns: LibraryYarn[]) {
  const counts = new Map<string, number>();
  const used = new Set(yarns.map((yarn) => yarn.name.toLowerCase()));
  for (const yarn of yarns) {
    const key = yarn.name.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return yarns.map((yarn) => {
    let value = yarn.name;
    if ((counts.get(yarn.name.toLowerCase()) ?? 0) > 1) {
      const base = `${yarn.name} — Denier ${yarn.denier ?? 'not set'}`;
      value = base;
      let suffix = 2;
      while (used.has(value.toLowerCase())) value = `${base} (${suffix++})`;
      used.add(value.toLowerCase());
    }
    return { ...yarn, value };
  });
}
export function applyLibraryYarn<T extends { yarn: string; denier: string }>(
  row: T, name: string, yarns: LibraryYarn[],
): T {
  const normalized = normalizeYarnName(name).toLowerCase();
  const selected = getYarnSuggestions(yarns).find((yarn) => yarn.value.toLowerCase() === normalized);
  const matches = yarns.filter((yarn) => yarn.name.toLowerCase() === normalized);
  const match = selected ?? (matches.length === 1 ? matches[0]
    : matches.find((yarn) => yarn.denier !== null && String(yarn.denier) === row.denier.trim()));
  // Partial/custom typing keeps manual Denier. An exact library selection copies
  // Denier, clearing an old value when that library entry has no Denier yet.
  // Legacy name-only suggestions have no specification to copy. Preserve the
  // manual value in that fallback, but use saved Denier from the full company
  // catalogue for Designers just as for Admins.
  if (isDesignerWorkspace() && getCompanyYarns() === null) return { ...row, yarn: match?.name ?? name };
  return { ...row, yarn: match?.name ?? name, ...(match ? { denier: match.denier === null ? '' : String(match.denier) } : {}) };
}

export function formatYarnNameInput(name: string): string {
  // Preserve spaces while typing so the next word can still be entered.
  return name.toLowerCase()
    .replace(/(^|[^\p{L}\p{M}])(\p{L})/gu, (_match, separator: string, letter: string) =>
      `${separator}${letter.toUpperCase()}`,
    );
}

export function formatNewYarnName(name: string): string {
  return formatYarnNameInput(normalizeYarnName(name));
}

export const formatYarnName = formatNewYarnName;

export function validateYarnName(yarns: Pick<LibraryYarn, 'id' | 'name' | 'denier'>[], name: string, denier: number | null, excludeId?: string): string | null {
  const normalized = normalizeYarnName(name);
  if (!normalized) return 'Enter a yarn name.';
  if (yarns.some((yarn) => yarn.id !== excludeId && yarn.name.toLowerCase() === normalized.toLowerCase() && yarn.denier === denier)) {
    return 'This yarn name and Denier are already in the library.';
  }
  return null;
}

export function parseYarnLibrary(value: string | null): LibraryYarn[] {
  if (value === null) return [];
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed)) throw new Error('Invalid yarn library.');
  const ids = new Set<string>();
  const names = new Set<string>();
  return parsed.map((item: unknown) => {
    if (!item || typeof item !== 'object' || !('id' in item) || !('name' in item) ||
        typeof item.id !== 'string' || !item.id || typeof item.name !== 'string') {
      throw new Error('Invalid yarn library entry.');
    }
    const name = formatYarnName(item.name);
    if (!name || ids.has(item.id)) {
      throw new Error('Invalid yarn library entry.');
    }
    ids.add(item.id);
    // Missing prices mean "not set", not a free yarn or an assumed tax rate.
    // Main-app libraries used text fields and "gst"; accept that entire
    // schema without overwriting storage until a user successfully saves.
    const legacyTextDetails = 'gst' in item && !('gstPercent' in item);
    const storedNumber = (value: unknown): unknown => {
      if (value === undefined) return null;
      if (!legacyTextDetails || typeof value !== 'string') return value;
      const text = value.trim();
      if (!text) return null;
      return /^\d+(?:\.\d{1,2})?$/.test(text) ? Number(text) : value;
    };
    const rate = storedNumber('rate' in item ? item.rate : undefined);
    const gstPercent = storedNumber('gstPercent' in item ? item.gstPercent : 'gst' in item ? item.gst : undefined);
    const denier = storedNumber('denier' in item ? item.denier : undefined);
    const transportation = 'transportation' in item ? item.transportation : undefined;
    const attributes = Object.fromEntries((['filament', 'tpm', 'color', 'shadeNo', 'lotNo'] as const)
      .filter(key => key in item).map(key => [key, (item as Record<string, unknown>)[key]])) as YarnAttributes;
    const attributeError = validateYarnAttributes(attributes);
    if (attributeError) throw new Error(attributeError);
    if (transportation !== undefined && transportation !== null && typeof transportation !== 'number') throw new Error('Invalid transportation.');
    if ((denier !== null && typeof denier !== 'number') || validateDenier(denier as number | null)) {
      throw new Error('Invalid yarn denier.');
    }
    const identity = JSON.stringify([name.toLowerCase(), denier]);
    if (names.has(identity)) throw new Error('Duplicate yarn name and Denier.');
    names.add(identity);
    if ((rate !== null && typeof rate !== 'number') ||
        (gstPercent !== null && typeof gstPercent !== 'number') ||
        validateYarnPricing({ rate: rate as number | null, gstPercent: gstPercent as number | null, transportation: transportation as number | null | undefined })) {
      throw new Error('Invalid yarn pricing.');
    }
    return { id: item.id, name, denier: denier as number | null, rate: rate as number | null, gstPercent: gstPercent as number | null,
      ...(transportation === undefined ? {} : { transportation: transportation as number | null }),
      ...normalizeYarnAttributes(attributes) };
  });
}

export function loadLibrary(storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): { yarns: LibraryYarn[]; storageError: string | null } {
  const company = storage === localStorage ? getCompanyYarns() : null;
  if (company) return { yarns: company, storageError: null };
  if (isDesignerWorkspace() && storage === localStorage) {
    return { yarns: getSharedYarnNames().map((name, index) => ({
      id: `shared-name-${index}`, name, denier: null, rate: null, gstPercent: null, transportation: null,
    })), storageError: null };
  }
  let yarns: LibraryYarn[] = [];
  try {
    yarns = parseYarnLibrary(storage.getItem(yarnLibraryStorageKey));
    for (const migration of yarnCatalogueMigrations) {
      if (storage.getItem(migration.key) === '1') continue;
      const merged = mergeDefaultYarns(yarns, migration.yarns());
      storage.setItem(yarnLibraryStorageKey, JSON.stringify(merged));
      yarns = merged;
      // A separate one-time marker keeps deleted/reset yarns from reappearing.
      // If writing the marker fails, the merge is safe to retry without duplicates.
      storage.setItem(migration.key, '1');
    }
    return { yarns, storageError: null };
  } catch {
    return { yarns, storageError: 'Could not read or save the Yarn Library. Existing data was not deleted. Check browser storage and reopen the page.' };
  }
}

export function useYarnLibrary() {
  const [library, setLibrary] = useState(loadLibrary);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === yarnLibraryStorageKey || event.key === null) setLibrary(loadLibrary());
    };
    window.addEventListener('storage', onStorage);
    const onNames = () => setLibrary(loadLibrary());
    window.addEventListener('team-yarns-updated', onNames);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('team-yarns-updated', onNames);
    };
  }, []);

  const commit = (yarns: LibraryYarn[]): string | null => {
    if (getCompanyYarns()) return 'Save changes in the company Yarn Library.';
    if (isDesignerWorkspace()) return 'Only the studio admin can change shared yarn names from their own library.';
    // Do not overwrite an unreadable saved library with an empty or partial one.
    if (library.storageError) return library.storageError;
    try {
      const formatted = yarns.map((yarn) => ({ ...yarn, name: formatYarnName(yarn.name) }));
      localStorage.setItem(yarnLibraryStorageKey, JSON.stringify(formatted));
      setLibrary({ yarns: formatted, storageError: null });
      return null;
    } catch {
      const error = 'Changes could not be saved. Free some browser storage or enable storage, then reload and try again.';
      setLibrary((current) => ({ ...current, storageError: error }));
      return error;
    }
  };

  const addYarn = (name: string, pricing: YarnDetails, denier: number | null): string | null => {
    const error = validateYarnName(library.yarns, name, denier) ?? validateYarnPricing(pricing) ?? validateDenier(denier) ?? validateYarnAttributes(pricing);
    if (error) return error;
    if (denier === null) return 'Enter a denier value.';
    return commit([...library.yarns, { id: crypto.randomUUID(), name: formatNewYarnName(name), denier, ...pricing, ...normalizeYarnAttributes(pricing) }]);
  };

  const updateYarn = (id: string, name: string, pricing: YarnDetails, denier?: number | null): string | null => {
    const existing = library.yarns.find((yarn) => yarn.id === id);
    if (!existing) return 'This yarn is no longer in the library.';
    const nextDenier = denier === undefined ? existing.denier : denier;
    const error = validateYarnName(library.yarns, name, nextDenier, id) ?? validateYarnPricing(pricing) ?? validateDenier(nextDenier) ?? validateYarnAttributes(pricing);
    if (error) return error;
    return commit(library.yarns.map((yarn) => yarn.id === id
      ? { ...yarn, name: formatYarnName(name), ...pricing, ...normalizeYarnAttributes(pricing), denier: denier === undefined ? yarn.denier : denier } : yarn));
  };

  const deleteYarn = (id: string): string | null => {
    return commit(library.yarns.filter((yarn) => yarn.id !== id));
  };

  // Also normalize a pre-existing React state retained through a hot reload.
  const yarns = library.yarns.map((yarn) => ({ ...yarn, name: formatYarnName(yarn.name) }));
  const resetLibrary = () => commit([]);
  return { ...library, yarns, addYarn, updateYarn, deleteYarn, resetLibrary };
}

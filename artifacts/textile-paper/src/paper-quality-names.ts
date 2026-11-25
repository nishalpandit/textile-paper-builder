import { accountStorage as localStorage } from './account-storage';
export type PaperQualityNames = Record<number, string>;
type NameStorage = Pick<Storage, 'getItem' | 'setItem'>;
export const paperQualityNamesKey = 'loom-paper-quality-names-v1';

export function matchingQualityNames(names: PaperQualityNames): PaperQualityNames {
  return Object.fromEntries(Array.from({ length: 12 }, (_, i) => {
    const count = i + 1;
    return [count, names[count] ?? `M${count}`];
  }));
}

function validNames(value: unknown): PaperQualityNames {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([key, name]) =>
    /^(?:[1-9]|1[0-2])$/.test(key) && typeof name === 'string'));
}

export function readPaperQualityNames(storage?: NameStorage, key = paperQualityNamesKey): { names: PaperQualityNames; error: string | null } {
  try {
    const saved = (storage ?? localStorage).getItem(key);
    return { names: validNames(saved ? JSON.parse(saved) : null), error: null };
  } catch {
    return { names: {}, error: 'Saved quality names could not be read in this browser.' };
  }
}

export function savePaperQualityNames(names: PaperQualityNames, storage?: NameStorage, key = paperQualityNamesKey): string | null {
  try {
    (storage ?? localStorage).setItem(key, JSON.stringify(validNames(names)));
    return null;
  } catch {
    return 'Quality names could not be saved in this browser. Please try again.';
  }
}

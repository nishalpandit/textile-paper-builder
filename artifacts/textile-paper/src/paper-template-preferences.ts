import { accountStorage as localStorage } from './account-storage';
// Start the newly requested all-selected default once; later choices stay saved.
export const paperChoicesKey = 'loom-paper-choices-v2';
const allPaperChoices = () => Array.from({ length: 12 }, (_, i) => i + 1);
type PreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function normalizePaperChoices(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= 12))].sort((a, b) => a - b);
}

export function readPaperChoices(storage?: PreferenceStorage, key = paperChoicesKey): number[] {
  try {
    const source = storage ?? localStorage;
    const choices = normalizePaperChoices(JSON.parse(source.getItem(key) ?? 'null'));
    if (choices.length) return choices;
    return allPaperChoices();
  } catch {
    return allPaperChoices();
  }
}

export function savePaperChoices(choices: number[], storage?: PreferenceStorage, key = paperChoicesKey): string | null {
  const normalized = normalizePaperChoices(choices);
  if (!normalized.length) return 'Select at least one paper.';
  try {
    (storage ?? localStorage).setItem(key, JSON.stringify(normalized));
    return null;
  } catch {
    return 'Your choice could not be saved in this browser. Please try again.';
  }
}

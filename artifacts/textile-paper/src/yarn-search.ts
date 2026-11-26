import type { LibraryYarn, YarnAttributes } from './yarn-library-store';

const normalize = (text: string) => text.normalize('NFKC').toLocaleLowerCase().trim().replace(/\s+/g, ' ');
const words = (text: string): string[] => normalize(text).match(/[\p{L}\p{N}]+/gu) ?? [];

// Restricted Damerau-Levenshtein also catches swapped adjacent letters.
export function spellingDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, () => Array<number>(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) rows[i][0] = i;
  for (let j = 0; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1,
      rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
      rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

const closeWord = (a: string, b: string) => {
  // Technical numbers and short abbreviations must not be "corrected".
  if (a.length < 3 || b.length < 3 || /\d/.test(a + b)) return false;
  const limit = Math.min(a.length, b.length) >= 7 ? 2 : 1;
  if (Math.abs(a.length - b.length) > limit) return false;
  return spellingDistance(a.slice(0, 100), b.slice(0, 100)) <= limit;
};
type Searchable = Pick<LibraryYarn, 'name' | 'denier' | 'filament' | 'tpm' | 'color' | 'shadeNo' | 'lotNo'> & { value?: string };
export function rankYarns<T extends Searchable>(yarns: T[], query: string): { yarn: T; approximate: boolean }[] {
  const tokens = words(query);
  return yarns.map((yarn, index) => {
    const haystack = words([yarn.name, yarn.denier, yarn.filament, yarn.tpm, yarn.color, yarn.shadeNo, yarn.lotNo, yarn.value].filter(v => v != null).join(' '));
    let score = 0;
    for (const token of tokens) {
      if (haystack.some(word => word.includes(token))) continue;
      if (haystack.some(word => closeWord(token, word))) score++;
      else return null;
    }
    return { yarn, approximate: score > 0, score, index };
  }).filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => a.score - b.score || a.index - b.index);
}

export function similarLibraryYarns(yarns: LibraryYarn[], name: string, denier: number | null, attrs: YarnAttributes, excludeId?: string) {
  const input = words(name);
  if (!input.length) return [];
  return yarns.filter(yarn => {
    if (yarn.id === excludeId || (denier !== null && yarn.denier !== null && denier !== yarn.denier)) return false;
    for (const key of ['filament', 'tpm'] as const) {
      const a = normalize(attrs[key] ?? ''), b = normalize(yarn[key] ?? '');
      if (a && b && a !== b) return false;
    }
    const existing = words(yarn.name);
    return existing.length === input.length && input.every((word, i) => word === existing[i] || closeWord(word, existing[i]));
  }).slice(0, 5);
}

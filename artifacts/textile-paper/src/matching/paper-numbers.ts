import { accountStorage } from '../account-storage';
import { parseWorkspaceBeams } from '../workspace-beams';
import { workspaceStorageKeys } from '../workspace-tabs';
import { parsePaperArchive } from '../paper-workspace';
import { matchingBeamsKey } from './paper-workspace-storage';

export const matchingNumbersKey = 'loom-matching-paper-numbers-v1';
type NumberStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Reserve before creating a paper: deleted papers and failed saves never reuse a number. */
export function nextMatchingPaperNumber(count: number, storage: NumberStorage = accountStorage): string {
  if (!Number.isInteger(count) || count < 1 || count > 12) throw new Error('Invalid Matching quality.');
  const raw = storage.getItem(matchingNumbersKey);
  const state = raw === null ? { version: 1, counters: {} } : JSON.parse(raw);
  if (!state || state.version !== 1 || !state.counters || typeof state.counters !== 'object' || Array.isArray(state.counters)
    || Object.entries(state.counters).some(([key, value]) => !/^(?:[1-9]|1[0-2])$/.test(key)
      || !Number.isSafeInteger(value) || Number(value) < 0)) {
    throw new Error('Saved Matching numbers could not be read. Existing papers were kept.');
  }
  let highest = state.counters[count] ?? 0;
  const beamsRaw = storage.getItem(matchingBeamsKey);
  const pageIds = new Set(['matching-main']);
  if (beamsRaw !== null) {
    for (const beam of parseWorkspaceBeams(beamsRaw).beams) {
      for (const tab of beam.tabs) {
        if (!tab.id.startsWith('matching-')) throw new Error('Matching pages could not be read safely.');
        pageIds.add(tab.id);
      }
    }
  }
  // Include edited/existing numbers from every local Matching Beam and Page,
  // never a Designer archive. A title/quality rename does not reset this series.
  const pattern = new RegExp(`^M${count}-(\\d+)$`, 'i');
  for (const id of pageIds) {
    const archive = storage.getItem(workspaceStorageKeys(id).archive);
    if (archive === null) continue;
    for (const document of parsePaperArchive(archive).documents) {
      const match = pattern.exec(document.sheet.details.designNo.trim());
      if (match) highest = Math.max(highest, Number(match[1]));
    }
  }
  if (!Number.isSafeInteger(highest + 1)) throw new Error('Matching number limit reached.');
  const next = highest + 1;
  storage.setItem(matchingNumbersKey, JSON.stringify({
    version: 1, counters: { ...state.counters, [count]: next },
  }));
  return `M${count}-${next}`;
}

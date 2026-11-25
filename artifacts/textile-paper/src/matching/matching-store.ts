import { useState } from 'react';
import { accountStorage } from '../account-storage';

export const matchingStorageKey = 'loom-matching-center-v1';
export type MatchingRow = {
  id: string; yarnId: string; yarnName: string; denier: string;
  color: string; shadeNo: string; lotNo: string;
};
export type MatchingChart = {
  id: string; matchingNo: string; name: string; weftCount: number;
  rows: MatchingRow[]; createdAt: string; updatedAt: string;
};
type MatchingArchive = { version: 1; charts: MatchingChart[] };
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;
const text = (value: unknown, max: number, required = false): value is string =>
  typeof value === 'string' && value.length <= max && (!required || !!value.trim());
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

export function validateMatchingChart(value: unknown): string | null {
  if (!object(value) || !text(value.id, 100, true)) return 'Invalid matching chart.';
  if (!text(value.matchingNo, 80, true)) return 'Enter a Matching No. with up to 80 characters.';
  if (!text(value.name, 200)) return 'Matching name must have at most 200 characters.';
  if (!Number.isInteger(value.weftCount) || Number(value.weftCount) < 1 || Number(value.weftCount) > 12) return 'Choose 1 to 12 Weft.';
  if (!Array.isArray(value.rows) || value.rows.length !== value.weftCount) return 'The chart must have exactly one row per Weft.';
  const ids = new Set<string>();
  for (const row of value.rows) {
    if (!object(row) || !text(row.id, 100, true) || ids.has(row.id)) return 'Invalid matching row.';
    ids.add(row.id);
    if (!text(row.yarnId, 100, true) || !text(row.yarnName, 200, true)) return 'Select a library yarn for every Weft row.';
    if (!['denier', 'color', 'shadeNo', 'lotNo'].every(key => text(row[key], 100))) return 'Invalid yarn details in the matching chart.';
  }
  if (![value.createdAt, value.updatedAt].every(stamp => typeof stamp === 'string' && Number.isFinite(Date.parse(stamp)))) return 'Invalid matching date.';
  return null;
}

export function parseMatchingArchive(raw: string | null): MatchingArchive {
  if (raw === null) return { version: 1, charts: [] };
  const value: unknown = JSON.parse(raw);
  if (!object(value) || value.version !== 1 || !Array.isArray(value.charts)) throw new Error('Invalid matching archive.');
  const ids = new Set<string>(), numbers = new Set<string>();
  for (const chart of value.charts) {
    const error = validateMatchingChart(chart);
    if (error) throw new Error(error);
    const entry = chart as MatchingChart;
    const number = entry.matchingNo.trim().toLowerCase();
    if (ids.has(entry.id) || numbers.has(number)) throw new Error('Duplicate matching number or chart.');
    ids.add(entry.id); numbers.add(number);
  }
  return value as MatchingArchive;
}

export function createMatchingChart(count: number, charts: MatchingChart[]): MatchingChart {
  if (!Number.isInteger(count) || count < 1 || count > 12) throw new Error('Choose 1 to 12 Weft.');
  const used = new Set(charts.map(chart => chart.matchingNo.trim().toLowerCase()));
  const highest = charts.reduce((max, chart) => /^\d{1,9}$/.test(chart.matchingNo.trim())
    ? Math.max(max, Number(chart.matchingNo.trim())) : max, 0);
  let number = highest + 1;
  while (used.has(String(number))) number++;
  const stamp = new Date().toISOString();
  return {
    id: crypto.randomUUID(), matchingNo: String(number), name: '', weftCount: count,
    rows: Array.from({ length: count }, () => ({
      id: crypto.randomUUID(), yarnId: '', yarnName: '', denier: '', color: '', shadeNo: '', lotNo: '',
    })),
    createdAt: stamp, updatedAt: stamp,
  };
}

export function commitMatchingArchive(storage: StoragePort, expectedRaw: string | null, charts: MatchingChart[]): string {
  if (storage.getItem(matchingStorageKey) !== expectedRaw) {
    throw new Error('Matching charts changed in another window. Your draft is kept here. Reload before saving.');
  }
  const raw = JSON.stringify({ version: 1, charts });
  parseMatchingArchive(raw);
  storage.setItem(matchingStorageKey, raw);
  return raw;
}

export function useMatchingStore() {
  const [state, setState] = useState(() => {
    try {
      const raw = accountStorage.getItem(matchingStorageKey);
      return { ...parseMatchingArchive(raw), raw, error: null as string | null, blocked: false };
    } catch {
      return { version: 1, charts: [] as MatchingChart[], raw: null, blocked: true,
        error: 'Saved matching charts could not be read. Nothing was deleted. Reopen the workspace or restore your backup.' };
    }
  });
  function commit(charts: MatchingChart[]) {
    if (state.blocked) return state.error;
    try {
      const raw = commitMatchingArchive(accountStorage, state.raw, charts);
      setState({ version: 1, charts, raw, error: null, blocked: false });
      return null;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Matching charts could not be saved.';
      setState(previous => ({ ...previous, error: `${message} Your existing charts have not been overwritten.` }));
      return message;
    }
  }
  return {
    charts: state.charts, error: state.error,
    save: (chart: MatchingChart): string | null => {
      const error = validateMatchingChart(chart);
      if (error) return error;
      if (state.charts.some(item => item.id !== chart.id && item.matchingNo.trim().toLowerCase() === chart.matchingNo.trim().toLowerCase())) {
        return 'This Matching No. is already in use. Enter a different number.';
      }
      const existing = state.charts.find(item => item.id === chart.id);
      const saved = { ...chart, matchingNo: chart.matchingNo.trim(), name: chart.name.trim(),
        createdAt: existing?.createdAt ?? chart.createdAt };
      return commit(existing ? state.charts.map(item => item.id === chart.id ? saved : item) : [saved, ...state.charts]);
    },
    remove: (id: string): string | null => commit(state.charts.filter(chart => chart.id !== id)),
  };
}

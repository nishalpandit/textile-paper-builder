import { useCallback, useEffect, useState } from 'react';
import { accountStorage as localStorage } from './account-storage';
import { paperChoicesKey } from './paper-template-preferences';
import { paperQualityNamesKey } from './paper-quality-names';
import { legacySheetKey, paperArchiveKey, parsePaperArchive } from './paper-workspace';

export const workspaceTabColors = [
  { id: 'blue', label: 'Blue', value: '#4b75ce' },
  { id: 'violet', label: 'Violet', value: '#7555c8' },
  { id: 'teal', label: 'Teal', value: '#178d8a' },
  { id: 'green', label: 'Green', value: '#4b8d58' },
  { id: 'amber', label: 'Amber', value: '#c27a22' },
  { id: 'rose', label: 'Rose', value: '#c25770' },
] as const;
export type WorkspaceTabColor = typeof workspaceTabColors[number]['id'] | `#${string}`;
export function normalizeWorkspaceTabColor(color: unknown): WorkspaceTabColor | null {
  if (typeof color !== 'string') return null;
  if (workspaceTabColors.some(option => option.id === color)) return color as WorkspaceTabColor;
  const hex = color.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(hex)) return hex as WorkspaceTabColor;
  if (/^#[0-9a-f]{3}$/.test(hex)) return `#${[...hex.slice(1)].map(char => char + char).join('')}`;
  return null;
}

export function workspaceTabColorValue(color?: string): string {
  const normalized = normalizeWorkspaceTabColor(color) ?? 'blue';
  return workspaceTabColors.find(option => option.id === normalized)?.value ?? normalized;
}
export type WorkspaceTab = { id: string; name: string; color?: WorkspaceTabColor };
export type WorkspaceTabsState = { tabs: WorkspaceTab[]; activeTabId: string };

export const workspaceTabsStorageKey = 'loom-workspace-tabs-v1';
export const defaultWorkspaceTabId = 'main';
const defaultState: WorkspaceTabsState = {
  tabs: [{ id: defaultWorkspaceTabId, name: 'Page 1' }],
  activeTabId: defaultWorkspaceTabId,
};
type TabStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export type WorkspaceStorageKeys = {
  archive: string;
  legacySheet: string;
  qualityNames: string;
  paperChoices: string;
  salesPickCharges: string;
  salesFabricPricing: string;
};

export function workspaceStorageKeys(tabId: string): WorkspaceStorageKeys {
  const suffix = tabId === defaultWorkspaceTabId ? '' : `:${tabId}`;
  const scope = tabId.startsWith('matching-') ? 'loom-matching:' : '';
  return {
    archive: `${scope}${paperArchiveKey}${suffix}`,
    legacySheet: `${scope}${legacySheetKey}${suffix}`,
    qualityNames: `${scope}${paperQualityNamesKey}${suffix}`,
    paperChoices: `${scope}${paperChoicesKey}${suffix}`,
    salesPickCharges: `${scope}loom-sales-pick-charges-v1${suffix}`,
    salesFabricPricing: `${scope}loom-sales-fabric-pricing-v1${suffix}`,
  };
}

export function parseWorkspaceTabs(raw: string): WorkspaceTabsState {
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid page tabs');
  const value = parsed as Record<string, unknown>;
  if (value.version !== 1 || !Array.isArray(value.tabs) || !value.tabs.length
    || typeof value.activeTabId !== 'string') throw new Error('Invalid page tabs');
  const ids = new Set<string>();
  const tabs = value.tabs.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Invalid page tab');
    const tab = item as Record<string, unknown>;
    if (typeof tab.id !== 'string' || !tab.id || ids.has(tab.id)
      || typeof tab.name !== 'string' || !tab.name.trim() || tab.name.length > 48
      || (tab.color !== undefined && !normalizeWorkspaceTabColor(tab.color))) {
      throw new Error('Invalid page tab');
    }
    ids.add(tab.id);
    return {
      id: tab.id,
      name: tab.name,
      ...(typeof tab.color === 'string' ? { color: normalizeWorkspaceTabColor(tab.color)! } : {}),
    };
  });
  if (!ids.has(value.activeTabId)) throw new Error('Missing active page tab');
  return { tabs, activeTabId: value.activeTabId };
}

export function readWorkspaceTabs(storage?: TabStorage) {
  try {
    const source = storage ?? (typeof localStorage === 'undefined' ? null : localStorage);
    if (!source) return { state: defaultState, error: null as string | null, blocked: true };
    const raw = source.getItem(workspaceTabsStorageKey);
    return { state: raw ? parseWorkspaceTabs(raw) : defaultState, error: null as string | null, blocked: false };
  } catch {
    return {
      state: defaultState,
      error: 'Saved page tabs could not be read. Existing page sets have not been changed.',
      blocked: true,
    };
  }
}

export function saveWorkspaceTabs(state: WorkspaceTabsState, storage?: TabStorage) {
  try {
    const source = storage ?? (typeof localStorage === 'undefined' ? null : localStorage);
    if (!source) return 'Page tabs could not be saved in this browser.';
    source.setItem(workspaceTabsStorageKey, JSON.stringify({ version: 1, ...state }));
    return null;
  } catch {
    return 'Page tabs could not be saved in this browser.';
  }
}

export function addWorkspaceTab(state: WorkspaceTabsState, id: string): WorkspaceTabsState {
  if (!id || state.tabs.some(tab => tab.id === id)) return state;
  let number = state.tabs.length + 1;
  while (state.tabs.some(tab => tab.name === `Page ${number}`)) number += 1;
  const tab = { id, name: `Page ${number}`, color: 'blue' as const };
  return { tabs: [...state.tabs, tab], activeTabId: id };
}

export function selectWorkspaceTab(state: WorkspaceTabsState, id: string): WorkspaceTabsState {
  return state.tabs.some(tab => tab.id === id) ? { ...state, activeTabId: id } : state;
}

export function renameWorkspaceTab(state: WorkspaceTabsState, id: string, name: string): WorkspaceTabsState {
  const cleanedName = name.trim().slice(0, 48);
  if (!cleanedName || !state.tabs.some(tab => tab.id === id)) return state;
  return { ...state, tabs: state.tabs.map(tab => tab.id === id ? { ...tab, name: cleanedName } : tab) };
}

export function setWorkspaceTabColor(state: WorkspaceTabsState, id: string, color: string): WorkspaceTabsState {
  const normalized = normalizeWorkspaceTabColor(color);
  if (!normalized || !state.tabs.some(tab => tab.id === id)) return state;
  return { ...state, tabs: state.tabs.map(tab => tab.id === id ? { ...tab, color: normalized } : tab) };
}

export function removeWorkspaceTab(state: WorkspaceTabsState, id: string): WorkspaceTabsState {
  if (state.tabs.length <= 1 || !state.tabs.some(tab => tab.id === id)) return state;
  const index = state.tabs.findIndex(tab => tab.id === id);
  const tabs = state.tabs.filter(tab => tab.id !== id);
  const activeTabId = state.activeTabId === id
    ? tabs[Math.min(index, tabs.length - 1)].id
    : state.activeTabId;
  return { tabs, activeTabId };
}

export function readWorkspaceTabFileOwners(tabId: string, storage?: Pick<TabStorage, 'getItem'>) {
  try {
    const source = storage ?? (typeof localStorage === 'undefined' ? null : localStorage);
    if (!source) return { records: [], error: 'Browser storage is unavailable. The tab was kept.' };
    const raw = source.getItem(workspaceStorageKeys(tabId).archive);
    if (!raw) return { records: [], error: null as string | null };
    const archive = parsePaperArchive(raw);
    return {
      records: archive.documents.map(document => ({
        paperId: document.id,
        ownerIds: document.designFileOwners ?? [],
      })),
      error: null as string | null,
    };
  } catch {
    return { records: [], error: 'Saved papers could not be read. The tab and its files were kept.' };
  }
}

export function clearWorkspaceTabStorage(tabId: string, storage?: TabStorage): string | null {
  let source: TabStorage | null = null;
  let savedValues: Array<[string, string | null]> = [];
  const keys = Object.values(workspaceStorageKeys(tabId));
  try {
    source = storage ?? (typeof localStorage === 'undefined' ? null : localStorage);
    if (!source) return 'Browser storage could not be cleared. The tab and papers were kept.';
    savedValues = keys.map(key => [key, source!.getItem(key)]);
    keys.forEach(key => source!.removeItem(key));
    return null;
  } catch {
    if (source) {
      for (const [key, value] of savedValues) {
        try {
          if (value === null) source.removeItem(key);
          else source.setItem(key, value);
        } catch { /* Best-effort restoration; the caller keeps the tab visible. */ }
      }
    }
    return 'Browser storage could not be cleared. The tab and papers were kept.';
  }
}

export function useWorkspaceTabs() {
  const [boot] = useState(() => readWorkspaceTabs());
  const [state, setState] = useState(boot.state);
  const [storageError, setStorageError] = useState<string | null>(boot.error);

  useEffect(() => {
    if (boot.blocked) return;
    setStorageError(saveWorkspaceTabs(state));
  }, [state, boot.blocked]);

  const addTab = useCallback(() => {
    const id = crypto.randomUUID();
    setState(current => addWorkspaceTab(current, id));
  }, []);
  const selectTab = useCallback((id: string) => setState(current => selectWorkspaceTab(current, id)), []);
  const renameTab = useCallback((id: string, name: string) =>
    setState(current => renameWorkspaceTab(current, id, name)), []);
  const setTabColor = useCallback((id: string, color: string) =>
    setState(current => setWorkspaceTabColor(current, id, color)), []);
  const removeTab = useCallback((id: string) => setState(current => removeWorkspaceTab(current, id)), []);

  return { tabs: state.tabs, activeTabId: state.activeTabId, storageError, addTab, selectTab, renameTab, setTabColor, removeTab };
}

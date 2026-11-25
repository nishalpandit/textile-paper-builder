import { useCallback, useEffect, useRef, useState } from 'react';
import { accountStorage as localStorage } from './account-storage';
import { hydrationEvent } from './sync-hydration';
import {
  addWorkspaceTab, parseWorkspaceTabs, readWorkspaceTabs, removeWorkspaceTab,
  renameWorkspaceTab, selectWorkspaceTab, setWorkspaceTabColor,
  normalizeWorkspaceTabColor, workspaceStorageKeys, type WorkspaceTabColor, type WorkspaceTabsState,
} from './workspace-tabs';

export type WorkspaceBeam = WorkspaceTabsState & { id: string; name: string; color?: WorkspaceTabColor };
export type WorkspaceBeamsState = { beams: WorkspaceBeam[]; activeBeamId: string };
type BeamStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export const workspaceBeamsStorageKey = 'loom-workspace-beams-v1';
export const defaultWorkspaceBeamId = 'beam-main';

function wrapLegacyTabs(tabs: WorkspaceTabsState): WorkspaceBeamsState {
  return {
    beams: [{ id: defaultWorkspaceBeamId, name: 'Beam 1', ...tabs }],
    activeBeamId: defaultWorkspaceBeamId,
  };
}

export function parseWorkspaceBeams(raw: string): WorkspaceBeamsState {
  const value = JSON.parse(raw);
  if (!value || typeof value !== 'object' || value.version !== 1
    || !Array.isArray(value.beams) || !value.beams.length
    || typeof value.activeBeamId !== 'string') throw new Error('Invalid beams');
  const beamIds = new Set<string>();
  const tabIds = new Set<string>();
  const beams: WorkspaceBeam[] = value.beams.map((beam: unknown) => {
    if (!beam || typeof beam !== 'object' || Array.isArray(beam)) throw new Error('Invalid beam');
    const item = beam as Record<string, unknown>;
    if (typeof item.id !== 'string' || !item.id || beamIds.has(item.id)
      || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 48
      || (item.color !== undefined && !normalizeWorkspaceTabColor(item.color))) {
      throw new Error('Invalid beam');
    }
    beamIds.add(item.id);
    const tabs = parseWorkspaceTabs(JSON.stringify({ version: 1, tabs: item.tabs, activeTabId: item.activeTabId }));
    for (const tab of tabs.tabs) {
      if (tabIds.has(tab.id)) throw new Error('A page set cannot belong to two beams');
      tabIds.add(tab.id);
    }
    return { id: item.id, name: item.name, ...tabs,
      ...(item.color !== undefined ? { color: normalizeWorkspaceTabColor(item.color)! } : {}) };
  });
  if (!beamIds.has(value.activeBeamId)) throw new Error('Missing active beam');
  return { beams, activeBeamId: value.activeBeamId };
}

export function readWorkspaceBeams(storage?: BeamStorage) {
  const legacy = readWorkspaceTabs(storage);
  const fallback = wrapLegacyTabs(legacy.state);
  try {
    const source = storage ?? (typeof localStorage === 'undefined' ? null : localStorage);
    if (!source) return { state: fallback, error: legacy.error, blocked: true };
    const raw = source.getItem(workspaceBeamsStorageKey);
    if (raw) return { state: parseWorkspaceBeams(raw), error: null as string | null, blocked: false };
    // Keep every legacy tab ID and storage key: paper archives and uploaded-file links stay untouched.
    return { state: fallback, error: legacy.error, blocked: legacy.blocked };
  } catch {
    return {
      state: fallback,
      error: 'Saved beams could not be read. Existing beams and paper sets have not been changed.',
      blocked: true,
    };
  }
}

export function saveWorkspaceBeams(state: WorkspaceBeamsState, storage?: BeamStorage): string | null {
  try {
    const source = storage ?? (typeof localStorage === 'undefined' ? null : localStorage);
    if (!source) return 'Beams and page tabs could not be saved in this browser.';
    source.setItem(workspaceBeamsStorageKey, JSON.stringify({ version: 1, ...state }));
    return null;
  } catch {
    return 'Beams and page tabs could not be saved in this browser.';
  }
}

export function addWorkspaceBeam(state: WorkspaceBeamsState, id: string, firstTabId: string): WorkspaceBeamsState {
  if (!id || !firstTabId || state.beams.some(beam => beam.id === id || beam.tabs.some(tab => tab.id === firstTabId))) return state;
  let number = state.beams.length + 1;
  while (state.beams.some(beam => beam.name === `Beam ${number}`)) number += 1;
  const beam: WorkspaceBeam = {
    id, name: `Beam ${number}`, tabs: [{ id: firstTabId, name: 'Page 1', color: 'blue' }], activeTabId: firstTabId,
  };
  return { beams: [...state.beams, beam], activeBeamId: id };
}

export function selectWorkspaceBeam(state: WorkspaceBeamsState, id: string): WorkspaceBeamsState {
  return state.beams.some(beam => beam.id === id) ? { ...state, activeBeamId: id } : state;
}

export function renameWorkspaceBeam(state: WorkspaceBeamsState, id: string, name: string): WorkspaceBeamsState {
  const clean = name.trim().slice(0, 48);
  if (!clean || !state.beams.some(beam => beam.id === id)) return state;
  return { ...state, beams: state.beams.map(beam => beam.id === id ? { ...beam, name: clean } : beam) };
}

export function setWorkspaceBeamColor(state: WorkspaceBeamsState, id: string, color: string): WorkspaceBeamsState {
  const normalized = normalizeWorkspaceTabColor(color);
  if (!normalized || !state.beams.some(beam => beam.id === id)) return state;
  return { ...state, beams: state.beams.map(beam => beam.id === id ? { ...beam, color: normalized } : beam) };
}

export function removeWorkspaceBeam(state: WorkspaceBeamsState, id: string): WorkspaceBeamsState {
  const index = state.beams.findIndex(beam => beam.id === id);
  if (state.beams.length <= 1 || index < 0) return state;
  const beams = state.beams.filter(beam => beam.id !== id);
  return { beams, activeBeamId: state.activeBeamId === id
    ? beams[Math.min(index, beams.length - 1)].id : state.activeBeamId };
}

// Commit all local page removals and hierarchy metadata together; restore snapshots on failure.
export function commitWorkspaceBeamRemoval(state: WorkspaceBeamsState, id: string, storage?: BeamStorage) {
  const next = removeWorkspaceBeam(state, id);
  if (next === state) return { state, error: 'Keep at least one beam. No data was removed.' };
  const beam = state.beams.find(item => item.id === id)!;
  let source: BeamStorage | null = null;
  let snapshots: Array<[string, string | null]> = [];
  try {
    source = storage ?? (typeof localStorage === 'undefined' ? null : localStorage);
    if (!source) throw new Error('Browser storage is unavailable.');
    const keys = beam.tabs.flatMap(tab => Object.values(workspaceStorageKeys(tab.id)));
    snapshots = [...keys, workspaceBeamsStorageKey].map(key => [key, source!.getItem(key)]);
    keys.forEach(key => source!.removeItem(key));
    const error = saveWorkspaceBeams(next, source);
    if (error) throw new Error(error);
    return { state: next, error: null as string | null };
  } catch {
    let restored = true;
    for (const [key, value] of snapshots) {
      try {
        if (value === null) source!.removeItem(key);
        else source!.setItem(key, value);
      } catch { restored = false; }
    }
    return { state, error: restored
      ? 'Browser storage could not be updated. The beam and its papers were kept.'
      : 'Browser storage failed and some saved data could not be restored. Keep this tab open and free browser storage before retrying.' };
  }
}

export function updateWorkspaceBeamTabs(
  state: WorkspaceBeamsState, beamId: string, update: (tabs: WorkspaceTabsState) => WorkspaceTabsState,
): WorkspaceBeamsState {
  const beam = state.beams.find(item => item.id === beamId);
  if (!beam) return state;
  const next = update(beam);
  if (next === beam) return state;
  return { ...state, beams: state.beams.map(item => item.id === beamId
    ? { ...item, tabs: next.tabs, activeTabId: next.activeTabId } : item) };
}

function updateTabOwner(
  state: WorkspaceBeamsState, tabId: string, update: (tabs: WorkspaceTabsState) => WorkspaceTabsState,
) {
  const owner = state.beams.find(beam => beam.tabs.some(tab => tab.id === tabId));
  return owner ? updateWorkspaceBeamTabs(state, owner.id, update) : state;
}

export function useWorkspaceBeams(options: { storage?: BeamStorage; tabIdPrefix?: string } = {}) {
  const { storage, tabIdPrefix = '' } = options;
  const [boot] = useState(() => readWorkspaceBeams(storage));
  const [state, setState] = useState(boot.state);
  const stateRef = useRef(state);
  stateRef.current = state;
  const [storageError, setStorageError] = useState<string | null>(boot.error);
  useEffect(() => {
    const hydrate = (event: Event) => {
      if ((event as CustomEvent).detail !== (tabIdPrefix ? 'matching' : 'papers')) return;
      const latest = readWorkspaceBeams(storage);
      if (latest.blocked) { setStorageError(latest.error); return; }
      setState(current => ({
        ...latest.state,
        activeBeamId: latest.state.beams.some(beam => beam.id === current.activeBeamId) ? current.activeBeamId : latest.state.activeBeamId,
        beams: latest.state.beams.map(beam => {
          const previous = current.beams.find(old => old.id === beam.id);
          return previous && beam.tabs.some(tab => tab.id === previous.activeTabId) ? { ...beam, activeTabId: previous.activeTabId } : beam;
        }),
      }));
    };
    window.addEventListener(hydrationEvent, hydrate);
    return () => window.removeEventListener(hydrationEvent, hydrate);
  }, [storage, tabIdPrefix]);
  useEffect(() => {
    if (!boot.blocked) setStorageError(saveWorkspaceBeams(state, storage));
  }, [state, boot.blocked, storage]);

  const addBeam = useCallback(() => {
    const id = crypto.randomUUID();
    const tabId = `${tabIdPrefix}${crypto.randomUUID()}`;
    setState(current => addWorkspaceBeam(current, id, tabId));
    return id;
  }, [tabIdPrefix]);
  const selectBeam = useCallback((id: string) => setState(current => selectWorkspaceBeam(current, id)), []);
  const renameBeam = useCallback((id: string, name: string) =>
    setState(current => renameWorkspaceBeam(current, id, name)), []);
  const setBeamColor = useCallback((id: string, color: string) =>
    setState(current => setWorkspaceBeamColor(current, id, color)), []);
  const removeBeam = useCallback((id: string): string | null => {
    if (boot.blocked) return 'Saved beams could not be read. The beam was kept.';
    const result = commitWorkspaceBeamRemoval(stateRef.current, id, storage);
    if (result.error) setStorageError(result.error);
    else { stateRef.current = result.state; setState(result.state); }
    return result.error;
  }, [boot.blocked, storage]);
  const addTab = useCallback(() => {
    const id = `${tabIdPrefix}${crypto.randomUUID()}`;
    setState(current => updateWorkspaceBeamTabs(current, current.activeBeamId, tabs => addWorkspaceTab(tabs, id)));
  }, [tabIdPrefix]);
  const selectTab = useCallback((id: string) => setState(current =>
    updateTabOwner(current, id, tabs => selectWorkspaceTab(tabs, id))), []);
  const renameTab = useCallback((id: string, name: string) => setState(current =>
    updateTabOwner(current, id, tabs => renameWorkspaceTab(tabs, id, name))), []);
  const setTabColor = useCallback((id: string, color: string) => setState(current =>
    updateTabOwner(current, id, tabs => setWorkspaceTabColor(tabs, id, color))), []);
  const removeTab = useCallback((id: string) => setState(current =>
    updateTabOwner(current, id, tabs => removeWorkspaceTab(tabs, id))), []);
  const activeBeam = state.beams.find(beam => beam.id === state.activeBeamId)!;
  return {
    beams: state.beams, activeBeamId: state.activeBeamId, activeBeamName: activeBeam.name,
    tabs: activeBeam.tabs, activeTabId: activeBeam.activeTabId, storageError,
    addBeam, selectBeam, renameBeam, setBeamColor, removeBeam,
    addTab, selectTab, renameTab, setTabColor, removeTab,
  };
}

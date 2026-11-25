import { accountStorage } from '../account-storage';
import { parseWorkspaceBeams, workspaceBeamsStorageKey } from '../workspace-beams';
import { workspaceTabsStorageKey } from '../workspace-tabs';

export const matchingBeamsKey = 'loom-matching-workspace-beams-v1';
const initialTabs = JSON.stringify({
  version: 1, tabs: [{ id: 'matching-main', name: 'Page 1' }], activeTabId: 'matching-main',
});

function validateScope(raw: string) {
  const state = parseWorkspaceBeams(raw);
  if (state.beams.some(beam => beam.tabs.some(tab => !tab.id.startsWith('matching-')))) {
    throw new Error('Matching pages must be separate from Designer pages.');
  }
}

// Reuse the same Beam/Page engine, without importing or adopting Designer data.
export function createMatchingPaperStorage(source: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {
  const keyFor = (key: string) => {
    if (key === workspaceBeamsStorageKey) return matchingBeamsKey;
    if (!key.startsWith('loom-matching:')) throw new Error('Designer storage is not part of Matching Center.');
    return key;
  };
  return {
    getItem(key: string) {
      if (key === workspaceTabsStorageKey) return initialTabs;
      const raw = source.getItem(keyFor(key));
      if (key === workspaceBeamsStorageKey && raw !== null) validateScope(raw);
      return raw;
    },
    setItem(key: string, value: string) {
      if (key === workspaceBeamsStorageKey) validateScope(value);
      source.setItem(keyFor(key), value);
    },
    removeItem(key: string) { source.removeItem(keyFor(key)); },
  };
}

export const matchingPaperOptions = {
  storage: createMatchingPaperStorage(accountStorage), tabIdPrefix: 'matching-',
};

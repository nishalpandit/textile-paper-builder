// Only editor modules import this adapter. Clerk retains its original browser
// storage. Native desktop windows use separate Chromium partitions per account.
let activePrefix = "";
const choicesKey = "textile-main-account-workspaces-v1";
type Choices = { legacyOwner?: string; accounts: Record<string, "legacy" | "private"> };
const nativeStorage = () => globalThis.localStorage;

function choices(): Choices {
  const raw = nativeStorage().getItem(choicesKey);
  if (!raw) return { accounts: {} };
  const saved = JSON.parse(raw) as Choices;
  if (!saved || !saved.accounts || typeof saved.accounts !== "object") {
    throw new Error("Saved account-workspace settings could not be read. Your existing papers were not changed.");
  }
  return saved;
}

export function getAccountWorkspaceChoice(userId: string) {
  const saved = choices();
  const selected = saved.accounts[userId];
  if (selected === "legacy" && saved.legacyOwner !== userId) {
    throw new Error("This local workspace belongs to a different account.");
  }
  return selected ?? null;
}

export function canClaimLegacyWorkspace() {
  const saved = choices();
  if (saved.legacyOwner) return false;
  for (let i = 0; i < nativeStorage().length; i++) {
    const key = nativeStorage().key(i);
    if (key?.startsWith("loom-") || key?.startsWith("textile-paper-")) return true;
  }
  return false;
}

export function prepareAccountWorkspaceChoice(userId: string) {
  const existing = getAccountWorkspaceChoice(userId);
  if (existing) return existing;
  // An empty browser has no local work to claim. Initialize its private
  // account-scoped storage so login can open and hydrate the online workspace.
  if (!canClaimLegacyWorkspace()) {
    selectAccountWorkspace(userId, "private");
    return "private" as const;
  }
  return null;
}

export function selectAccountWorkspace(userId: string, mode: "legacy" | "private") {
  const saved = choices();
  if (mode === "legacy" && saved.legacyOwner && saved.legacyOwner !== userId) {
    throw new Error("The old workspace is already connected to another account.");
  }
  if (mode === "legacy") saved.legacyOwner = userId;
  saved.accounts[userId] = mode;
  // No paper keys or file bytes are copied, overwritten, or removed.
  nativeStorage().setItem(choicesKey, JSON.stringify(saved));
}

export function activateAccountWorkspace(userId: string) {
  const choice = getAccountWorkspaceChoice(userId);
  if (!choice) throw new Error("Choose a local workspace before opening the editor.");
  activePrefix = choice === "legacy" ? "" : `textile-account:${userId}:`;
}

export function useNativeWorkspace() { activePrefix = ""; }

// A pending request must never switch to another account's storage after logout.
export function bindAccountStorage() {
  const prefix = activePrefix;
  const keys = () => Array.from({ length: nativeStorage().length }, (_, i) => nativeStorage().key(i))
    .filter((key): key is string => key !== null && (prefix ? key.startsWith(prefix) : key.startsWith("loom-") || key.startsWith("textile-paper-")))
    .map(key => prefix ? key.slice(prefix.length) : key);
  return {
    scope: prefix || "legacy",
    isCurrent: () => activePrefix === prefix,
    getItem: (key: string) => nativeStorage().getItem(`${prefix}${key}`),
    setItem: (key: string, value: string) => nativeStorage().setItem(`${prefix}${key}`, value),
    removeItem: (key: string) => nativeStorage().removeItem(`${prefix}${key}`),
    keys,
  };
}

export function readAccountWorkspaceValue(userId: string, key: string) {
  const choice = getAccountWorkspaceChoice(userId);
  if (!choice) return null;
  return nativeStorage().getItem(`${choice === "legacy" ? "" : `textile-account:${userId}:`}${key}`);
}

export const accountStorage: Storage = {
  getItem: key => nativeStorage().getItem(`${activePrefix}${key}`),
  setItem: (key, value) => {
    const previous = nativeStorage().getItem(`${activePrefix}${key}`);
    nativeStorage().setItem(`${activePrefix}${key}`, value);
    if (previous !== value && typeof window !== "undefined") window.dispatchEvent(new CustomEvent("textile-workspace-saved", { detail: { key, scope: activePrefix || "legacy" } }));
  },
  removeItem: key => {
    const previous = nativeStorage().getItem(`${activePrefix}${key}`);
    nativeStorage().removeItem(`${activePrefix}${key}`);
    if (previous !== null && typeof window !== "undefined") window.dispatchEvent(new CustomEvent("textile-workspace-saved", { detail: { key, scope: activePrefix || "legacy" } }));
  },
  clear: () => {
    // Never let an editor reset clear auth credentials or another account.
    const keys: string[] = [];
    for (let i = 0; i < accountStorage.length; i++) {
      const key = accountStorage.key(i);
      if (key !== null) keys.push(key);
    }
    keys.forEach(key => accountStorage.removeItem(key));
  },
  key: index => {
    const keys: string[] = [];
    for (let i = 0; i < nativeStorage().length; i++) {
      const raw = nativeStorage().key(i);
      if (raw === null) continue;
      if (activePrefix ? raw.startsWith(activePrefix) : raw.startsWith("loom-") || raw.startsWith("textile-paper-")) {
        keys.push(activePrefix ? raw.slice(activePrefix.length) : raw);
      }
    }
    return keys[index] ?? null;
  },
  get length() {
    let count = 0;
    while (accountStorage.key(count) !== null) count++;
    return count;
  },
};

if (typeof window !== "undefined") {
  window.addEventListener("storage", event => {
    if (activePrefix && event.key?.startsWith(activePrefix)) {
      window.dispatchEvent(new StorageEvent("storage", {
        key: event.key.slice(activePrefix.length), newValue: event.newValue,
        oldValue: event.oldValue, url: event.url,
      }));
    }
  });
}

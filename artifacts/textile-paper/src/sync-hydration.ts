import { accountStorage, bindAccountStorage } from "./account-storage";
export type SyncedWorkspace = "papers" | "matching" | "costing";
export const hydrationEvent = "textile-workspace-hydrated";
export function notifyWorkspaceHydrated(moduleId: SyncedWorkspace) {
  window.dispatchEvent(new CustomEvent(hydrationEvent, { detail: moduleId }));
  // Costing hooks already support per-key hydration without replacing the
  // entire editor or closing unrelated profile, yarn or machine forms.
  for (const key of bindAccountStorage().keys()) {
    if (key && (key.startsWith("loom-sales-") || (moduleId === "matching" && key.startsWith("loom-matching:loom-sales-")))) {
      window.dispatchEvent(new StorageEvent("storage", { key, newValue: accountStorage.getItem(key) }));
    }
  }
}

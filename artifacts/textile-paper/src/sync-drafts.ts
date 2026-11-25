const drafts = new Set<string>();
export function setSyncDraftOpen(moduleId: string, open: boolean) {
  if (open) drafts.add(moduleId); else drafts.delete(moduleId);
}
export function canReceiveModule(moduleId: string) {
  if (drafts.has(moduleId)) return false;
  if (moduleId === "papers" && drafts.size) return false;
  if (moduleId === "yarn-library" && drafts.has("yarn-editor")) return false;
  if (typeof document === "undefined") return true;
  if ([...document.querySelectorAll('[role="dialog"],[role="alertdialog"]')].some(node => !node.closest(".workspace-connection-panel"))) return false;
  const active = document.activeElement;
  if (!active?.matches("input,textarea,select,[contenteditable='true']")) return true;
  // An empty add-yarn field is not a draft. Nonempty and edit drafts remain
  // protected by the registry and this synchronous DOM check while typing.
  return moduleId === "yarn-library" && !(
    (active as HTMLInputElement).value?.trim() || (active as HTMLElement).isContentEditable
  );
}

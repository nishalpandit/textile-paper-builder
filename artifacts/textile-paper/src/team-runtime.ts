import type { TeamIdentity } from "@workspace/api-client-react";
import type { LibraryYarn } from "./yarn-library-store";

export type TeamContext = TeamIdentity;
let current: TeamContext | null = null;
let names: string[] = [];
const companyLibraries = new Map<string, LibraryYarn[]>();
export function setCompanyYarns(ownerId: string, yarns: LibraryYarn[]) {
  if (JSON.stringify(companyLibraries.get(ownerId)) === JSON.stringify(yarns)) return;
  companyLibraries.set(ownerId, yarns);
  window.dispatchEvent(new Event("team-yarns-updated"));
}
export function getCompanyYarns() {
  return current ? companyLibraries.get(current.ownerId) ?? null : null;
}
export function setTeamContext(context: TeamContext | null) { current = context; names = []; }
export function getTeamContext() { return current; }
// Role, not workspace ID: an admin viewing a designer's workspace is still an admin.
export function canAccessUserAdmin() { return current === null || current.role === "admin"; }
export function assignedWorkspaceSection() {
  return current?.role === "matching_manager" ? "matching" as const :
    current?.role === "loom_manager" ? "loom-shed" as const : "designer" as const;
}
export function canAccessWorkspaceSection(section: string) {
  return canAccessUserAdmin() || section === assignedWorkspaceSection();
}
export function teamHeaders(context: TeamContext) { return { "X-Textile-Team": context.ownerId }; }
export function isDesignerWorkspace() { return !!current && current.workspaceId !== "main"; }
export function getSharedYarnNames() { return names; }
export function setSharedYarnNames(value: string[], notify = true) {
  names = value;
  if (notify) window.dispatchEvent(new Event("team-yarns-updated"));
}

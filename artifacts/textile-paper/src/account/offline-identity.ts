import type { TeamIdentity } from "@workspace/api-client-react";

const cacheKey = "textile-offline-team-identity-v1";
export type OfflineTeamIdentity = TeamIdentity & { email?: string };
const roles = new Set(["admin", "designer", "yarn_manager", "matching_manager", "loom_manager"]);

function valid(value: Partial<OfflineTeamIdentity>): value is OfflineTeamIdentity {
  if (!roles.has(value.role ?? "") || typeof value.id !== "string" || !value.id
    || typeof value.ownerId !== "string" || !value.ownerId
    || typeof value.workspaceId !== "string" || !value.workspaceId
    || typeof value.name !== "string" || !value.name) return false;
  if (value.role === "admin") return value.id === value.ownerId && value.workspaceId === "main";
  if (value.role === "designer") return value.workspaceId === value.id;
  const expectedWorkspace = value.role === "matching_manager" ? "matching"
    : value.role === "loom_manager" ? "loom-shed" : "yarn-library";
  return value.workspaceId === expectedWorkspace;
}

export function saveOfflineTeamIdentity(value: OfflineTeamIdentity) {
  try {
    if (!valid(value)) return;
    localStorage.setItem(cacheKey, JSON.stringify(value));
  } catch {
    // Caching is a convenience for local offline access, never an account grant.
  }
}

export function readOfflineTeamIdentity(): OfflineTeamIdentity | null {
  try {
    const value = JSON.parse(localStorage.getItem(cacheKey) ?? "null") as Partial<OfflineTeamIdentity> | null;
    return value && valid(value) ? value : null;
  } catch {
    return null;
  }
}

export function clearOfflineTeamIdentity() {
  try { localStorage.removeItem(cacheKey); } catch { /* Local papers are kept. */ }
}

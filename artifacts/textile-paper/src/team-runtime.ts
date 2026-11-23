import type { TeamIdentity } from "@workspace/api-client-react";

export type TeamContext = TeamIdentity;
let current: TeamContext | null = null;
let names: string[] = [];
export function setTeamContext(context: TeamContext | null) { current = context; names = []; }
export function getTeamContext() { return current; }
export function teamHeaders(context: TeamContext) { return { "X-Textile-Team": context.ownerId }; }
export function isDesignerWorkspace() { return !!current && current.workspaceId !== "main"; }
export function getSharedYarnNames() { return names; }
export function setSharedYarnNames(value: string[]) {
  names = value;
  window.dispatchEvent(new Event("team-yarns-updated"));
}

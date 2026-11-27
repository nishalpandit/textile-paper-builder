import type { StaffWorkspaceRole, TeamIdentity } from "@workspace/api-client-react";

export const staffWorkspaceLabels: Record<StaffWorkspaceRole, string> = {
  yarn_manager: "Yarn Manager",
  matching_manager: "Matching Center",
  loom_manager: "Loom Shed",
};
export const accountRoleLabels: Record<TeamIdentity["role"], string> = {
  admin: "Admin", designer: "Designer", ...staffWorkspaceLabels,
};
export const roleSignInPaths: Record<TeamIdentity["role"], string> = {
  admin: "/sign-in", designer: "/designer-sign-in", yarn_manager: "/yarn-manager-sign-in",
  matching_manager: "/matching-sign-in", loom_manager: "/loom-sign-in",
};

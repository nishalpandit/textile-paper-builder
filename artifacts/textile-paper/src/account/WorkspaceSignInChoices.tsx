import { useLocation } from "wouter";
import type { TeamIdentity } from "@workspace/api-client-react";
import { accountRoleLabels, roleSignInPaths } from "./workspace-roles";
import "./workspace-sign-in.css";

export default function WorkspaceSignInChoices({ selected, disabled = false }: { selected: TeamIdentity["role"]; disabled?: boolean }) {
  const [, navigate] = useLocation();
  return <fieldset className="workspace-sign-in-choices" disabled={disabled}>
    <legend className="workspace-sign-in-legend">Choose your workspace</legend>
    {(Object.keys(roleSignInPaths) as TeamIdentity["role"][]).map(role =>
      <label key={role} className="workspace-sign-in-option">
        <input type="radio" name="sign-in-workspace" value={role} checked={selected === role}
          onChange={() => navigate(roleSignInPaths[role])} data-testid={`sign-in-role-${role}`} />
        <span>{accountRoleLabels[role]}</span>
      </label>)}
  </fieldset>;
}

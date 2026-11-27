import { Link } from "wouter";
import type { TeamIdentity } from "@workspace/api-client-react";
import { accountRoleLabels, roleSignInPaths } from "./workspace-roles";
import "./workspace-sign-in.css";

export default function WorkspaceSignInChoices({ selected }: { selected: TeamIdentity["role"] }) {
  return <nav className="workspace-sign-in-choices" aria-label="Choose your workspace">
    {(Object.keys(roleSignInPaths) as TeamIdentity["role"][]).map(role =>
      <Link key={role} href={roleSignInPaths[role]} aria-current={selected === role ? "page" : undefined}
        data-testid={`sign-in-role-${role}`}><span aria-hidden="true">{selected === role ? "●" : "○"}</span> {accountRoleLabels[role]}</Link>)}
  </nav>;
}

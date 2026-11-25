import { canAccessUserAdmin } from './team-runtime';

export default function WorkspaceNavigation({ activeSection, onDesigner, onAdmin }: {
  activeSection: 'designer' | 'sales'; onDesigner: () => void; onAdmin: () => void;
}) {
  const adminAllowed = canAccessUserAdmin();
  return <nav aria-label="Main navigation">
    <button type="button" className="sidebar-option"
      aria-current={!adminAllowed || activeSection === 'designer' ? 'page' : undefined}
      onClick={onDesigner} data-testid="nav-designer">Designer</button>
    {adminAllowed && <button type="button" className="sidebar-option"
      aria-current={activeSection === 'sales' ? 'page' : undefined}
      onClick={onAdmin} data-testid="nav-sales">User Admin</button>}
  </nav>;
}

import { canAccessUserAdmin, getTeamContext } from './team-runtime';

export default function WorkspaceNavigation({ activeSection, onDesigner, onAdmin, onYarn, onMatching, onLoomShed }: {
  activeSection: 'designer' | 'yarn' | 'sales' | 'matching' | 'loom-shed'; onDesigner: () => void; onAdmin: () => void; onYarn: () => void; onMatching?: () => void; onLoomShed?: () => void;
}) {
  const adminAllowed = canAccessUserAdmin();
  const manager = getTeamContext()?.role === 'yarn_manager';
  return <nav aria-label="Main navigation">
    {!manager && <button type="button" className="sidebar-option"
      aria-current={!adminAllowed || activeSection === 'designer' ? 'page' : undefined}
      onClick={onDesigner} data-testid="nav-designer">Designer</button>}
    {(adminAllowed || manager) && <button type="button" className="sidebar-option"
      aria-current={activeSection === 'yarn' || manager ? 'page' : undefined}
      onClick={onYarn} data-testid="nav-yarn-library">Yarn Library</button>}
    {adminAllowed && onMatching && <button type="button" className="sidebar-option"
      aria-current={activeSection === 'matching' ? 'page' : undefined}
      onClick={onMatching} data-testid="nav-matching-center">Matching Center</button>}
    {adminAllowed && onLoomShed && <button type="button" className="sidebar-option"
      aria-current={activeSection === 'loom-shed' ? 'page' : undefined}
      onClick={onLoomShed} data-testid="nav-loom-shed">Loom Shed</button>}
    {adminAllowed && <button type="button" className="sidebar-option"
      aria-current={activeSection === 'sales' ? 'page' : undefined}
      onClick={onAdmin} data-testid="nav-sales">User Admin</button>}
  </nav>;
}

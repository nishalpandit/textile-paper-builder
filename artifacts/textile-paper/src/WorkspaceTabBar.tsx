import { useState, type CSSProperties, type KeyboardEvent } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './components/ui/dropdown-menu';
import { workspaceTabColorValue, type WorkspaceTab } from './workspace-tabs';
import TabColorOptions from './TabColorOptions';

type Props = {
  tabs: WorkspaceTab[];
  activeTabId: string;
  storageError: string | null;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRename: (id: string, name: string) => void;
  onColorChange: (id: string, color: string) => void;
  onDelete: (id: string) => Promise<string | null>;
  pendingTabIds: string[];
};

export default function WorkspaceTabBar({
  tabs, activeTabId, storageError, onSelect, onAdd, onRename, onColorChange, onDelete, pendingTabIds,
}: Props) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceTab | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const renamingTab = tabs.find(tab => tab.id === renamingId);

  const beginRename = (tab: WorkspaceTab) => {
    setDraftName(tab.name);
    setRenamingId(tab.id);
  };
  const finishRename = () => {
    if (!renamingTab) return;
    onRename(renamingTab.id, draftName);
    setRenamingId(null);
  };
  const handleRenameKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      finishRename();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setRenamingId(null);
    }
  };
  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const error = await onDelete(deleteTarget.id);
      if (error) setDeleteError(error);
      else setDeleteTarget(null);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'The page set was kept. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  return <header className="workspace-tab-bar no-print" id="beam-page-tabs">
    <div className="workspace-tab-list" role="tablist" aria-label="Paper sets">
      {tabs.map(tab => {
        const tabColor = workspaceTabColorValue(tab.color);
        return <div
          className={`workspace-tab${tab.id === activeTabId ? ' is-active' : ''}`}
          key={tab.id}
          style={{ '--workspace-tab-color': tabColor } as CSSProperties}
        >
        {renamingId === tab.id ? (
          <input
            className="workspace-tab-name-input"
            aria-label={`Rename ${tab.name}`}
            value={draftName}
            maxLength={48}
            autoFocus
            onChange={event => setDraftName(event.currentTarget.value)}
            onBlur={finishRename}
            onKeyDown={handleRenameKey}
          />
        ) : <>
          <button
            type="button"
            className="workspace-tab-select"
            role="tab"
            aria-selected={tab.id === activeTabId}
            aria-controls="active-workspace-content"
            onClick={() => onSelect(tab.id)}
            onDoubleClick={() => beginRename(tab)}
            title={`${tab.name} — double-click to rename`}
            data-testid={`workspace-tab-${tab.id}`}
          >{tab.name}</button>
          <button
            type="button"
            className="workspace-tab-rename"
            aria-label={`Rename ${tab.name}`}
            title="Rename page set"
            onClick={() => beginRename(tab)}
          ><Pencil size={13} /></button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="workspace-tab-menu-trigger"
                aria-label={`More options for ${tab.name}`}
                title="Page set options"
                data-testid={`workspace-tab-menu-${tab.id}`}
              ><MoreHorizontal size={16} /></button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="workspace-tab-menu" align="start" sideOffset={5}>
              <TabColorOptions value={tab.color} onChange={color => onColorChange(tab.id, color)} />
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => beginRename(tab)}>
                <Pencil size={14} aria-hidden="true" /> Rename tab
              </DropdownMenuItem>
              <DropdownMenuItem
                className="workspace-tab-delete-item"
                disabled={tabs.length <= 1 || deleting || pendingTabIds.includes(tab.id)}
                onSelect={() => { setDeleteError(null); setDeleteTarget(tab); }}
                title={pendingTabIds.includes(tab.id) ? 'Wait for the current upload to finish.' : undefined}
              >
                <Trash2 size={14} aria-hidden="true" />
                {pendingTabIds.includes(tab.id) ? 'Upload in progress' : 'Delete tab'}
              </DropdownMenuItem>
              {tabs.length <= 1 && <div className="workspace-tab-menu-note">Keep at least one tab.</div>}
            </DropdownMenuContent>
          </DropdownMenu>
        </>}
        </div>;
      })}
    </div>
    {storageError && <span className="workspace-tab-error" role="status">{storageError}</span>}
    <button type="button" className="workspace-tab-add" aria-label="Add a new page set" title="New page set" onClick={onAdd} data-testid="workspace-tab-add">
      <Plus size={18} />
    </button>
    <AlertDialog.Root open={deleteTarget !== null} onOpenChange={open => { if (!open && !deleting) { setDeleteTarget(null); setDeleteError(null); } }}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="yarn-delete-overlay" />
        <AlertDialog.Content className="yarn-delete-dialog" data-testid="workspace-tab-delete-dialog">
          <div className="yarn-delete-icon"><Trash2 size={23} aria-hidden="true" /></div>
          <AlertDialog.Title className="yarn-delete-title">Delete this page set?</AlertDialog.Title>
          <AlertDialog.Description className="yarn-delete-description">
            {deleteTarget ? `All saved papers and attached design files in “${deleteTarget.name}” will be permanently deleted.` : ''}
            {' '}Other tabs and the Yarn Library will not change.
          </AlertDialog.Description>
          <p className="yarn-delete-warning">This action cannot be undone.</p>
          {deleteError && <p role="alert" className="design-files-error">{deleteError}</p>}
          <div className="yarn-delete-footer">
            <AlertDialog.Cancel className="yarn-delete-button yarn-delete-cancel" disabled={deleting}>Cancel</AlertDialog.Cancel>
            <AlertDialog.Action
              className="yarn-delete-button yarn-delete-confirm"
              disabled={deleting}
              data-testid="workspace-tab-delete-confirm"
              onClick={event => { event.preventDefault(); void confirmDelete(); }}
            ><Trash2 size={15} aria-hidden="true" /> {deleting ? 'Deleting…' : 'Delete tab and files'}</AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  </header>;
}

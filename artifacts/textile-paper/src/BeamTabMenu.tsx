import { useState } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from './components/ui/dropdown-menu';
import TabColorOptions from './TabColorOptions';
import type { WorkspaceBeam } from './workspace-beams';

type Props = {
  beam: WorkspaceBeam;
  lastBeam: boolean;
  uploading: boolean;
  onRename: () => void;
  onColorChange: (color: string) => void;
  onDelete: () => Promise<string | null>;
};

export default function BeamTabMenu({ beam, lastBeam, uploading, onRename, onColorChange, onDelete }: Props) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirm = async () => {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    try {
      const result = await onDelete();
      if (result) setError(result);
      else setOpen(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The beam was kept. Please try again.');
    } finally { setDeleting(false); }
  };
  return <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="workspace-tab-menu-trigger" aria-label={`More options for beam ${beam.name}`}
          title="Beam options" data-testid={`beam-tab-menu-${beam.id}`}><MoreHorizontal size={16} /></button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="workspace-tab-menu" align="start" sideOffset={5}>
        <TabColorOptions value={beam.color} subject="beam" onChange={onColorChange} />
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onRename}><Pencil size={14} aria-hidden="true" /> Rename beam</DropdownMenuItem>
        <DropdownMenuItem className="workspace-tab-delete-item" disabled={lastBeam || uploading || deleting}
          onSelect={() => { setError(null); setOpen(true); }}>
          <Trash2 size={14} aria-hidden="true" />{uploading ? 'Upload in progress' : 'Delete beam'}
        </DropdownMenuItem>
        {lastBeam && <div className="workspace-tab-menu-note">Keep at least one beam.</div>}
      </DropdownMenuContent>
    </DropdownMenu>
    <AlertDialog.Root open={open} onOpenChange={value => { if (!deleting) setOpen(value); }}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="yarn-delete-overlay" />
        <AlertDialog.Content className="yarn-delete-dialog" data-testid="beam-delete-dialog"
          onEscapeKeyDown={event => { if (deleting) event.preventDefault(); }}>
          <div className="yarn-delete-icon"><Trash2 size={23} aria-hidden="true" /></div>
          <AlertDialog.Title className="yarn-delete-title">Delete “{beam.name}”?</AlertDialog.Title>
          <AlertDialog.Description className="yarn-delete-description">
            All {beam.tabs.length} Page {beam.tabs.length === 1 ? 'tab' : 'tabs'}, all saved papers and attached design files inside this beam
            will be permanently deleted. Other beams and the Yarn Library will not change. This cannot be undone.
          </AlertDialog.Description>
          {error && <p className="design-files-error" role="alert">{error}</p>}
          <div className="yarn-delete-footer">
            <AlertDialog.Cancel asChild><button type="button" className="yarn-delete-button yarn-delete-cancel" disabled={deleting}>Cancel</button></AlertDialog.Cancel>
            <button type="button" className="yarn-delete-button yarn-delete-confirm" data-testid="beam-delete-confirm"
              disabled={deleting} onClick={() => void confirm()}>{deleting ? 'Deleting…' : 'Delete beam and all contents'}</button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  </>;
}

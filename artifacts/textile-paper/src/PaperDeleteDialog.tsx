import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { Trash2 } from 'lucide-react';

type Target = { id: string; title: string; weftCount: number };

export default function PaperDeleteDialog({ target, onCancel, onConfirm, onRestoreFocus, busy = false, error = null, hasFiles = false }: {
  target: Target | null;
  onCancel: () => void;
  onConfirm: () => void;
  onRestoreFocus: () => void;
  busy?: boolean;
  error?: string | null;
  hasFiles?: boolean;
}) {
  return (
    <AlertDialog.Root open={target !== null} onOpenChange={open => { if (!open && !busy) onCancel(); }}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="yarn-delete-overlay" />
        <AlertDialog.Content className="yarn-delete-dialog" data-testid="paper-delete-dialog"
          onCloseAutoFocus={event => { event.preventDefault(); onRestoreFocus(); }}>
          <div className="yarn-delete-icon"><Trash2 size={23} aria-hidden="true" /></div>
          <AlertDialog.Title className="yarn-delete-title">Delete design?</AlertDialog.Title>
          <AlertDialog.Description className="yarn-delete-description">
            Only this paper will be removed from this browser. Other designs and your Yarn Library will not be changed.
            {hasFiles && ' Its attached original design files will also be permanently deleted. Sign in with their account to continue.'}
          </AlertDialog.Description>
          {target && <div className="yarn-delete-summary">
            <strong>{target.title}</strong><span>{target.weftCount} Weft</span>
          </div>}
          <p className="yarn-delete-warning">This action cannot be undone.</p>
          {error && <p role="alert" className="design-files-error">{error}</p>}
          <div className="yarn-delete-footer">
            <AlertDialog.Cancel disabled={busy} className="yarn-delete-button yarn-delete-cancel" data-testid="paper-delete-cancel">Cancel</AlertDialog.Cancel>
            <AlertDialog.Action className="yarn-delete-button yarn-delete-confirm" data-testid="paper-delete-confirm"
              disabled={busy}
              onClick={event => { event.preventDefault(); onConfirm(); }}>
              <Trash2 size={15} aria-hidden="true" /> Delete design
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

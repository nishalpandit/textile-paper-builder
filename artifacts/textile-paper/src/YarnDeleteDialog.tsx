import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { Trash2 } from 'lucide-react';
import { formatYarnName, type LibraryYarn } from './yarn-library-store';

type Props = {
  yarn: LibraryYarn | null;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
  onRestoreFocus: () => void;
};

export default function YarnDeleteDialog({ yarn, error, onCancel, onConfirm, onRestoreFocus }: Props) {
  return (
    <AlertDialog.Root open={yarn !== null} onOpenChange={(open) => { if (!open) onCancel(); }}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="yarn-delete-overlay" />
        <AlertDialog.Content
          className="yarn-delete-dialog"
          data-testid="yarn-delete-dialog"
          onCloseAutoFocus={(event) => { event.preventDefault(); onRestoreFocus(); }}
        >
          <div className="yarn-delete-icon"><Trash2 size={23} aria-hidden="true" /></div>
          <AlertDialog.Title className="yarn-delete-title">Delete yarn?</AlertDialog.Title>
          <AlertDialog.Description className="yarn-delete-description">
            This yarn will be removed from your library and Designer suggestions.
            Existing production sheets will not be changed.
          </AlertDialog.Description>
          {yarn && (
            <div className="yarn-delete-summary">
              <strong>{formatYarnName(yarn.name)}</strong>
              <span>Denier: {yarn.denier ?? 'Not set'}</span>
            </div>
          )}
          <p className="yarn-delete-warning">This action cannot be undone.</p>
          {error && <p className="yarn-delete-error" role="alert">{error}</p>}
          <div className="yarn-delete-footer">
            <AlertDialog.Cancel className="yarn-delete-button yarn-delete-cancel" data-testid="yarn-delete-cancel">
              Cancel
            </AlertDialog.Cancel>
            <AlertDialog.Action
              className="yarn-delete-button yarn-delete-confirm"
              data-testid="yarn-delete-confirm"
              onClick={(event) => { event.preventDefault(); onConfirm(); }}
            >
              <Trash2 size={15} aria-hidden="true" /> Delete yarn
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

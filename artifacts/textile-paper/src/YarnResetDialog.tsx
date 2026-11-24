import { useState } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { RotateCcw } from 'lucide-react';

export default function YarnResetDialog({ count, disabled, onReset }: {
  count: number; disabled: boolean; onReset: () => string | null;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return <AlertDialog.Root open={open} onOpenChange={value => { setOpen(value); setError(null); }}>
    <AlertDialog.Trigger asChild>
      <button type="button" className="yarn-library-btn yarn-library-btn-danger"
        data-testid="button-reset-yarn-library" disabled={disabled || count === 0}>
        <RotateCcw size={14} aria-hidden="true" /> Reset Library
      </button>
    </AlertDialog.Trigger>
    <AlertDialog.Portal>
      <AlertDialog.Overlay className="yarn-delete-overlay" />
      <AlertDialog.Content className="yarn-delete-dialog" data-testid="yarn-reset-dialog">
        <AlertDialog.Title className="yarn-delete-title">Clear the Yarn Library?</AlertDialog.Title>
        <AlertDialog.Description className="yarn-delete-description">
          This permanently removes all {count} yarn entries and their rates, GST, and transport charges.
          Existing design papers will remain, but their yarn costs will be unavailable until you add the yarns and rates again.
        </AlertDialog.Description>
        {error && <p role="alert" className="yarn-delete-error">{error}</p>}
        <div className="yarn-delete-footer">
          <AlertDialog.Cancel className="yarn-delete-button yarn-delete-cancel" data-testid="yarn-reset-cancel">Cancel</AlertDialog.Cancel>
          <AlertDialog.Action className="yarn-delete-button yarn-delete-confirm" data-testid="yarn-reset-confirm"
            onClick={event => {
              event.preventDefault();
              const result = onReset();
              if (result) setError(result); else setOpen(false);
            }}>Clear library</AlertDialog.Action>
        </div>
      </AlertDialog.Content>
    </AlertDialog.Portal>
  </AlertDialog.Root>;
}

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
        <AlertDialog.Title className="yarn-delete-title">Yarn Library खाली करें?</AlertDialog.Title>
        <AlertDialog.Description className="yarn-delete-description">
          सभी {count} यार्न और उनके Rate, GST तथा Transportation हट जाएँगे। यह वापस नहीं किया जा सकता।
          मौजूदा डिज़ाइन पेपर नहीं मिटेंगे, लेकिन यार्न और रेट दोबारा जोड़ने तक उनकी लागत उपलब्ध नहीं होगी।
        </AlertDialog.Description>
        {error && <p role="alert" className="yarn-delete-error">{error}</p>}
        <div className="yarn-delete-footer">
          <AlertDialog.Cancel className="yarn-delete-button yarn-delete-cancel" data-testid="yarn-reset-cancel">रद्द करें</AlertDialog.Cancel>
          <AlertDialog.Action className="yarn-delete-button yarn-delete-confirm" data-testid="yarn-reset-confirm"
            onClick={event => {
              event.preventDefault();
              const result = onReset();
              if (result) setError(result); else setOpen(false);
            }}>हाँ, खाली करें</AlertDialog.Action>
        </div>
      </AlertDialog.Content>
    </AlertDialog.Portal>
  </AlertDialog.Root>;
}

import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { RotateCcw } from 'lucide-react';
import './yarn-library.css';

export default function ResetSheetDialog({ open, weftCount = 1, onOpenChange, onConfirm, onRestoreFocus }: {
  open: boolean;
  weftCount?: number;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  onRestoreFocus: () => void;
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="yarn-delete-overlay no-print" />
        <AlertDialog.Content className="yarn-delete-dialog no-print" data-testid="reset-sheet-dialog"
          onCloseAutoFocus={(event) => { event.preventDefault(); onRestoreFocus(); }}>
          <div className="yarn-delete-icon"><RotateCcw size={23} aria-hidden="true" /></div>
          <AlertDialog.Title className="yarn-delete-title">Reset production sheet?</AlertDialog.Title>
          <AlertDialog.Description className="yarn-delete-description">
            This will clear entries, cell colors and the image in this design, leaving one blank Warp row and {weftCount} blank Weft {weftCount === 1 ? 'row' : 'rows'}. Other saved designs and your Yarn Library will not be changed.
          </AlertDialog.Description>
          <p className="yarn-delete-warning" style={{ marginTop: 14 }}>This action cannot be undone.</p>
          <div className="yarn-delete-footer">
            <AlertDialog.Cancel className="yarn-delete-button yarn-delete-cancel" data-testid="reset-sheet-cancel">Cancel</AlertDialog.Cancel>
            <AlertDialog.Action className="yarn-delete-button yarn-delete-confirm" data-testid="reset-sheet-confirm" onClick={onConfirm}>
              <RotateCcw size={15} aria-hidden="true" /> Reset sheet
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

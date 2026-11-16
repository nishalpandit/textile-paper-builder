import { useState } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { RotateCcw, CopyCheck } from 'lucide-react';
import './yarn-library.css';

export default function WarpDetailsDialog({ action, onCancel, onConfirm, onRestoreFocus }: {
  action: 'apply' | 'reset';
  onCancel: () => void;
  onConfirm: (scope: 'current' | 'all') => void;
  onRestoreFocus: () => void;
}) {
  const [scope, setScope] = useState<'current' | 'all'>('current');
  const applying = action === 'apply';
  return (
    <AlertDialog.Root open onOpenChange={open => { if (!open) onCancel(); }}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="yarn-delete-overlay no-print" />
        <AlertDialog.Content className="yarn-delete-dialog no-print" data-testid="warp-details-dialog"
          onCloseAutoFocus={event => { event.preventDefault(); onRestoreFocus(); }}>
          <div className="yarn-delete-icon">
            {applying ? <CopyCheck size={23} aria-hidden="true" /> : <RotateCcw size={23} aria-hidden="true" />}
          </div>
          <AlertDialog.Title className="yarn-delete-title">
            {applying ? 'Apply Warp to all qualities?' : 'Reset Warp details?'}
          </AlertDialog.Title>
          <AlertDialog.Description className="yarn-delete-description">
            {applying
              ? 'Use this paper’s Width, all Warp rows, Selvedge and Lino details for all 1–12 Weft qualities and future papers. This replaces Warp details in every saved paper, including separately edited Warp.'
              : 'Clear Width, all Warp rows, Selvedge and Lino details, leaving one blank Warp row.'}
            {' '}Weft details, Design Height, titles, images and cell colors will not change.
          </AlertDialog.Description>
          {!applying && (
            <fieldset className="warp-reset-scope">
              <legend>Where should Warp be cleared?</legend>
              <label><input type="radio" name="warp-reset-scope" value="current" checked={scope === 'current'}
                onChange={() => setScope('current')} /> This paper only</label>
              <label><input type="radio" name="warp-reset-scope" value="all" checked={scope === 'all'}
                onChange={() => setScope('all')} /> All papers in 1–12 Weft qualities and the shared default</label>
            </fieldset>
          )}
          <p className="yarn-delete-warning" style={{ marginTop: 14 }}>This action cannot be undone. Please check before continuing.</p>
          <div className="yarn-delete-footer">
            <AlertDialog.Cancel className="yarn-delete-button yarn-delete-cancel" data-testid="warp-details-cancel">Cancel</AlertDialog.Cancel>
            <AlertDialog.Action className={`yarn-delete-button ${applying ? 'warp-apply-confirm' : 'yarn-delete-confirm'}`}
              data-testid="warp-details-confirm" onClick={() => onConfirm(applying ? 'all' : scope)}>
              {applying ? 'Apply to all qualities' : scope === 'all' ? 'Reset all Warp details' : 'Reset this Warp'}
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

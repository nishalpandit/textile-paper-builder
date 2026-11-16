import { useState } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { Layers } from 'lucide-react';
import './yarn-library.css';

export default function WeftDetailsDialog({ action, count, onCancel, onConfirm, onRestoreFocus }: {
  action: 'apply' | 'reset';
  count: number;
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
        <AlertDialog.Content className="yarn-delete-dialog no-print" data-testid="weft-details-dialog"
          onCloseAutoFocus={event => { event.preventDefault(); onRestoreFocus(); }}>
          <div className="yarn-delete-icon"><Layers size={23} aria-hidden="true" /></div>
          <AlertDialog.Title className="yarn-delete-title">
            {applying ? `Apply ${count}-Weft details?` : `Reset ${count}-Weft details?`}
          </AlertDialog.Title>
          <AlertDialog.Description className="yarn-delete-description">
            {applying
              ? `Use this paper’s Weft yarns, Denier, row labels, wastage and cell colors in all saved ${count}-Weft papers and future ${count}-Weft papers. This replaces separately edited Weft setup too.`
              : 'Clear Weft yarns, Denier and cell colors; restore row labels and 10% wastage.'}
            {' '}CARD values and Design Height will stay unchanged. Warp, titles, images and other Weft-count qualities will not change. Calculated weights will update.
          </AlertDialog.Description>
          {!applying && <fieldset className="warp-reset-scope">
            <legend>Where should Weft setup be cleared?</legend>
            <label><input type="radio" name="weft-reset-scope" checked={scope === 'current'}
              onChange={() => setScope('current')} /> This paper only</label>
            <label><input type="radio" name="weft-reset-scope" checked={scope === 'all'}
              onChange={() => setScope('all')} /> All {count}-Weft papers and their shared default</label>
          </fieldset>}
          <p className="yarn-delete-warning" style={{ marginTop: 14 }}>This action cannot be undone. Please check before continuing.</p>
          <div className="yarn-delete-footer">
            <AlertDialog.Cancel className="yarn-delete-button yarn-delete-cancel" data-testid="weft-details-cancel">Cancel</AlertDialog.Cancel>
            <AlertDialog.Action className={`yarn-delete-button ${applying ? 'warp-apply-confirm' : 'yarn-delete-confirm'}`}
              data-testid="weft-details-confirm" onClick={() => onConfirm(applying ? 'all' : scope)}>
              {applying ? `Apply to ${count}-Weft papers` : scope === 'all' ? `Reset all ${count}-Weft setup` : 'Reset this Weft setup'}
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

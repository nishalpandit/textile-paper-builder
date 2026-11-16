import { useState } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { Type } from 'lucide-react';
import './yarn-library.css';

export default function TitleDetailsDialog({ action, title, onCancel, onConfirm, onRestoreFocus }: {
  action: 'apply' | 'reset';
  title: string;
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
        <AlertDialog.Content className="yarn-delete-dialog no-print" data-testid="title-details-dialog"
          onCloseAutoFocus={event => { event.preventDefault(); onRestoreFocus(); }}>
          <div className="yarn-delete-icon"><Type size={23} aria-hidden="true" /></div>
          <AlertDialog.Title className="yarn-delete-title">
            {applying ? 'Apply main title to all qualities?' : 'Reset main title?'}
          </AlertDialog.Title>
          <AlertDialog.Description className="yarn-delete-description">
            {applying
              ? 'Use this main heading for all 1–12 Weft qualities and future papers. This replaces the main title in every saved paper, including separately edited titles.'
              : 'Clear only the top main heading. Choose which papers to reset below.'}
            {' '}Design No., Warp, Weft, images and cell colors will not change.
          </AlertDialog.Description>
          {applying ? <p className="title-apply-preview">{title}</p> : (
            <fieldset className="warp-reset-scope">
              <legend>Where should the main title be cleared?</legend>
              <label><input type="radio" name="title-reset-scope" checked={scope === 'current'}
                onChange={() => setScope('current')} /> This paper only</label>
              <label><input type="radio" name="title-reset-scope" checked={scope === 'all'}
                onChange={() => setScope('all')} /> All papers in 1–12 Weft qualities and the shared default</label>
            </fieldset>
          )}
          <p className="yarn-delete-warning" style={{ marginTop: 14 }}>This action cannot be undone. Please check before continuing.</p>
          <div className="yarn-delete-footer">
            <AlertDialog.Cancel className="yarn-delete-button yarn-delete-cancel" data-testid="title-details-cancel">Cancel</AlertDialog.Cancel>
            <AlertDialog.Action className={`yarn-delete-button ${applying ? 'warp-apply-confirm' : 'yarn-delete-confirm'}`}
              data-testid="title-details-confirm" onClick={() => onConfirm(applying ? 'all' : scope)}>
              {applying ? 'Apply title to all' : scope === 'all' ? 'Reset all titles' : 'Reset this title'}
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

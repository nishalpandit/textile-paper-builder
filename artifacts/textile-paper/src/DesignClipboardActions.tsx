import { useState } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { Copy, ClipboardPaste } from 'lucide-react';
import { captureDesign, pasteDesign, type CopiedDesign } from './design-clipboard';
import type { SavedSheet } from './sheet-types';
import './design-clipboard.css';

export default function DesignClipboardActions({ sheet, copied, onCopy, onPaste, onDialogChange }: {
  sheet: SavedSheet;
  copied: CopiedDesign | null;
  onCopy: (design: CopiedDesign) => void;
  onPaste: (sheet: SavedSheet) => void;
  onDialogChange: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('');
  const compatible = copied !== null && copied.weftCount === sheet.weftRows.length;
  const changeOpen = (value: boolean) => { setOpen(value); onDialogChange(value); };
  return <div className="design-clipboard-actions">
    <button className="pd-btn" type="button" data-testid="button-copy-weft-design"
      title="Copy this paper’s design details and image, without Warp or uploaded files"
      onClick={() => {
        onCopy(captureDesign(sheet));
        setStatus(`Copied ${sheet.details.designNo || 'Untitled design'} (${sheet.weftRows.length} Weft). Open another paper and choose Paste Page.`);
      }}>
      <Copy size={13} aria-hidden="true" /> Copy Page
    </button>
    <AlertDialog.Root open={open} onOpenChange={changeOpen}>
      <AlertDialog.Trigger asChild>
        <button className="pd-btn" type="button" data-testid="button-paste-weft-design" disabled={!compatible}
          title={!copied ? 'Copy a design first' : !compatible ? `Open a ${copied.weftCount}-Weft paper to paste this design` : `Paste ${copied.designNo || 'Untitled design'} (${copied.weftCount} Weft)`}>
          <ClipboardPaste size={13} aria-hidden="true" /> Paste Page
        </button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="yarn-delete-overlay no-print" />
        <AlertDialog.Content className="yarn-delete-dialog no-print" data-testid="paste-design-dialog">
          <AlertDialog.Title className="yarn-delete-title">Paste design into this paper?</AlertDialog.Title>
          <AlertDialog.Description className="yarn-delete-description">
            Replace this paper’s Design No., On Loom Pick, Design Height, Weft Denier, Yarn, CARD values and image
            with {copied?.designNo || 'the copied design'} ({copied?.weftCount} Weft).
            Warp, title, width, wastage, costing settings and uploaded Design Files will stay unchanged.
            Only this paper will change.
          </AlertDialog.Description>
          <p className="yarn-delete-warning">Existing design details and image will be replaced. Please check before continuing.</p>
          <div className="yarn-delete-footer">
            <AlertDialog.Cancel className="yarn-delete-button yarn-delete-cancel" data-testid="paste-design-cancel">Cancel</AlertDialog.Cancel>
            <AlertDialog.Action className="yarn-delete-button warp-apply-confirm" data-testid="paste-design-confirm"
              onClick={() => {
                if (!copied || !compatible) return;
                onPaste(pasteDesign(sheet, copied));
                setStatus(`Pasted ${copied.designNo || 'design'} into this paper.`);
              }}>Paste Page</AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
    <span className="design-clipboard-status" role="status">{status || (copied ? `Copied: ${copied.designNo || 'Untitled design'} · ${copied.weftCount} Weft` : '')}
      {copied && !compatible ? ` — Select ${copied.weftCount} Weft to paste.` : ''}
    </span>
  </div>;
}

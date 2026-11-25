import { useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { FileImage, Printer, X } from 'lucide-react';
import PaperThumbnail from './PaperThumbnail';
import { downloadExport, exportName, renderPaperJpg } from './paper-export';
import type { SavedSheet } from './sheet-types';
import './paper-export.css';
import type { LibraryYarn } from './yarn-library-store';

export default function SinglePaperExport({ sheet, costYarns, pickCharge, gstPercent, rpm, matching = false }: { sheet: SavedSheet; costYarns?: LibraryYarn[]; pickCharge?: string; gstPercent?: string; rpm?: string; matching?: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [snapshot, setSnapshot] = useState<SavedSheet | null>(null);
  const snapshotYarns = useRef<LibraryYarn[] | undefined>(undefined);
  const snapshotPickCharge = useRef<string | undefined>(undefined);
  const snapshotGst = useRef<string | undefined>(undefined);
  const snapshotRpm = useRef<string | undefined>(undefined);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const firstAction = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    firstAction.current?.focus();
    const outside = (event: PointerEvent) => {
      if (!busy && event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        setOpen(false); trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open, busy]);

  async function saveJpg() {
    setBusy(true); setError(''); setMessage('Preparing this paper…');
    try {
      const copy = structuredClone(sheet);
      snapshotYarns.current = costYarns === undefined ? undefined : structuredClone(costYarns);
      snapshotPickCharge.current = pickCharge;
      snapshotGst.current = gstPercent;
      snapshotRpm.current = rpm;
      flushSync(() => setSnapshot(copy));
      const paper = stage.current?.querySelector<HTMLElement>('.paper');
      if (!paper) throw new Error('Paper could not be prepared.');
      const jpg = await renderPaperJpg(paper);
      const blob = await (await fetch(jpg)).blob();
      const name = `${exportName(copy.details.designNo, 'Untitled-design')}.jpg`;
      downloadExport(blob, name);
      setMessage(`JPG downloaded: ${name}`);
    } catch (cause) {
      setMessage('');
      setError(`JPG could not be saved: ${cause instanceof Error ? cause.message : 'Unknown error'}. Your paper has not been changed.`);
    } finally {
      setBusy(false); setSnapshot(null);
    }
  }

  return <>
    <div className="single-paper-print no-print" ref={root}>
      <button ref={trigger} className="btn btn-primary" type="button" data-testid="button-print"
        aria-expanded={open} aria-haspopup="dialog" title="Print or save this paper as JPG"
        onClick={() => { setOpen(value => !value); setMessage(''); setError(''); }}>
        <Printer size={15} /> Print / JPG
      </button>
      {open && <div className="single-export-menu" role="dialog" aria-label="Print or save this paper" data-testid="single-paper-export">
        <header><strong>This paper only</strong><button type="button" disabled={busy} aria-label="Close paper export"
          onClick={() => { setOpen(false); trigger.current?.focus(); }}><X size={14} /></button></header>
        <button ref={firstAction} className="btn" type="button" disabled={busy} data-testid="button-print-current"
          onClick={() => { setOpen(false); window.print(); }}><Printer size={14} /> Print</button>
        <button className="btn btn-primary" type="button" disabled={busy} data-testid="button-save-current-jpg"
          onClick={saveJpg}><FileImage size={14} /> Save JPG</button>
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
      </div>}
    </div>
    {snapshot && createPortal(
      <div className="bulk-export-stage" aria-hidden="true" ref={stage}>
        <PaperThumbnail matching={matching} sheet={snapshot} weftCount={snapshot.weftRows.length} costYarns={snapshotYarns.current} pickCharge={snapshotPickCharge.current} gstPercent={snapshotGst.current} rpm={snapshotRpm.current} fullSize />
      </div>, document.body,
    )}
  </>;
}

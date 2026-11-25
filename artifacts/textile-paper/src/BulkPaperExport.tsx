import { useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { FileImage, FileText, FolderOpen, Printer, X } from 'lucide-react';
import PaperThumbnail from './PaperThumbnail';
import type { PaperDesignSummary } from './PaperDeck';
import { downloadExport, planPaperExport, renderPaperJpg, writePaperJpg, type ExportDirectory, type FolderPickerWindow } from './paper-export';
import './paper-export.css';
import type { LibraryYarn } from './yarn-library-store';
import type { SalesPickCharges } from './sales-pick-charges';

type Props = { designs: PaperDesignSummary[]; beamName: string; pageName: string; compact?: boolean; weftCount?: number; costYarns?: LibraryYarn[]; pickCharges?: SalesPickCharges; gstPercents?: Record<string, string>; rpms?: Record<string, string>; matching?: boolean };
type Mode = 'print' | 'pdf' | 'jpg';

export default function BulkPaperExport({ designs, beamName, pageName, compact = false, weftCount, costYarns, pickCharges, gstPercents, rpms, matching = false }: Props) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [renderDesign, setRenderDesign] = useState<PaperDesignSummary | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const printFrame = useRef<HTMLIFrameElement | null>(null);
  // Take a snapshot on opening so edits elsewhere cannot alter an in-progress export.
  const snapshot = useRef<ReturnType<typeof planPaperExport> | null>(null);
  const snapshotWeft = useRef<number | undefined>(undefined);
  const snapshotYarns = useRef<LibraryYarn[] | undefined>(undefined);
  const snapshotPickCharges = useRef<SalesPickCharges>({});
  const snapshotGst = useRef<Record<string, string>>({});
  const snapshotRpms = useRef<Record<string, string>>({});
  const scopedDesigns = weftCount === undefined ? designs : designs.filter(design => design.weftCount === weftCount);
  const scopeLabel = weftCount === undefined ? 'this Page' : `${weftCount} Weft in this Page`;
  const folderSupported = typeof (window as FolderPickerWindow).showDirectoryPicker === 'function';

  useEffect(() => {
    if (!mode) return;
    dialog.current?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) setMode(null);
      if (event.key !== 'Tab') return;
      const controls = dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]');
      if (!controls?.length) { event.preventDefault(); return; }
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, [mode, busy]);
  useEffect(() => {
    if (!mode) trigger.current?.focus();
  }, [mode]);
  useEffect(() => () => { printFrame.current?.remove(); }, []);

  const open = (next: Mode) => {
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    snapshot.current = planPaperExport(structuredClone(scopedDesigns), beamName, pageName);
    snapshotWeft.current = weftCount;
    snapshotYarns.current = costYarns === undefined ? undefined : structuredClone(costYarns);
    snapshotPickCharges.current = structuredClone(pickCharges ?? {});
    snapshotGst.current = structuredClone(gstPercents ?? {});
    snapshotRpms.current = structuredClone(rpms ?? {});
    setError(''); setStatus(''); setMode(next);
  };

  async function renderJpg(design: PaperDesignSummary) {
    flushSync(() => setRenderDesign(design));
    const paper = stage.current?.querySelector<HTMLElement>('.paper');
    if (!paper) throw new Error('Paper could not be prepared.');
    return renderPaperJpg(paper);
  }

  async function run(output: Mode | 'zip', directory?: ExportDirectory) {
    const plan = snapshot.current;
    if (!plan || busy) return;
    setBusy(true); setError(''); setStatus('Preparing papers…');
    let written = 0;
    try {
      let folder: ExportDirectory | undefined;
      if (directory) {
        const beam = await directory.getDirectoryHandle(plan.beam, { create: true });
        folder = await beam.getDirectoryHandle(plan.page, { create: true });
      }
      const zip = output === 'zip' ? new (await import('jszip')).default() : null;
      const pdf = output === 'pdf' ? new (await import('jspdf')).jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true }) : null;
      // Printing uses a separate document, never the editor, attachments or application bars.
      let printDocument: Document | undefined;
      if (output === 'print') {
        printFrame.current?.remove();
        const frame = document.createElement('iframe');
        frame.className = 'bulk-print-frame';
        frame.title = 'Print all design papers';
        document.body.append(frame); printFrame.current = frame;
        printDocument = frame.contentDocument ?? undefined;
        if (!printDocument) throw new Error('Print window could not be opened.');
        printDocument.open();
        printDocument.write('<!doctype html><html><head><title>Design papers</title><style>@page{size:A4 portrait;margin:0}*{box-sizing:border-box}body{margin:0}section{width:210mm;height:297mm;display:flex;align-items:center;justify-content:center;break-after:page;page-break-after:always}section:last-child{break-after:auto;page-break-after:auto}img{max-width:100%;max-height:100%;object-fit:contain}</style></head><body></body></html>');
        printDocument.close();
      }
      for (let index = 0; index < plan.papers.length; index++) {
        const item = plan.papers[index];
        setStatus(`Preparing ${index + 1} / ${plan.papers.length} — ${item.name}`);
        const jpg = await renderJpg(item.design);
        const blob = await (await fetch(jpg)).blob();
        if (folder) {
          await writePaperJpg(folder, item.name, blob); written++;
        } else if (zip) {
          zip.file(`${plan.beam}/${plan.page}/${item.name}`, blob);
        } else if (pdf) {
          const size = pdf.getImageProperties(jpg);
          if (matching) {
            const height = 210 * size.height / size.width;
            if (index === 0) pdf.deletePage(1);
            pdf.addPage([210, height], height < 210 ? 'landscape' : 'portrait');
            pdf.addImage(jpg, 'JPEG', 0, 0, 210, height);
          } else {
            if (index) pdf.addPage();
            const scale = Math.min(210 / size.width, 297 / size.height);
            const width = size.width * scale, height = size.height * scale;
            pdf.addImage(jpg, 'JPEG', (210 - width) / 2, (297 - height) / 2, width, height);
          }
        } else if (printDocument) {
          const section = printDocument.createElement('section');
          const image = printDocument.createElement('img');
          image.src = jpg; image.alt = item.design.title;
          section.append(image); printDocument.body.append(section);
          await image.decode();
        }
      }
      if (zip) {
        setStatus('Creating ZIP…');
        downloadExport(await zip.generateAsync({ type: 'blob' }), `${plan.beam}-${plan.page}-JPG.zip`);
        setStatus(`${plan.papers.length} JPG papers downloaded in a ZIP. Extract it to see the Beam / Page folders.`);
      } else if (pdf) {
        downloadExport(pdf.output('blob'), `${plan.beam}-${plan.page}.pdf`);
        setStatus(`${plan.papers.length} papers exported in one PDF.`);
      } else if (folder) {
        setStatus(`${written} JPG papers saved in ${plan.beam} / ${plan.page}.`);
      } else {
        printFrame.current?.contentWindow?.focus();
        printFrame.current?.contentWindow?.print();
        setStatus(`Print dialog opened for ${plan.papers.length} papers.`);
      }
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : 'Unknown export error.';
      setError(`${written ? `${written} JPG files were saved before the error. ` : ''}Export could not finish: ${detail} Original papers and files have not been changed.`);
      setStatus('');
    } finally {
      setBusy(false); setRenderDesign(null);
    }
  }

  async function chooseFolder() {
    const picker = (window as FolderPickerWindow).showDirectoryPicker;
    if (!picker) return;
    setError('');
    try {
      const folder = await picker.call(window, { mode: 'readwrite' });
      await run('jpg', folder);
    } catch (cause) {
      if (cause instanceof Error && cause.name === 'AbortError') return;
      setError('This browser or embedded preview did not allow folder access. Open the app in a separate browser tab and try again, or use Download ZIP below.');
    }
  }

  const title = mode === 'print' ? 'Print All Papers' : mode === 'pdf' ? 'Save All Papers PDF' : 'Save All Papers JPG';
  return <>
    <div className={`bulk-paper-actions no-print${compact ? ' is-compact' : ''}`} role="group" aria-label={`Export all saved papers in ${scopeLabel}`}>
      <button className="btn" type="button" aria-label="Print All Papers" title={`Print all papers in ${scopeLabel}`} disabled={!scopedDesigns.length} onClick={() => open('print')} data-testid="button-print-all">{!compact && <Printer size={14} />} Print All</button>
      <button className="btn" type="button" aria-label="Save All Papers PDF" title={`Save all papers in ${scopeLabel} as PDF`} disabled={!scopedDesigns.length} onClick={() => open('pdf')} data-testid="button-save-all-pdf">{!compact && <FileText size={14} />} {compact ? 'PDF' : 'Save All PDF'}</button>
      <button className="btn btn-primary" type="button" aria-label="Save All Papers JPG" title={`Save all papers in ${scopeLabel} as JPG`} disabled={!scopedDesigns.length} onClick={() => open('jpg')} data-testid="button-save-all-jpg">{!compact && <FileImage size={14} />} {compact ? 'JPG' : 'Save All JPG'}</button>
    </div>
    {mode && createPortal(
      <div className="bulk-export-backdrop no-print">
        <div className="bulk-export-dialog" role="dialog" aria-modal="true" aria-labelledby="bulk-export-title" tabIndex={-1} ref={dialog} data-testid="bulk-export-dialog">
          <header><h2 id="bulk-export-title">{title}</h2><button type="button" aria-label="Close export" disabled={busy} onClick={() => setMode(null)}><X size={18} /></button></header>
          <p><strong>{snapshot.current?.papers.length} papers</strong> · {snapshot.current?.beam} / {snapshot.current?.page}{snapshotWeft.current !== undefined && <> · <strong>{snapshotWeft.current} Weft only</strong></>}</p>
          <p>{snapshotWeft.current === undefined ? 'All saved designs in this Page, across every Weft quality.' : `Only saved designs in ${snapshotWeft.current} Weft of this Page. Other Weft qualities are not included.`} Empty templates and uploaded design files are not included.</p>
          {mode === 'jpg' && <p className="bulk-export-path">{snapshot.current?.beam} / {snapshot.current?.page} / {matching ? 'Matching number.jpg' : 'Design number.jpg'}</p>}
          {mode === 'jpg' && <p>{folderSupported ? 'Choose where to create the Beam and Page folders. Existing files will not be overwritten.' : 'Direct folder selection is not available here. Download ZIP, then extract it to your preferred location; it contains the same Beam / Page folders.'}</p>}
          {status && <p role="status" aria-live="polite" className="bulk-export-status">{status}</p>}
          {error && <p role="alert" className="bulk-export-error">{error}</p>}
          <footer>
            {mode === 'jpg' ? <>
              {folderSupported && <button className="btn btn-primary" disabled={busy} onClick={chooseFolder} data-testid="button-export-choose-folder"><FolderOpen size={15} /> Choose folder</button>}
              <button className="btn" disabled={busy} onClick={() => run('zip')} data-testid="button-export-zip">Download ZIP</button>
            </> : <button className="btn btn-primary" disabled={busy} onClick={() => run(mode)} data-testid="button-export-confirm">{mode === 'print' ? 'Print papers' : 'Download PDF'}</button>}
            <button className="btn" disabled={busy} onClick={() => setMode(null)}>Close</button>
          </footer>
        </div>
      </div>, document.body,
    )}
    {renderDesign && createPortal(<div className="bulk-export-stage" ref={stage} aria-hidden="true"><PaperThumbnail matching={matching} sheet={renderDesign.sheet} weftCount={renderDesign.weftCount} costYarns={snapshotYarns.current} pickCharge={snapshotPickCharges.current[renderDesign.id]} gstPercent={snapshotGst.current[renderDesign.id]} rpm={snapshotRpms.current[renderDesign.id]} fullSize /></div>, document.body)}
  </>;
}

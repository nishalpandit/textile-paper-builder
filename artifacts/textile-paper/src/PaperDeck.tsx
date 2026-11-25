import './paper-deck.css';
import PaperThumbnail from './PaperThumbnail';
import PaperChoices from './PaperChoices';
import type { PaperQualityNames } from './paper-quality-names';
import type { SavedSheet } from './sheet-types';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import type { LibraryYarn } from './yarn-library-store';
import type { SalesPickCharges } from './sales-pick-charges';

export type PaperDesignSummary = { id: string; title: string; isCopy: boolean; weftCount: number; createdAt: string; updatedAt: string; sheet: SavedSheet };

type Props = {
  rpms?: Record<string, string>;
  gstPercents?: Record<string, string>;
  matching?: boolean;
  pickCharges?: SalesPickCharges;
  costYarns?: LibraryYarn[];
  overviewExportActions?: ReactNode;
  uploadingPaperIds?: string[];
  templateSheets?: Record<number, SavedSheet>;
  paperChoices: number[];
  qualityNames: PaperQualityNames;
  onQualityNameChange: (count: number, value: string) => void;
  selectedWeft: number | null;
  designs: PaperDesignSummary[];
  activeDesignId: string | null;
  editing: boolean;
  storageError: string | null;
  onChoicesChange: (choices: number[]) => string | null;
  onSelectWeft: (count: number) => void;
  onOpenDesign: (id: string) => void;
  onCopyDesign: (id: string) => void;
  onNewPaper: () => void;
  onDeleteDesign: (id: string) => void;
};

function History({ items, activeDesignId, onOpenDesign, onCopyDesign, onDeleteDesign, uploadingPaperIds = [], costYarns, pickCharges, gstPercents, rpms, matching }: { items: PaperDesignSummary[]; activeDesignId: string | null; onOpenDesign: (id: string) => void; onCopyDesign: (id: string) => void; onDeleteDesign: (id: string) => void; uploadingPaperIds?: string[]; costYarns?: LibraryYarn[]; pickCharges?: SalesPickCharges; gstPercents?: Record<string, string>; rpms?: Record<string, string>; matching?: boolean }) {
  const paperButtons = useRef(new Map<string, HTMLButtonElement>());
  const pendingFocus = useRef<string | null>(null);
  useEffect(() => {
    if (!activeDesignId || pendingFocus.current !== activeDesignId) return;
    // Opening a paper also mounts its Fill Guide. Keep keyboard focus in the
    // thumbnail list only when navigation originated here, not in the editor.
    const frame = requestAnimationFrame(() => {
      const button = paperButtons.current.get(activeDesignId);
      button?.focus({ preventScroll: true });
      button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      pendingFocus.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [activeDesignId]);
  const selectPaper = (id: string) => {
    pendingFocus.current = id;
    onOpenDesign(id);
  };
  if (!items.length) return null;
  return (
    <ol className="pd-history" tabIndex={0} aria-label="Saved design papers; use Up and Down arrows to switch papers" title="Click a paper, then use ↑ / ↓ to switch papers" data-testid="paper-history-scroll"
      onKeyDown={event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.nativeEvent.isComposing ||
          (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
        const target = event.target;
        if (!(target instanceof HTMLElement)) return;
        const button = target.closest<HTMLButtonElement>('button.pd-item');
        if (!button && target !== event.currentTarget) return;
        event.preventDefault();
        event.stopPropagation();
        const focusedIndex = items.findIndex(item => paperButtons.current.get(item.id) === button);
        const currentIndex = focusedIndex >= 0 ? focusedIndex : items.findIndex(item => item.id === activeDesignId);
        const index = currentIndex < 0 ? 0 : Math.max(0, Math.min(items.length - 1, currentIndex + (event.key === 'ArrowDown' ? 1 : -1)));
        const next = items[index];
        const nextButton = paperButtons.current.get(next.id);
        nextButton?.focus({ preventScroll: true });
        nextButton?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        if (next.id !== activeDesignId) selectPaper(next.id);
      }}>
      {items.map(d => (
        <li key={d.id} className={`pd-history-paper${d.isCopy ? ' is-copy' : ''}`}>
          <button type="button" className="pd-item" ref={button => { if (button) paperButtons.current.set(d.id, button); else paperButtons.current.delete(d.id); }}
            data-testid={`design-history-${d.id}`} aria-current={d.id === activeDesignId ? 'true' : undefined} onClick={() => selectPaper(d.id)}>
            <span className="pd-item-title">{d.title.trim() || 'Untitled design'}{d.isCopy && <span className="pd-copy-label"> (Copy)</span>}</span>
            <PaperThumbnail matching={matching} weftCount={d.weftCount} sheet={d.sheet} costYarns={costYarns} pickCharge={pickCharges?.[d.id]} gstPercent={gstPercents?.[d.id]} rpm={rpms?.[d.id]} />
          </button>
          <button type="button" className="pd-copy" data-testid={`button-copy-design-${d.id}`}
            aria-label={`Copy paper ${d.title.trim() || 'Untitled design'}`} title="Copy paper"
            onClick={() => onCopyDesign(d.id)}><Plus size={14} aria-hidden="true" /></button>
          <button type="button" className="pd-delete" data-testid={`button-delete-design-${d.id}`}
            disabled={uploadingPaperIds.includes(d.id)}
            aria-label={`Delete design ${d.title.trim() || 'Untitled design'}`} title="Delete design"
            onClick={() => onDeleteDesign(d.id)}><Trash2 size={14} aria-hidden="true" /></button>
        </li>
      ))}
    </ol>
  );
}

export default function PaperDeck(p: Props) {
  const error = p.storageError ? <div className="pd-error" role="alert" data-testid="status-storage-error">{p.storageError}</div> : null;

  if (p.editing && p.selectedWeft != null) {
    const w = p.selectedWeft;
    const items = p.designs.filter(d => d.weftCount === w);
    return (
      <aside className="pd-aside" aria-label={`${w} Weft design history`}>
        <div className="pd-aside-actions">
          <button type="button" className="btn btn-primary new-paper-button" data-testid="button-new-design" onClick={p.onNewPaper}><Plus size={14} aria-hidden="true" /> New paper</button>
        </div>
        {error}
        <History matching={p.matching} items={items} activeDesignId={p.activeDesignId} onOpenDesign={p.onOpenDesign} onCopyDesign={p.onCopyDesign} onDeleteDesign={p.onDeleteDesign} uploadingPaperIds={p.uploadingPaperIds} costYarns={p.costYarns} pickCharges={p.pickCharges} gstPercents={p.gstPercents} rpms={p.rpms} />
      </aside>
    );
  }

  const counts = p.paperChoices;
  const designCounts = p.designs.reduce<Record<number, number>>((totals, design) => {
    totals[design.weftCount] = (totals[design.weftCount] ?? 0) + 1;
    return totals;
  }, {});
  return (
    <section className="pd-deck" aria-label="Weft paper templates">
      <header className="pd-head">
        <PaperChoices selected={counts} onApply={p.onChoicesChange} />
      </header>
      {error}
      <div className="pd-columns" role="list" aria-label="Weft papers; scroll sideways to see more" title="Scroll sideways to see more Weft papers" style={{ ['--pd-count' as string]: counts.length }}>
        {counts.map(n => {
          const total = designCounts[n] ?? 0;
          return (
            <div className="pd-col" role="listitem" key={n}>
              <div className={`pd-design-count${total === 0 ? ' pd-design-count-empty' : ''}`}
                data-testid={`quality-design-count-${n}`}
                aria-label={`${total} ${total === 1 ? 'design' : 'designs'} in ${n} Weft quality`}>
                <span className="pd-design-count-number">{total}</span>
              </div>
              <input type="text" className="pd-quality-name"
                aria-label={`Quality name for ${n} Weft`} placeholder="Quality name"
                data-testid={`input-quality-${n}`} autoComplete="off"
                value={p.qualityNames[n] ?? ''} title={p.qualityNames[n] || 'Quality name'}
                onChange={e => p.onQualityNameChange(n, e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
              <button type="button" className="pd-card" data-testid={`weft-template-${n}`} aria-label={`Open ${n} Weft paper`} onClick={() => p.onSelectWeft(n)}>
                {!p.matching && <span className="pd-paper-label">{n} Weft</span>}
                <PaperThumbnail matching={p.matching} weftCount={n} sheet={p.templateSheets?.[n]} costYarns={p.costYarns} />
              </button>
            </div>
          );
        })}
      </div>
      {p.overviewExportActions && <footer className="pd-overview-export no-print">{p.overviewExportActions}</footer>}
    </section>
  );
}

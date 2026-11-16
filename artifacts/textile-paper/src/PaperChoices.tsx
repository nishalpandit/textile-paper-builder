import { useEffect, useRef, useState } from 'react';

export default function PaperChoices({ selected, onApply }: {
  selected: number[];
  onApply: (choices: number[]) => string | null;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(selected);
  const [error, setError] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => { setOpen(false); trigger.current?.focus(); };

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); setOpen(false); trigger.current?.focus(); }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div className="pd-choices" ref={root}>
      <button type="button" className="pd-btn" ref={trigger} aria-expanded={open} aria-controls="paper-choices-panel"
        data-testid="button-choose-papers" onClick={() => {
          if (open) setOpen(false);
          else { setDraft([...selected]); setError(null); setOpen(true); }
        }}>Choose papers</button>
      {open && (
        <div id="paper-choices-panel" className="pd-choices-panel">
          <fieldset>
            <legend>Show Weft papers</legend>
            <div className="pd-choices-grid">
              {Array.from({ length: 12 }, (_, i) => i + 1).map(n => (
                <label key={n}>
                  <input type="checkbox" checked={draft.includes(n)} data-testid={`checkbox-weft-${n}`}
                    onChange={e => {
                      setDraft(e.target.checked ? [...draft, n] : draft.filter(value => value !== n));
                      setError(null);
                    }} />
                  {n} Weft
                </label>
              ))}
            </div>
          </fieldset>
          {error && <p role="alert" className="pd-choices-error">{error}</p>}
          {!draft.length && !error && <p className="pd-choices-error">Select at least one paper.</p>}
          <div className="pd-choices-actions">
            <button type="button" className="pd-btn" onClick={close}>Cancel</button>
            <button type="button" className="pd-btn pd-choices-apply" disabled={!draft.length}
              onClick={() => {
                const message = onApply(draft);
                if (message) setError(message);
                else close();
              }}>Apply</button>
          </div>
        </div>
      )}
    </div>
  );
}

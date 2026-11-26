import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { getYarnSuggestions } from './yarn-library-store';
import './yarn-input.css';
import { rankYarns } from './yarn-search';

type Suggestion = ReturnType<typeof getYarnSuggestions>[number];

export default function YarnInput({ label, value, suggestions, onChange, onKeyDown = () => {}, plain = false, disabled = false, testId, libraryOnly = false }: {
  label: string;
  value: string;
  suggestions: Suggestion[];
  onChange: (value: string) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  plain?: boolean;
  disabled?: boolean;
  testId?: string;
  libraryOnly?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [position, setPosition] = useState({ left: 0, top: 0, width: 280, height: 300 });
  const ranked = useMemo(() => rankYarns(suggestions, value), [suggestions, value]);
  const matches = ranked.map(item => item.yarn);

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = input.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(Math.max(280, rect.width), window.innerWidth - 16);
      const below = window.innerHeight - rect.bottom - 10;
      const above = rect.top - 10;
      const height = Math.min(320, Math.max(80, below >= 160 || below >= above ? below : above));
      setPosition({
        left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
        top: below >= 160 || below >= above ? rect.bottom + 3 : Math.max(8, rect.top - height - 3),
        width, height,
      });
    };
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !popup.current?.contains(event.target) && event.target !== input.current) setOpen(false);
    };
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && popup.current?.contains(event.target)) return;
      place();
    };
    place();
    window.addEventListener('resize', place);
    document.addEventListener('scroll', onScroll, true);
    document.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('resize', place);
      document.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('pointerdown', outside);
    };
  }, [open]);

  useEffect(() => {
    popup.current?.querySelector<HTMLElement>(`[data-option-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function choose(yarn: Suggestion) {
    // Use the unique variant value so the existing row handler copies its Denier.
    onChange(yarn.value);
    setOpen(false);
    setActive(-1);
  }

  return <span className={plain ? 'yarn-picker-field yarn-picker-plain' : 'paper-field yarn-picker-field'}>
    {!plain && <span className="paper-field-value" aria-hidden="true" title={value}>{value || '\u00a0'}</span>}
    <input ref={input} className={plain ? 'yarn-picker-input' : 'paper-input text-left'} value={value} disabled={disabled}
      aria-label={label} role="combobox" aria-autocomplete="list" aria-expanded={open}
      aria-controls={open ? id : undefined}
      aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
      data-testid={testId ?? `input-${label.toLowerCase().replace(/\W+/g, '-')}`}
      title={value} autoComplete="off"
      onFocus={() => { setOpen(true); setActive(-1); }}
      onClick={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onChange={event => { onChange(event.target.value); setActive(-1); setOpen(true); }}
      onKeyDown={event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          setOpen(true);
          setActive(current => matches.length
            ? current < 0 ? (event.key === 'ArrowDown' ? 0 : matches.length - 1)
              : (current + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length
            : -1);
          return;
        }
        if (open && event.key === 'Escape') {
          event.preventDefault(); event.stopPropagation(); setOpen(false); return;
        }
        if (open && event.key === 'Enter' && matches[active]) {
          event.preventDefault(); choose(matches[active]); return;
        }
        if (event.key === 'Tab' || event.key === 'Enter') setOpen(false);
        onKeyDown(event);
      }} />
    {open && createPortal(
      <div ref={popup} className="yarn-picker-popup no-print" style={{
        left: position.left, top: position.top, width: position.width, maxHeight: position.height,
      }}>
        <div className="yarn-picker-heading" aria-hidden="true"><span>D / F / TPM</span><span>Yarn Name</span></div>
        <div role="listbox" id={id} aria-label="Yarn Library suggestions" className="yarn-picker-options">
          {matches.map((yarn, index) => <div key={yarn.id} id={`${id}-${index}`} role="option"
            aria-selected={active === index} data-option-index={index} className="yarn-picker-option"
            onPointerDown={event => event.preventDefault()}
            onClick={() => choose(yarn)}>
            <span>{yarn.denier ?? '—'} / {yarn.filament || '—'} / {yarn.tpm || '—'}</span><span>{yarn.name}{ranked[index].approximate && <small className="yarn-picker-approximate">Similar spelling — select to use</small>}</span>
          </div>)}
          {!matches.length && <div className="yarn-picker-empty">{libraryOnly ? 'No matching yarns. Check the spelling or add the yarn in Yarn Library.' : 'No matching yarns. Check the spelling or enter a name manually.'}</div>}
        </div>
      </div>, document.body)}
  </span>;
}

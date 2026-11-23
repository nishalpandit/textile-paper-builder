import { useEffect, useMemo, useRef, useState } from 'react';
import { accountStorage as localStorage } from './account-storage';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Lightbulb, X } from 'lucide-react';
import { buildFillSteps, resolveFillStep } from './fill-guide-steps';
import { shouldDeferYarnEnter } from './spreadsheet-navigation';
import './fill-guide.css';

const preferenceKey = 'loom-fill-guide';
const initialOpen = () => {
  try { return localStorage.getItem(preferenceKey) !== 'off'; } catch { return true; }
};

export default function FillGuide({ warpIds, weftIds, paused, available = true }: { warpIds: string[]; weftIds: string[]; paused: boolean; available?: boolean }) {
  const [open, setOpen] = useState(() => available && initialOpen());
  const [stepId, setStepId] = useState('design');
  const trigger = useRef<HTMLButtonElement>(null);
  const warpKey = JSON.stringify(warpIds);
  const weftKey = JSON.stringify(weftIds);
  const steps = useMemo(() => buildFillSteps(JSON.parse(warpKey), JSON.parse(weftKey)), [warpKey, weftKey]);
  const previousSteps = useRef(steps);
  const index = resolveFillStep(steps, previousSteps.current, stepId);
  const step = steps[index];
  const active = open && !paused;
  const close = () => {
    setOpen(false);
    try { localStorage.setItem(preferenceKey, 'off'); } catch { /* Optional preference only. */ }
    trigger.current?.focus();
  };
  const move = (direction: number) => {
    if (index + direction >= steps.length) close();
    else setStepId(steps[Math.max(0, index + direction)].id);
  };

  useEffect(() => {
    previousSteps.current = steps;
    if (stepId !== step.id) setStepId(step.id);
  }, [steps, stepId, step.id]);

  useEffect(() => {
    if (!active || !available) return;
    const target = document.querySelector<HTMLElement>(step.selector);
    if (!target) return;
    const highlight = target.closest<HTMLElement>('td') ?? target;
    const previousDescription = target.getAttribute('aria-describedby');
    highlight.classList.add('fill-guide-glow');
    target.setAttribute('aria-describedby', [previousDescription, 'fill-guide-help'].filter(Boolean).join(' '));
    target.focus({ preventScroll: true });
    const rect = highlight.getBoundingClientRect();
    if (rect.top < 10 || rect.bottom > window.innerHeight - 175) {
      highlight.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
    }
    return () => {
      highlight.classList.remove('fill-guide-glow');
      if (previousDescription === null) target.removeAttribute('aria-describedby');
      else target.setAttribute('aria-describedby', previousDescription);
    };
  }, [active, available, step.selector, steps]);

  useEffect(() => {
    if (!active || !available) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (!(target instanceof HTMLElement) || !target.matches(step.selector)) return;
      // The yarn picker must accept its highlighted variant before the guide
      // advances; Escape closes the picker first, not the entire guide.
      if (target.getAttribute('role') === 'combobox' && target.getAttribute('aria-expanded') === 'true' &&
          (event.key === 'Escape' || (event.key === 'Enter' && target.hasAttribute('aria-activedescendant')))) return;
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return; }
      if (event.key !== 'Enter' || !(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
      // Preserve native yarn suggestion acceptance before advancing the guide.
      if (!event.shiftKey && target instanceof HTMLInputElement && target.list && shouldDeferYarnEnter(
        target.value, Array.from(target.list.options, (option) => option.value), target.dataset.acceptedYarn,
      )) return;
      event.preventDefault();
      event.stopPropagation();
      move(event.shiftKey ? -1 : 1);
    };
    const onFocus = (event: FocusEvent) => {
      if (!(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) return;
      const found = steps.find((item) => (event.target as HTMLElement).matches(item.selector));
      if (found) setStepId(found.id);
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocus);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('focusin', onFocus);
    };
  }, [active, available, index, step.selector, steps]);

  return (
    <>
      <button ref={trigger} type="button" className="fill-guide-toggle" aria-expanded={active} aria-controls="fill-guide-panel"
        onClick={() => { if (open) close(); else { setStepId('design'); setOpen(true); } }} data-testid="button-fill-guide">
        <Lightbulb size={14} aria-hidden="true" /> Fill guide
      </button>
      {active && createPortal(<aside id="fill-guide-panel" className="fill-guide-panel no-print" aria-label="Sheet filling guide" data-testid="fill-guide-panel">
        <div className="fill-guide-heading">
          <span>FILL GUIDE {available && <small>{index + 1} / {steps.length}</small>}</span>
          <button type="button" aria-label="Close fill guide" onClick={close}><X size={15} /></button>
        </div>
        {!available ? <div className="fill-guide-copy" aria-live="polite">
          <strong>पहले अपना पेपर खोलें</strong>
          <p>Designer में किसी छोटे Weft पेपर पर क्लिक करें। फिर Fill guide दबाएँ—यह उसी पेपर की जानकारी एक-एक खाने में भरने में मदद करेगा।</p>
        </div> : <>
        <div className="fill-guide-copy" aria-live="polite">
          <strong>{step.title}</strong>
          <p id="fill-guide-help">{step.help}</p>
        </div>
        <div className="fill-guide-controls">
          <button type="button" disabled={index === 0} onClick={() => move(-1)}><ChevronLeft size={13} /> Back</button>
          <span>Enter to continue</span>
          {index < steps.length - 1 && <button type="button" onClick={() => move(1)}>Skip</button>}
          <button type="button" className="fill-guide-next" onClick={() => move(1)}>{index === steps.length - 1 ? 'Finish' : 'Next'}<ChevronRight size={13} /></button>
        </div>
        <div className="fill-guide-progress" aria-hidden="true"><span style={{ width: `${(index + 1) / steps.length * 100}%` }} /></div>
        </>}
      </aside>, document.body)}
    </>
  );
}

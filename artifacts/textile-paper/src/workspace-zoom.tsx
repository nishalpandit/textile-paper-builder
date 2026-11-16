import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Minus, Plus, Scan } from 'lucide-react';

export type ZoomRequest = { mode: 'auto' | 'manual' | 'fit'; percent: number };
type ZoomContextValue = {
  request: ZoomRequest;
  percent: number;
  setPercent: (percent: number) => void;
  fit: () => void;
  reportScale: (scale: number) => void;
};
const ZoomContext = createContext<ZoomContextValue | null>(null);
export const clampZoomPercent = (percent: number) => Math.min(300, Math.max(10, Math.round(Number.isFinite(percent) ? percent : 100)));

export function WorkspaceZoomProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ZoomRequest>({ mode: 'auto', percent: 100 });
  const [percent, setDisplayedPercent] = useState(100);
  const setPercent = useCallback((value: number) => {
    const next = clampZoomPercent(value);
    setDisplayedPercent(next);
    setRequest({ mode: 'manual', percent: next });
  }, []);
  const fit = useCallback(() => setRequest({ mode: 'fit', percent: 100 }), []);
  const reportScale = useCallback((scale: number) => setDisplayedPercent(Math.round(scale * 100)), []);
  return <ZoomContext.Provider value={{ request, percent, setPercent, fit, reportScale }}>{children}</ZoomContext.Provider>;
}

export function useWorkspaceZoom() {
  const context = useContext(ZoomContext);
  if (!context) throw new Error('WorkspaceZoomProvider is required.');
  return context;
}

export function WorkspaceZoomControls() {
  const { request, percent, setPercent, fit } = useWorkspaceZoom();
  return <section className="workspace-zoom-controls" aria-label="Workspace zoom">
    <span className="workspace-zoom-label">Zoom</span>
    <div className="workspace-zoom-buttons">
      <button type="button" aria-label="Zoom out" data-testid="button-zoom-out" disabled={percent <= 10} onClick={() => setPercent(percent - 10)}><Minus size={14} /></button>
      <input type="range" min="10" max="300" step="1" value={clampZoomPercent(percent)} aria-label="Zoom level" data-testid="zoom-slider" onChange={event => setPercent(Number(event.currentTarget.value))} />
      <button type="button" aria-label="Zoom in" data-testid="button-zoom-in" disabled={percent >= 300} onClick={() => setPercent(percent + 10)}><Plus size={14} /></button>
      <output aria-live="polite" data-testid="zoom-percent">{percent}%</output>
    </div>
    <button type="button" className="workspace-fit-button" data-testid="button-fit-screen" aria-pressed={request.mode === 'fit'} onClick={fit}><Scan size={13} /> Fit screen</button>
  </section>;
}

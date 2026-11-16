import { useEffect, useRef, type ReactNode } from 'react';
import { useWorkspaceZoom } from './workspace-zoom';

type PaperFitMode = 'width' | 'page' | 'manual';

/** Keep the 720px report geometry intact; scale only its on-screen display. */
export function paperDisplaySize(contentWidth: number, scrollbarWidth = 0, mode: PaperFitMode = 'width', paneHeight = 1042, contentHeight = 1040, percent = 100) {
  const width = Math.max(mode === 'width' ? 720 + scrollbarWidth : 240, contentWidth - 150);
  const scale = mode === 'page'
    ? Math.max(0.01, Math.min((width - scrollbarWidth) / 720, Math.max(1, paneHeight - 2) / Math.max(1, contentHeight)))
    : mode === 'manual' ? percent / 100 : Math.max(1, (width - scrollbarWidth) / 720);
  return { scale, width };
}

export function observePaperDisplay(element: HTMLElement, mode: PaperFitMode = 'width', percent = 100, reportScale?: (scale: number) => void) {
  const pane = element.querySelector<HTMLElement>('.paper-scroll-pane');
  const paper = element.querySelector<HTMLElement>('[data-testid="production-sheet"]');
  const designFiles = element.querySelector<HTMLElement>('.design-files');
  let measuredWidth = 0;
  let measuredPaneHeight = 0;
  let measuredContentHeight = 0;
  let frame: number | undefined;
  let disposed = false;
  const appliedScale = () => {
    const scale = Number(element.style.getPropertyValue?.('--paper-display-scale'));
    return Number.isFinite(scale) && scale > 0 ? scale : 1;
  };
  const fitContentHeight = () => {
    if (!paper) return 1040;
    const paperRect = paper.getBoundingClientRect?.();
    const filesRect = designFiles?.getBoundingClientRect?.();
    if (paperRect) {
      const bottom = filesRect?.bottom ?? paperRect.bottom;
      return Math.max(1, (bottom - paperRect.top) / appliedScale());
    }
    return Math.max(1, paper.offsetHeight);
  };
  const observer = new ResizeObserver((entries) => {
    if (disposed) return;
    const width = entries.find(entry => entry.target === element)?.contentRect.width ?? measuredWidth;
    if (!Number.isFinite(width) || width <= 0) return;
    const paneHeight = pane?.clientHeight ?? 1042;
    const contentHeight = mode === 'page' ? fitContentHeight() : (paper?.offsetHeight ?? 1040);
    const changed = Math.abs(width - measuredWidth) >= 0.5 ||
      (mode === 'page' && (Math.abs(paneHeight - measuredPaneHeight) >= 1 || Math.abs(contentHeight - measuredContentHeight) >= 1));
    if (!changed) return;
    measuredWidth = width;
    measuredPaneHeight = paneHeight;
    measuredContentHeight = contentHeight;
    if (frame !== undefined) return;
    // Never mutate the observed layout during ResizeObserver notification delivery.
    frame = requestAnimationFrame(() => {
      frame = undefined;
      if (disposed) return;
      const scrollbarWidth = pane ? Math.max(0, pane.offsetWidth - pane.clientWidth) : 0;
      const size = paperDisplaySize(measuredWidth, scrollbarWidth, mode, measuredPaneHeight, measuredContentHeight, percent);
      element.style.setProperty('--paper-display-scale', String(size.scale));
      element.style.setProperty('--paper-display-width', `${size.width}px`);
      reportScale?.(size.scale);
      if (mode === 'page' && pane) {
        pane.scrollTop = 0;
        pane.scrollLeft = 0;
      }
    });
  });
  observer.observe(element);
  if (mode === 'page') {
    if (pane) observer.observe(pane);
    if (paper) observer.observe(paper);
    if (designFiles) observer.observe(designFiles);
  }
  return () => {
    disposed = true;
    observer.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
  };
}

export default function PaperEditorViewport({ hidden, children }: { hidden: boolean; children: ReactNode }) {
  const viewport = useRef<HTMLElement>(null);
  const { request, reportScale } = useWorkspaceZoom();
  const mode: PaperFitMode = request.mode === 'fit' ? 'page' : request.mode === 'manual' ? 'manual' : 'width';

  useEffect(() => {
    const element = viewport.current;
    if (!element || hidden) return;
    return observePaperDisplay(element, mode, request.percent, reportScale);
  }, [mode, request.percent, hidden, reportScale]);

  return <main ref={viewport} className="main-wrap" data-paper-fit={mode} hidden={hidden}>{children}</main>;
}

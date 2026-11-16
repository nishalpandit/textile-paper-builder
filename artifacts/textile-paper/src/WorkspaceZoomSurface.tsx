import { useEffect, useRef, type ReactNode } from 'react';
import { useWorkspaceZoom, type ZoomRequest } from './workspace-zoom';

export function surfaceDisplayScale(request: ZoomRequest, width: number, height: number, contentWidth: number, contentHeight: number) {
  if (request.mode === 'manual') return request.percent / 100;
  if (request.mode === 'auto') return 1;
  return Math.max(0.01, Math.min(1, width / Math.max(1, contentWidth), Math.max(1, height - 2) / Math.max(1, contentHeight)));
}

/** Reusable for Sales, the chooser and future workspace options; never scales navigation. */
export default function WorkspaceZoomSurface({ children, className, labelledBy }: { children: ReactNode; className: string; labelledBy?: string }) {
  const viewport = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const { request, reportScale } = useWorkspaceZoom();

  useEffect(() => {
    const host = viewport.current;
    const body = content.current;
    if (!host || !body) return;
    let width = 0;
    let height = 0;
    let naturalHeight = 0;
    let frame: number | undefined;
    let disposed = false;
    const observer = new ResizeObserver(entries => {
      if (disposed) return;
      const entry = entries.find(item => item.target === host);
      const nextWidth = entry?.contentRect.width ?? width;
      const nextHeight = entry?.contentRect.height ?? height;
      if (nextWidth <= 0 || nextHeight <= 0) return;
      const nextNaturalHeight = body.offsetHeight;
      const changed = Math.abs(nextWidth - width) >= 0.5 || Math.abs(nextHeight - height) >= 1 ||
        (request.mode === 'fit' && Math.abs(nextNaturalHeight - naturalHeight) >= 1);
      if (!changed) return;
      width = nextWidth;
      height = nextHeight;
      naturalHeight = nextNaturalHeight;
      if (frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        if (disposed) return;
        body.style.width = `${width}px`;
        const scale = surfaceDisplayScale(request, width, height, Math.max(body.offsetWidth, body.scrollWidth), body.offsetHeight);
        body.style.zoom = String(scale);
        reportScale(scale);
        if (request.mode === 'fit') {
          host.scrollTop = 0;
          host.scrollLeft = 0;
        }
      });
    });
    observer.observe(host);
    if (request.mode === 'fit') observer.observe(body);
    return () => {
      disposed = true;
      observer.disconnect();
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [request.mode, request.percent, reportScale]);

  return <main ref={viewport} className={`workspace-zoom-surface ${className}`} data-zoom-mode={request.mode} aria-labelledby={labelledBy}>
    <div ref={content} className="workspace-zoom-content">{children}</div>
  </main>;
}

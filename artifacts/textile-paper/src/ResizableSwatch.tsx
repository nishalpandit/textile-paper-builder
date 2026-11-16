import { useEffect, useRef, useState, type PointerEvent } from 'react';
import './resizable-swatch.css';

const handles = [
  ['top-left', -1, -1], ['top', 0, -1], ['top-right', 1, -1],
  ['right', 1, 0], ['bottom-right', 1, 1], ['bottom', 0, 1],
  ['bottom-left', -1, 1], ['left', -1, 0],
] as const;
const clamp = (value: number, maximum: number) => Math.max(10, Math.min(maximum, Math.round(value)));

export default function ResizableSwatch({ src, scale, scaleY, onScale, onReplace }: {
  src: string; scale: number; scaleY: number; onScale: (width: number, height: number) => void; onReplace: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; scale: number; scaleY: number; factorX: number; factorY: number } | null>(null);
  const [selected, setSelected] = useState(true);
  const [box, setBox] = useState({ width: 648, height: 470 });
  const [natural, setNatural] = useState({ width: 1, height: 1 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setBox({ width: entry.contentRect.width, height: entry.contentRect.height }));
    if (stage.current) observer.observe(stage.current);
    const dismiss = (event: globalThis.PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setSelected(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => { observer.disconnect(); document.removeEventListener('pointerdown', dismiss); };
  }, []);

  const fit = Math.min((box.width - 2) / natural.width, (box.height - 2) / natural.height);
  const maxX = (box.width - 2) / (natural.width * fit) * 100;
  const maxY = (box.height - 2) / (natural.height * fit) * 100;
  const currentX = Math.min(scale, maxX);
  const currentY = Math.min(scaleY, maxY);
  const width = natural.width * fit * currentX / 100;
  const height = natural.height * fit * currentY / 100;
  const resize = (x: number, y: number, ratio: number, initialX = currentX, initialY = currentY) => {
    if (x && y) {
      const bounded = Math.max(10 / Math.min(initialX, initialY), Math.min(ratio, maxX / initialX, maxY / initialY));
      onScale(initialX * bounded, initialY * bounded);
    } else {
      onScale(x ? clamp(initialX * ratio, maxX) : initialX, y ? clamp(initialY * ratio, maxY) : initialY);
    }
  };
  const startResize = (event: PointerEvent<HTMLButtonElement>, x: number, y: number) => {
    event.preventDefault();
    const rect = stage.current!.getBoundingClientRect();
    drag.current = {
      x: event.clientX, y: event.clientY, vx: x * width / 2, vy: y * height / 2, scale: currentX, scaleY: currentY,
      factorX: box.width / rect.width, factorY: box.height / rect.height,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveResize = (event: PointerEvent<HTMLButtonElement>) => {
    const start = drag.current;
    if (!start) return;
    const dx = (event.clientX - start.x) * start.factorX;
    const dy = (event.clientY - start.y) * start.factorY;
    const ratio = 1 + (dx * start.vx + dy * start.vy) / (start.vx ** 2 + start.vy ** 2);
    resize(start.vx, start.vy, ratio, start.scale, start.scaleY);
  };

  return (
    <div ref={root} className="resizable-swatch" onKeyDown={(event) => { if (event.key === 'Escape') setSelected(false); }}>
      <div ref={stage} className="swatch-edit-stage">
        <div className="swatch-frame has-image" role="button" tabIndex={0} aria-label="Select design image" data-testid="swatch-preview"
          onClick={() => setSelected(true)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(true); } }}>
          <img src={src} alt="Uploaded textile design swatch" draggable={false}
            style={{ inset: 'auto', left: '50%', top: '50%', width, height, objectFit: 'fill', transform: 'translate(-50%, -50%)' }}
            onLoad={(event) => setNatural({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} />
        </div>
        {selected && <div className="swatch-selection no-print" style={{ width, height }} data-testid="swatch-selection">
          {handles.map(([name, x, y]) => <button key={name} type="button" className={`swatch-handle handle-${name}`} aria-label={`Resize image ${name}`}
            style={{ left: `${(x + 1) * 50}%`, top: `${(y + 1) * 50}%` }}
            onPointerDown={(event) => startResize(event, x, y)} onPointerMove={moveResize}
            onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
            onLostPointerCapture={() => { drag.current = null; }}
            onKeyDown={(event) => {
              if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
              event.preventDefault();
              const step = (event.key === 'ArrowUp' || event.key === 'ArrowRight' ? 1 : -1) * (event.shiftKey ? 10 : 1);
              resize(x, y, 1 + step / (x ? currentX : currentY));
            }} />)}
        </div>}
      </div>
      {selected && <div className="swatch-object-tools no-print">
        <button type="button" onClick={onReplace}>Change image</button>
        <button type="button" onClick={() => onScale(100, 100)}>Fit</button>
        <span>W {Math.round(currentX)}% · H {Math.round(currentY)}%</span>
      </div>}
    </div>
  );
}

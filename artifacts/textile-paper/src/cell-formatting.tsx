import {
  Children, Fragment, cloneElement, createContext, isValidElement,
  useContext, useEffect, useRef, useState,
  type CSSProperties, type HTMLAttributes, type ReactElement, type ReactNode,
  type TableHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import './cell-formatting.css';

export type CellFormat = { backgroundColor?: string; color?: string };
export type CellFormats = Record<string, CellFormat>;
type MenuTarget = { key: string; x: number; y: number; element: HTMLElement };
type FormattingContext = {
  formats: CellFormats;
  selected: string | null;
  open: (key: string, element: HTMLElement, x: number, y: number) => void;
};
const Formatting = createContext<FormattingContext | null>(null);
const palette = ['#ffffff', '#000000', '#f5f5f5', '#c00000', '#ff0000', '#ff9900',
  '#ffff00', '#ffe39b', '#92d050', '#00b050', '#00b0f0', '#4472c4',
  '#7030a0', '#e4dfec', '#f4cccc', '#d9ead3'];

export function updateCellFormat(previous: CellFormats, key: string, property: keyof CellFormat, value?: string): CellFormats {
  const style = { ...previous[key] };
  if (value === undefined) delete style[property];
  else style[property] = value;
  const next = { ...previous };
  if (Object.keys(style).length) next[key] = style;
  else delete next[key];
  return next;
}

function useFormatting() {
  const value = useContext(Formatting);
  if (!value) throw new Error('Cell formatting requires CellFormattingProvider.');
  return value;
}

export function CellFormattingProvider({ formats, onFormatsChange, children }: {
  formats: CellFormats;
  onFormatsChange: (update: (previous: CellFormats) => CellFormats) => void;
  children: ReactNode;
}) {
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = (restoreFocus = false) => {
    if (restoreFocus) menu?.element.focus({ preventScroll: true });
    setMenu(null);
  };

  useEffect(() => {
    if (!menu) return;
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !menuRef.current?.contains(event.target)) setMenu(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        menu.element.focus({ preventScroll: true });
        setMenu(null);
      }
    };
    const scroll = (event: Event) => {
      if (!(event.target instanceof Node) || !menuRef.current?.contains(event.target)) setMenu(null);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', scroll);
    menuRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', scroll);
    };
  }, [menu?.key]);

  const change = (property: keyof CellFormat, value?: string) => {
    if (!menu) return;
    onFormatsChange((previous) => updateCellFormat(previous, menu.key, property, value));
  };
  const active = menu ? formats[menu.key] ?? {} : {};

  return (
    <Formatting.Provider value={{
      formats, selected: menu?.key ?? null,
      open: (key, element, x, y) => setMenu({ key, element, x, y }),
    }}>
      {children}
      {menu && createPortal(
        <div ref={menuRef} className="cell-format-menu no-print" role="dialog"
          aria-label="Cell fill and text color"
          data-testid="cell-format-menu"
          onContextMenu={(event) => event.preventDefault()}
          style={{
            left: Math.max(8, Math.min(menu.x, window.innerWidth - 286)),
            top: Math.max(8, Math.min(menu.y, window.innerHeight - 440)),
          }}>
          <div className="cell-format-title">
            <strong>Format Cell</strong>
            <button type="button" aria-label="Close color menu" onClick={() => close(true)}>×</button>
          </div>
          {(['backgroundColor', 'color'] as const).map((property) => (
            <fieldset key={property} className="cell-format-section">
              <legend>{property === 'backgroundColor' ? 'Fill Color' : 'Text Color'}</legend>
              <div className="cell-color-grid">
                {palette.map((color) => (
                  <button key={color} type="button"
                    aria-label={`${property === 'backgroundColor' ? 'Fill' : 'Text'} ${color}`}
                    aria-pressed={active[property] === color}
                    title={color}
                    data-testid={`${property}-${color.slice(1)}`}
                    className="cell-color-swatch"
                    style={{ backgroundColor: color }}
                    onClick={() => change(property, color)} />
                ))}
              </div>
              <div className="cell-color-custom">
                <label>
                  Custom Color
                  <input type="color"
                    aria-label={property === 'backgroundColor' ? 'Custom fill color' : 'Custom text color'}
                    value={active[property]?.startsWith('#') ? active[property] : property === 'color' ? '#000000' : '#ffffff'}
                    onChange={(event) => change(property, event.target.value)} />
                </label>
                <button type="button" onClick={() => change(property, property === 'backgroundColor' ? 'transparent' : undefined)}>
                  {property === 'backgroundColor' ? 'No Fill' : 'Default Text Color'}
                </button>
              </div>
            </fieldset>
          ))}
          <button className="cell-format-reset" type="button" onClick={() => {
            onFormatsChange((previous) => {
              const next = { ...previous };
              delete next[menu.key];
              return next;
            });
          }}>Restore Original Colors</button>
          <p>Colors save automatically. Press Esc to close.</p>
        </div>,
        document.body,
      )}
    </Formatting.Provider>
  );
}

export function getCellFormattingProps(context: FormattingContext, key: string, style?: CSSProperties) {
  return {
    'data-format-key': key,
    'data-format-selected': context.selected === key || undefined,
    tabIndex: 0,
    style: { ...style, ...context.formats[key] },
    onContextMenu: (event: React.MouseEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      context.open(key, event.currentTarget, event.clientX, event.clientY);
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
      event.preventDefault();
      event.stopPropagation();
      const rect = event.currentTarget.getBoundingClientRect();
      context.open(key, event.currentTarget, rect.left, rect.bottom);
    },
  };
}

// Flatten conditional fragments so a cell keeps the same column key regardless
// of whether a row contains labels or blank cells.
function flatten(nodes: ReactNode): ReactNode[] {
  const result: ReactNode[] = [];
  Children.forEach(nodes, (node) => {
    if (isValidElement<{ children?: ReactNode }>(node) && node.type === Fragment) {
      result.push(...flatten(node.props.children));
    } else if (node !== null && node !== undefined && typeof node !== 'boolean') {
      result.push(node);
    }
  });
  return result;
}

export function FormattedTable({ tableId, children, ...props }: TableHTMLAttributes<HTMLTableElement> & { tableId: string }) {
  const context = useFormatting();
  const decorate = (nodes: ReactNode, path: string): ReactNode =>
    Children.map(nodes, (node, index) => {
      if (!isValidElement<{ children?: ReactNode }>(node)) return node;
      if (node.type === 'tr') {
        const row = String(node.key ?? `${path}-${index}`);
        return cloneElement(node, {}, flatten(node.props.children).map((cell, column) => {
          if (!isValidElement<HTMLAttributes<HTMLElement>>(cell) || !['td', 'th'].includes(String(cell.type))) return cell;
          const key = `${tableId}:${row}:${column}`;
          return cloneElement(cell as ReactElement<HTMLAttributes<HTMLElement>>, {
            ...getCellFormattingProps(context, key, cell.props.style), key,
          });
        }));
      }
      if (['thead', 'tbody', 'tfoot'].includes(String(node.type))) {
        return cloneElement(node, {}, decorate(node.props.children, `${path}-${node.type}-${index}`));
      }
      return node;
    });
  return <table {...props}>{decorate(children, tableId)}</table>;
}

export function FormatBox({ formatKey, children, style, ...props }: HTMLAttributes<HTMLSpanElement> & { formatKey: string }) {
  const context = useFormatting();
  return <span {...props} {...getCellFormattingProps(context, formatKey, style)}>{children}</span>;
}

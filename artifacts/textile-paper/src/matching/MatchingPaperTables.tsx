import type { ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { FormattedTable } from '../cell-formatting';
import type { SavedSheet, YarnRow } from '../sheet-types';
import './matching-paper.css';

type Kind = 'warp' | 'weft';
type Props = {
  sheet?: SavedSheet;
  warp: YarnRow[];
  weft: YarnRow[];
  renderField?: (kind: Kind, row: YarnRow, index: number, field: 'marker' | 'denier' | 'yarn') => ReactNode;
  onAdd?: (kind: Kind) => void;
  onRemove?: (kind: Kind, id: string) => void;
};

/** Same paper and saved rows, with only Matching's row labels, Denier and Yarn. */
export default function MatchingPaperTables({ sheet, warp, weft, renderField, onAdd, onRemove }: Props) {
  return <div className="matching-paper-tables">
    {(['warp', 'weft'] as const).map(kind => {
      const rows = kind === 'warp' ? warp : weft;
      const label = kind === 'warp' ? 'Warp' : 'Weft';
      const content = <>
        <colgroup>{[12, 10, 20, 58].map((width, i) => <col key={i} style={{ width: `${width}%` }} />)}</colgroup>
        {kind === 'warp' && <thead><tr><th colSpan={2}></th><th>Denier</th><th className="yarn-heading">YARN</th></tr></thead>}
        <tbody>{rows.map((row, index) => {
          const value = (field: 'marker' | 'denier' | 'yarn') => renderField ? renderField(kind, row, index, field)
            : field === 'marker' ? (kind === 'weft' ? row.rowLabel ?? String(index + 1)
              : index === 0 ? sheet?.details.warp ?? '1' : row.marker) : row[field];
          const style = (column: number) => sheet?.cellFormats[`${kind}:${row.id}:${column}`];
          return <tr key={row.id} data-testid={`row-${kind}-${row.id}`}>
            <td className="subhead row-add-anchor" style={style(0)}>
              {index === 0 && <>{label.toUpperCase()}{onAdd && <button className="paper-row-add no-print" type="button"
                aria-label={`Add ${label} row`} data-testid={`button-add-${kind}`}
                disabled={kind === 'weft' && rows.length >= 12} onClick={() => onAdd(kind)}><Plus size={13} /></button>}</>}
            </td>
            <td style={style(1)}>{value('marker')}</td>
            <td style={style(2)}>{value('denier')}</td>
            <td className="row-yarn matching-yarn-cell" style={style(3)}>{value('yarn')}
              {onRemove && <button className="paper-row-remove no-print" type="button" aria-label={`Remove ${kind} row ${index + 1}`}
                data-testid={`button-remove-${kind}-${row.id}`} onClick={() => onRemove(kind, row.id)}><Trash2 size={12} /></button>}
            </td>
          </tr>;
        })}</tbody>
      </>;
      return renderField
        ? <FormattedTable key={kind} tableId={kind} className="sheet-table matching-yarn-table" aria-label={`${label} matching yarns`}>{content.props.children}</FormattedTable>
        : <table key={kind} className="sheet-table matching-yarn-table" aria-label={`${label} matching yarns`}>{content}</table>;
    })}
  </div>;
}

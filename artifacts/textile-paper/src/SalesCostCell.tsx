import type { YarnRow } from './sheet-types';
import type { LibraryYarn } from './yarn-library-store';
import { salesYarnCost } from './sales-yarn-cost';

// Keep the width/height label intact; take the extra column's room from the other numeric/yarn cells.
export const salesPaperColumnWidths = [24.5, 8, 5.5, 8, 21.51, 6.49, 9.48, 9.02, 7.5];

export default function SalesCostCell({ row, wpm, yarns, label }: {
  row: Pick<YarnRow, 'yarn' | 'denier'>; wpm: string | number | null; yarns: LibraryYarn[]; label: string;
}) {
  const cost = salesYarnCost(row, wpm, yarns);
  return <td className="sales-cost-cell" title={cost.reason}>
    <output aria-label={label} data-testid={`sales-cost-${label.replaceAll(' ', '-')}`}>
      {cost.value === null ? '—' : cost.value.toFixed(2)}
    </output>
  </td>;
}

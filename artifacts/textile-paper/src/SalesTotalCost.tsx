import type { SavedSheet } from './sheet-types';
import type { LibraryYarn } from './yarn-library-store';
import { salesPaperCost } from './sales-yarn-cost';

export default function SalesTotalCost({ sheet, yarns }: { sheet: SavedSheet; yarns: LibraryYarn[] }) {
  const cost = salesPaperCost(sheet, yarns);
  return <output className="sales-total-cost" aria-label="Total yarn cost per metre"
    data-testid="sales-total-cost" title={cost.reason}>{cost.value === null ? '—' : cost.value.toFixed(2)}</output>;
}

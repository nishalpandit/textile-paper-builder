import type { ReactNode } from 'react';
import { calculateWeavingCharge } from './sales-pick-charges';

export default function SalesPickChargeLine({ rate, averagePick, children }: {
  rate?: string;
  averagePick: number | null;
  children?: ReactNode;
}) {
  const charge = calculateWeavingCharge(rate, averagePick);
  return <div className="total-line sales-pick-charge-line">
    <span><span className="sales-add-symbol" aria-hidden="true">+</span> Pick Charge</span><span /><span /><span />
    <div className="sales-pick-rate-cell">
      {children ?? <span>{rate || '—'}</span>}
    </div>
    <output className="sales-weaving-cost" aria-label="Weaving charge per metre"
      data-testid="sales-weaving-cost" title={charge.reason}>
      {charge.value === null ? '—' : charge.value.toFixed(2)}
    </output>
  </div>;
}

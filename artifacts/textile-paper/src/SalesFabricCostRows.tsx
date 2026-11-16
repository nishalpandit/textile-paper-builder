import type { ReactNode } from 'react';
import type { SavedSheet } from './sheet-types';
import type { LibraryYarn } from './yarn-library-store';
import { salesPaperCost } from './sales-yarn-cost';
import { calculateWeavingCharge } from './sales-pick-charges';
import { calculateFabricCost, resolveFabricGst } from './sales-fabric-pricing';
import { hourlyProduction } from './hourly-production';

export default function SalesFabricCostRows({ sheet, yarns, rate, averagePick, gstPercent, rpm, onRpmChange, rpmDisabled, children }: {
  sheet: SavedSheet; yarns: LibraryYarn[]; rate?: string; averagePick: number | null; gstPercent?: string; rpm?: string; onRpmChange?: (value: string) => void; rpmDisabled?: boolean; children?: ReactNode;
}) {
  const effectiveGst = resolveFabricGst(gstPercent);
  const result = calculateFabricCost(salesPaperCost(sheet, yarns).value, calculateWeavingCharge(rate, averagePick).value, effectiveGst);
  const amount = (value: number | null) => value === null ? '—' : value.toFixed(2);
  return <>
    <div className="total-line sales-fabric-cost-row">
      <span>Fabric Cost</span><span /><span /><span />
      <output className="sales-weaving-cost" aria-label="Fabric cost before GST" data-testid="sales-fabric-subtotal">{amount(result.subtotal)}</output>
    </div>
    <div className="total-line sales-gst-row">
      <span><span className="sales-add-symbol" aria-hidden="true">+</span> GST</span><span /><span /><span />
      <div className="sales-pick-rate-cell sales-gst-input">{children ?? <span>{effectiveGst || '—'}</span>}<span className="sales-gst-suffix">%</span></div>
      <output className="sales-weaving-cost" aria-label="Fabric GST amount per metre" data-testid="sales-fabric-gst" title={result.reason}>{amount(result.gstAmount)}</output>
    </div>
    <div className="total-line sales-fabric-cost-row sales-fabric-final">
      <span>Total Fabric Cost</span><span /><span /><span />
      <output className="sales-weaving-cost" aria-label="Total fabric cost per metre" data-testid="sales-fabric-total" title={result.reason}>{amount(result.total)}</output>
    </div>
    <div className="sales-production-row">
      <label>RPM {onRpmChange
        ? <input className="paper-field" aria-label="Loom RPM" inputMode="decimal" placeholder="Enter RPM" value={rpm ?? ''} disabled={rpmDisabled} onChange={event => onRpmChange(event.target.value)} />
        : <span>{rpm || '—'}</span>}
      </label>
      <span>Production per Hour</span>
      <output aria-label="Production in metres per hour" title="RPM × 60 ÷ Average Pick × 0.0254. Estimated at continuous running, one pick per revolution.">
        {hourlyProduction(rpm, averagePick)?.toFixed(2) ?? '—'} m/hr
      </output>
    </div>
  </>;
}

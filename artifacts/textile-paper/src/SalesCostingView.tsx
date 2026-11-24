import "./sales.css";
import { calculateSalesTotal } from './sales-costing-calculations';

export type SalesCostRow = {
  key: string;
  designId: string;
  designNo: string;
  beamId: string;
  beamName: string;
  pageId: string;
  pageName: string;
  weftCount: number;
  metres: string;
  rate: number | null;
  rateReason: string;
};

export type SalesCostingViewProps = {
  rows: SalesCostRow[];
  onMetresChange: (key: string, value: string) => void;
  onOpenDesign: (row: SalesCostRow) => void;
  storageError: string | null;
};

const safeId = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, "_");

export default function SalesCostingView({ rows, onMetresChange, onOpenDesign, storageError }: SalesCostingViewProps) {

  return (
    <div className="sales-costing-view" data-testid="sales-costing-view">
      <header className="sales-head">
        <div>
          <p className="sales-eyebrow">Sales · Costing</p>
          <h1>Design costing</h1>
          <p className="sales-sub">Rate / metre is the paper’s Total Fabric Cost including GST. Enter the length in metres to calculate the total cost. All amounts are in ₹.</p>
        </div>
      </header>

      {storageError && (
        <div className="sales-error" role="alert" data-testid="sales-storage-error">
          <strong>Note:</strong> {storageError}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="sales-empty" data-testid="sales-costing-empty">
          <h2>No designs yet</h2>
          <p>Create a paper in Designer and enter its Design No. to see it in this table.</p>
        </div>
      ) : (
        <div className="sales-table-wrap" tabIndex={0} role="region" aria-label="Costing table">
          <table className="sales-table">
            <thead>
              <tr>
                <th scope="col">Design No.</th>
                <th scope="col">Rate / metre</th>
                <th scope="col">Metres</th>
                <th scope="col">Total cost</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const id = safeId(r.key);
                const label = r.designNo || "(No design number)";
                const total = calculateSalesTotal(r.rate, r.metres);
                return (
                  <tr key={r.key} data-testid={`sales-row-${id}`}>
                    <td>
                      <div className="sales-design-cell">
                        <button type="button" className="sales-open" onClick={() => onOpenDesign(r)} data-testid={`sales-open-${id}`} aria-label={`Open ${label} in Designer`}>
                          {label}
                        </button>
                        <span className="sales-context">Beam: {r.beamName} · Page: {r.pageName} · Weft: {r.weftCount}</span>
                      </div>
                    </td>
                    <td>
                      <span className="sales-rate" data-testid={`sales-rate-${id}`} title={r.rateReason}>{r.rate === null ? '—' : `₹${r.rate.toFixed(2)}`}</span>
                      {r.rate === null && <span className="sales-cost-reason">{r.rateReason}</span>}
                    </td>
                    <td>
                      <input
                        className="sales-metres"
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="any"
                        value={r.metres}
                        aria-label={`Metres for ${label} (${r.beamName} / ${r.pageName})`}
                        data-testid={`sales-metres-${id}`}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v === "" || /^\d*\.?\d*$/.test(v)) onMetresChange(r.key, v);
                        }}
                      />
                    </td>
                    <td>
                      <span className={`sales-total${total.value !== null ? ' is-priced' : ''}`} data-testid={`sales-total-${id}`} title={total.reason}>{total.value === null ? '—' : `₹${total.value.toFixed(2)}`}</span>
                      {total.value === null && <span className="sales-cost-reason">{r.rate === null ? r.rateReason : total.reason}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

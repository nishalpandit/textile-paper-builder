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
          <h1>डिज़ाइन लागत तालिका</h1>
          <p className="sales-sub">Rate / metre में पेपर का GST सहित Total Fabric Cost है। मीटर भरें — कुल लागत अपने आप निकलेगी। सभी रकम ₹ में हैं।</p>
        </div>
      </header>

      {storageError && (
        <div className="sales-error" role="alert" data-testid="sales-storage-error">
          <strong>ध्यान दें:</strong> {storageError}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="sales-empty" data-testid="sales-costing-empty">
          <h2>अभी कोई डिज़ाइन नहीं है</h2>
          <p>लागत तालिका में पंक्तियाँ देखने के लिए पहले Designer में एक पेपर बनाएँ और उसकी Design No. भरें।</p>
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
                const label = r.designNo || "(बिना नंबर)";
                const total = calculateSalesTotal(r.rate, r.metres);
                return (
                  <tr key={r.key} data-testid={`sales-row-${id}`}>
                    <td>
                      <div className="sales-design-cell">
                        <button type="button" className="sales-open" onClick={() => onOpenDesign(r)} data-testid={`sales-open-${id}`} aria-label={`Designer में ${label} खोलें`}>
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
                        aria-label={`${label} (${r.beamName} / ${r.pageName}) के मीटर`}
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

import { useCallback, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useQueryClient, type Query } from '@tanstack/react-query';
import {
  useGetYarnStock, useAddYarnPurchase, useListYarnPurchaseHistory,
  getGetYarnStockQueryKey, getListYarnPurchaseHistoryQueryKey,
  type GetYarnStock200, type YarnStockSummary,
} from '@workspace/api-client-react';
import { ChevronLeft, ChevronRight, PackagePlus, RotateCcw, X } from 'lucide-react';
import type { YarnInventoryTools } from '../yarn-inventory';
import { formatYarnName, type LibraryYarn } from '../yarn-library-store';
import './yarn-stock.css';

type Props = { ownerId: string; disabled: boolean; children: (inventory: YarnInventoryTools) => ReactNode };

function errMsg(e: unknown, fallback: string) {
  const d = (e as { data?: { error?: unknown } } | null)?.data;
  return d && typeof d.error === 'string' && d.error ? d.error : fallback;
}
const kg = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 3 });
function todayLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function showDate(s: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  return s;
}
function showStamp(s: string) {
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function parseQty(raw: string): number | string {
  const v = raw.trim();
  if (!v) return 'Enter the quantity in kilograms.';
  if (!/^\d+(\.\d{1,3})?$/.test(v)) return /^\d+\.\d{4,}$/.test(v) ? 'Use at most 3 decimal places.' : 'Enter a number such as 125.5.';
  const n = Number(v);
  if (n < 0.001) return 'Quantity must be at least 0.001 kg.';
  if (n > 1_000_000) return 'Quantity cannot exceed 1,000,000 kg.';
  return n;
}
function validDate(v: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]);
}

export default function YarnStockControls({ ownerId, disabled, children }: Props) {
  const headers = { 'X-Textile-Team': ownerId };
  const stockKey = useMemo(() => [...getGetYarnStockQueryKey(), ownerId] as const, [ownerId]);
  const stock = useGetYarnStock({ query: { queryKey: stockKey, refetchInterval: 30000 }, request: { headers } });
  const byId = useMemo(() => new Map((stock.data?.items ?? []).map(i => [i.yarnId, i])), [stock.data]);

  const [purchaseYarn, setPurchaseYarn] = useState<LibraryYarn | null>(null);
  const [historyYarn, setHistoryYarn] = useState<LibraryYarn | null>(null);

  const stockError = stock.isError && !stock.data ? errMsg(stock.error, 'Yarn stock could not be loaded.') : null;
  const tools: YarnInventoryTools = {
    stockFor: id => byId.get(id),
    loading: stock.isLoading,
    error: stockError,
    disabled,
    onPurchase: y => { if (!disabled) { setHistoryYarn(null); setPurchaseYarn(y); } },
    onHistory: y => { if (!disabled) { setPurchaseYarn(null); setHistoryYarn(y); } },
  };

  return <>
    {(stock.isLoading || stockError || (stock.isError && stock.data)) && <div className="ys-status-bar">
      {stock.isLoading && <span className="ys-muted" role="status" data-testid="status-yarn-stock-loading">Loading yarn stock…</span>}
      {stockError && <div className="ys-msg-err" style={{ margin: 0 }} role="alert" data-testid="text-yarn-stock-error">{stockError} Stock figures are hidden until they load.</div>}
      {stock.isError && stock.data && <span className="ys-muted" role="status" data-testid="text-yarn-stock-stale">Stock could not be refreshed. Showing the last loaded figures.</span>}
      {stock.isError && <button type="button" className="ys-btn" disabled={stock.isFetching} onClick={() => void stock.refetch()} data-testid="button-retry-yarn-stock">
        <RotateCcw size={14} aria-hidden /> {stock.isFetching ? 'Retrying…' : 'Try again'}
      </button>}
    </div>}
    {children(tools)}
    <p className="ys-muted">All stock quantities are in kilograms. Usage tracking will be connected later; Used is currently 0 kg.</p>
    {disabled && <p className="ys-muted">Save company library changes before adding purchases or opening yarn history.</p>}
    {purchaseYarn && <PurchaseDialog key={purchaseYarn.id} ownerId={ownerId} yarn={purchaseYarn} stockKey={stockKey} onClose={() => setPurchaseYarn(null)} />}
    {historyYarn && <HistoryDialog key={historyYarn.id} ownerId={ownerId} yarn={historyYarn} onClose={() => setHistoryYarn(null)} />}
  </>;
}

function useFocusReturn(open: boolean) {
  const trigger = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current && typeof document !== 'undefined') trigger.current = document.activeElement as HTMLElement | null;
  wasOpen.current = open;
  return (e: Event) => { e.preventDefault(); if (trigger.current?.isConnected) trigger.current.focus(); };
}

function PurchaseDialog({ ownerId, yarn, stockKey, onClose }: { ownerId: string; yarn: LibraryYarn | null; stockKey: readonly unknown[]; onClose: () => void }) {
  const qc = useQueryClient();
  const add = useAddYarnPurchase({ request: { headers: { 'X-Textile-Team': ownerId } } });
  const [qty, setQty] = useState('');
  const [date, setDate] = useState(todayLocal);
  const [note, setNote] = useState('');
  const [fieldErr, setFieldErr] = useState<{ qty?: string; date?: string; note?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const pendingRef = useRef(false);
  const attempt = useRef<{ sig: string; id: string } | null>(null);
  const restore = useFocusReturn(!!yarn);

  const dirty = qty.trim() !== '' || note.trim() !== '' || date !== todayLocal();
  const pending = add.isPending;

  const requestClose = () => {
    if (pendingRef.current) return;
    if (dirty) { setConfirmClose(true); return; }
    onClose();
  };
  const edit = (fn: () => void) => { fn(); setError(null); setSuccess(null); setConfirmClose(false); };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!yarn || pendingRef.current) return;
    const q = parseQty(qty);
    const errs: typeof fieldErr = {};
    if (typeof q === 'string') errs.qty = q;
    if (!validDate(date)) errs.date = 'Choose a valid purchase date.';
    if (note.length > 300) errs.note = 'Note can be at most 300 characters.';
    setFieldErr(errs);
    if (Object.keys(errs).length || typeof q === 'string') return;
    const trimmed = note.trim();
    const sig = JSON.stringify([yarn.id, q, date, trimmed]);
    if (!attempt.current || attempt.current.sig !== sig) attempt.current = { sig, id: crypto.randomUUID() };
    const requestId = attempt.current.id;
    pendingRef.current = true; setError(null); setSuccess(null); setConfirmClose(false);
    const yarnId = yarn.id;
    add.mutate({ stockYarnId: yarnId, data: { quantityKg: q, purchasedOn: date, note: trimmed || undefined, requestId } }, {
      onSuccess: res => {
        pendingRef.current = false; attempt.current = null;
        const s: YarnStockSummary = res.stock;
        qc.setQueryData<GetYarnStock200>(stockKey, old => {
          if (!old) return old;
          const has = old.items.some(i => i.yarnId === s.yarnId);
          return { ...old, items: has ? old.items.map(i => i.yarnId === s.yarnId ? s : i) : [...old.items, s] };
        });
        void qc.invalidateQueries({ predicate: (query: Query) => {
          const k = query.queryKey;
          return k[k.length - 1] === ownerId && typeof k[0] === 'string' && (k[0] === getGetYarnStockQueryKey()[0] || k[0].includes('/purchases/history/'));
        } });
        setQty(''); setNote(''); setDate(todayLocal()); setFieldErr({});
        setSuccess(`Purchase of ${kg(res.entry.quantityKg)} kg recorded. Available stock is now ${kg(s.availableKg)} kg.`);
      },
      onError: err => {
        pendingRef.current = false;
        setError(errMsg(err, 'The purchase could not be saved. Your entry is kept here. Try again.'));
      },
    });
  };

  return <Dialog.Root open={!!yarn} onOpenChange={o => { if (!o) requestClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="ys-overlay" />
      <Dialog.Content className="ys-dialog" data-testid="dialog-yarn-purchase" onCloseAutoFocus={restore}
        onEscapeKeyDown={e => { if (pendingRef.current || dirty) { e.preventDefault(); requestClose(); } }}
        onPointerDownOutside={e => { if (pendingRef.current || dirty) { e.preventDefault(); requestClose(); } }}
        onInteractOutside={e => { if (pendingRef.current || dirty) e.preventDefault(); }}>
        <p className="ys-kicker">Add purchase</p>
        <Dialog.Title className="ys-title" data-testid="text-purchase-yarn-name">{yarn ? formatYarnName(yarn.name) : ''}</Dialog.Title>
        <Dialog.Description className="ys-desc">
          Record yarn received in kilograms. Purchases are permanent entries and cannot be edited or deleted later.
        </Dialog.Description>
        <form onSubmit={submit} noValidate>
          <fieldset disabled={pending} style={{ border: 0, padding: 0, margin: 0 }}>
            <div className="ys-form">
              <div className="ys-field">
                <label htmlFor="ys-qty">Quantity (kg)</label>
                <input id="ys-qty" inputMode="decimal" autoComplete="off" value={qty} placeholder="e.g. 125.5"
                  aria-invalid={fieldErr.qty ? true : undefined} aria-describedby={fieldErr.qty ? 'ys-qty-err' : 'ys-qty-hint'}
                  onChange={e => edit(() => { setQty(e.target.value); setFieldErr(f => ({ ...f, qty: undefined })); })} data-testid="input-purchase-quantity" />
                {fieldErr.qty ? <p id="ys-qty-err" className="ys-field-error" role="alert">{fieldErr.qty}</p> : <span id="ys-qty-hint" className="ys-hint">0.001 to 1,000,000 kg, up to 3 decimals</span>}
              </div>
              <div className="ys-field">
                <label htmlFor="ys-date">Purchase date</label>
                <input id="ys-date" type="date" value={date} aria-invalid={fieldErr.date ? true : undefined}
                  onChange={e => edit(() => { setDate(e.target.value); setFieldErr(f => ({ ...f, date: undefined })); })} data-testid="input-purchase-date" />
                {fieldErr.date && <p className="ys-field-error" role="alert">{fieldErr.date}</p>}
              </div>
              <div className="ys-field full">
                <label htmlFor="ys-note">Note <span className="ys-muted">(optional)</span></label>
                <textarea id="ys-note" maxLength={300} value={note} placeholder="Supplier, invoice number, lot"
                  onChange={e => edit(() => { setNote(e.target.value); setFieldErr(f => ({ ...f, note: undefined })); })} data-testid="input-purchase-note" />
                <span className="ys-hint">{note.length}/300</span>
                {fieldErr.note && <p className="ys-field-error" role="alert">{fieldErr.note}</p>}
              </div>
            </div>
          </fieldset>
          {pending && <p className="ys-muted" role="status" style={{ marginTop: 12 }}>Saving purchase…</p>}
          {error && <div className="ys-msg-err" role="alert" data-testid="text-purchase-error">{error}</div>}
          {success && <div className="ys-msg-ok" role="status" data-testid="text-purchase-success">{success}</div>}
          {confirmClose && <div className="ys-confirm" role="alertdialog" aria-label="Discard purchase entry">
            <p>This purchase has not been saved. Close and discard it?</p>
            <div className="ys-footer" style={{ marginTop: 0 }}>
              <button type="button" className="ys-btn" onClick={() => setConfirmClose(false)} data-testid="button-keep-purchase" autoFocus>Keep editing</button>
              <button type="button" className="ys-btn ys-btn-danger" onClick={() => { setConfirmClose(false); onClose(); }} data-testid="button-discard-purchase">Discard and close</button>
            </div>
          </div>}
          <div className="ys-footer">
            <button type="button" className="ys-btn" disabled={pending} onClick={requestClose} data-testid="button-close-purchase"><X size={14} aria-hidden /> {success && !dirty ? 'Done' : 'Cancel'}</button>
            <button type="submit" className="ys-btn ys-btn-primary" disabled={pending} data-testid="button-save-purchase"><PackagePlus size={15} aria-hidden /> {pending ? 'Saving…' : 'Save purchase'}</button>
          </div>
        </form>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

function HistoryDialog({ ownerId, yarn, onClose }: { ownerId: string; yarn: LibraryYarn | null; onClose: () => void }) {
  const [page, setPage] = useState(1);
  const yarnId = yarn?.id ?? '';
  const restore = useFocusReturn(!!yarn);
  const history = useListYarnPurchaseHistory(yarnId, page, {
    query: { enabled: !!yarn, queryKey: [...getListYarnPurchaseHistoryQueryKey(yarnId, page), ownerId], refetchInterval: 30000 },
    request: { headers: { 'X-Textile-Team': ownerId } },
  });
  const close = useCallback(() => onClose(), [onClose]);
  const d = history.data;
  const s = d?.stock;

  return <Dialog.Root open={!!yarn} onOpenChange={o => { if (!o) close(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="ys-overlay" />
      <Dialog.Content className="ys-dialog ys-dialog-wide" data-testid="dialog-yarn-history" onCloseAutoFocus={restore}>
        <p className="ys-kicker">Yarn history</p>
        <Dialog.Title className="ys-title" data-testid="text-history-yarn-name">{yarn ? formatYarnName(yarn.name) : ''}</Dialog.Title>
        <Dialog.Description className="ys-desc">Purchase entries for this yarn, newest first. Used stock is not tracked yet.</Dialog.Description>
        {s && <div className="ys-stats" data-testid="history-stock-totals">
          <div className="ys-stat"><span>Purchased (kg)</span><strong data-testid="text-history-purchased">{kg(s.purchasedKg)}</strong></div>
          <div className="ys-stat"><span>Used (kg)</span><strong data-testid="text-history-used">{kg(s.usedKg)}</strong></div>
          <div className="ys-stat is-key"><span>Available (kg)</span><strong data-testid="text-history-available">{kg(s.availableKg)}</strong></div>
          <div className="ys-stat"><span>Entries</span><strong data-testid="text-history-count">{s.entryCount}</strong></div>
        </div>}
        {history.isLoading ? <div className="ys-table-wrap" role="status" aria-label="Loading history" data-testid="status-history-loading">
          <div className="ys-skel" style={{ width: '50%' }} /><div className="ys-skel" /><div className="ys-skel" style={{ width: '75%' }} />
        </div> : history.isError && !d ? <div>
          <div className="ys-msg-err" role="alert" data-testid="text-history-error">{errMsg(history.error, 'Purchase history could not be loaded.')}</div>
          <div className="ys-footer"><button type="button" className="ys-btn" disabled={history.isFetching} onClick={() => void history.refetch()} data-testid="button-retry-history"><RotateCcw size={14} aria-hidden /> {history.isFetching ? 'Retrying…' : 'Try again'}</button></div>
        </div> : d && d.entries.length === 0 ? <div className="ys-table-wrap"><div className="ys-empty" data-testid="history-empty">
          <strong>{page > 1 ? 'No more entries' : 'No purchases yet'}</strong>
          {page > 1 ? 'There are no entries on this page.' : 'Use Add Purchase to record the first delivery for this yarn.'}
        </div></div> : d ? <div className="ys-table-wrap">
          <table className="ys-table" aria-label="Purchase entries">
            <thead><tr><th scope="col">Purchase date</th><th scope="col" className="ys-num">Quantity (kg)</th><th scope="col">Note</th><th scope="col">Recorded</th></tr></thead>
            <tbody>{d.entries.map(e => <tr key={e.id} data-testid={`row-history-${e.id}`}>
              <td>{showDate(e.purchasedOn)}</td>
              <td className="ys-num">{kg(e.quantityKg)}</td>
              <td className="ys-note">{e.note || <span className="ys-muted">—</span>}</td>
              <td><div>{showStamp(e.recordedAt)}</div><div className="ys-muted">{e.recordedBy} · {e.recordedRole === 'admin' ? 'Admin' : 'Yarn Manager'}</div></td>
            </tr>)}</tbody>
          </table>
        </div> : null}
        {history.isError && d && <p className="ys-muted" role="status">History could not be refreshed. Showing the last loaded entries.</p>}
        <div className="ys-pager">
          <button type="button" className="ys-btn" disabled={page <= 1 || history.isFetching} onClick={() => setPage(p => Math.max(1, p - 1))} data-testid="button-history-prev"><ChevronLeft size={14} aria-hidden /> Previous</button>
          <span className="ys-muted" data-testid="text-history-page">Page {page}</span>
          <button type="button" className="ys-btn" disabled={!d?.hasMore || history.isFetching} onClick={() => setPage(p => p + 1)} data-testid="button-history-next">Next <ChevronRight size={14} aria-hidden /></button>
        </div>
        <div className="ys-footer"><Dialog.Close className="ys-btn" data-testid="button-close-history">Close</Dialog.Close></div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

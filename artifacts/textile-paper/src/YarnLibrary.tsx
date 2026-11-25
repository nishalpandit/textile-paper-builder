import { useContext, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { setSyncDraftOpen } from './sync-drafts';
import { Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { formatYarnName, formatYarnNameInput, parseDenier, parseYarnPricing, parseTransportation, totalYarnRate, validateYarnAttributes, normalizeYarnAttributes, type LibraryYarn, type YarnDetails, type YarnAttributes } from './yarn-library-store';
import './yarn-library.css';
import YarnDeleteDialog from './YarnDeleteDialog';
import YarnResetDialog from './YarnResetDialog';
import { AdminSettingsContext } from './admin-settings-context';
import type { YarnInventoryTools } from './yarn-inventory';

type Yarn = LibraryYarn;
type Props = {
  yarns: Yarn[];
  onAdd: (name: string, pricing: YarnDetails, denier: number | null) => string | null;
  onUpdate: (id: string, name: string, pricing: YarnDetails, denier: number | null) => string | null;
  onDelete: (id: string) => string | null | void;
  onReset: () => string | null;
  storageError?: string | null;
  showSharing?: boolean;
  eyebrow?: string;
  inventory?: YarnInventoryTools;
};

const money = (value: number | null) => value === null ? 'Not set' : value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function YarnLibrary({ yarns, onAdd, onUpdate, onDelete, onReset, storageError, showSharing = true, eyebrow = 'Sales', inventory }: Props) {
  const admin = useContext(AdminSettingsContext);
  const [name, setName] = useState('');
  const [denier, setDenier] = useState('');
  const [rate, setRate] = useState('');
  const [gst, setGst] = useState('');
  const [transportation, setTransportation] = useState('');
  const [editTransportation, setEditTransportation] = useState('');
  const [attrs, setAttrs] = useState<Required<YarnAttributes>>(blankAttrs);
  const [editAttrs, setEditAttrs] = useState<Required<YarnAttributes>>(blankAttrs);
  const [addError, setAddError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const hasDraft = !!editId || !!name || !!denier || !!rate || !!gst || !!transportation || Object.values(attrs).some(Boolean);
  useEffect(() => {
    setSyncDraftOpen('yarn-editor', hasDraft);
    return () => setSyncDraftOpen('yarn-editor', false);
  }, [hasDraft]);
  const [editName, setEditName] = useState('');
  const [editDenier, setEditDenier] = useState('');
  const [editRate, setEditRate] = useState('');
  const [editGst, setEditGst] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Yarn | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteTrigger = useRef<HTMLButtonElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? yarns.filter((y) => [y.name, y.filament, y.tpm, y.color, y.shadeNo, y.lotNo].some(v => v?.toLowerCase().includes(q))) : yarns;
  }, [yarns, query]);

  const submitAdd = (event: FormEvent) => {
    event.preventDefault();
    const value = name.trim();
    if (!value) { setAddError('Enter a yarn name.'); return; }
    const denierValue = parseDenier(denier, true);
    if (typeof denierValue === 'string') { setAddError(denierValue); return; }
    const pricing = parseYarnPricing(rate, gst, transportation);
    if (typeof pricing === 'string') { setAddError(pricing); return; }
    const attrError = validateYarnAttributes(attrs);
    if (attrError) { setAddError(attrError); return; }
    const err = onAdd(value, { ...pricing, ...normalizeYarnAttributes(attrs) }, denierValue);
    if (err) { setAddError(err); return; }
    setName('');
    setDenier('');
    setRate('');
    setGst('');
    setTransportation('');
    setAttrs(blankAttrs);
    setAddError(null);
  };

  const startEdit = (y: Yarn) => {
    setEditId(y.id); setEditName(y.name);
    setEditDenier(y.denier === null ? '' : String(y.denier));
    setEditRate(y.rate === null ? '' : String(y.rate));
    setEditGst(y.gstPercent === null ? '' : String(y.gstPercent));
    setEditTransportation(y.transportation == null ? '' : String(y.transportation));
    setEditAttrs({ filament: y.filament ?? '', tpm: y.tpm ?? '', color: y.color ?? '', shadeNo: y.shadeNo ?? '', lotNo: y.lotNo ?? '' });
    setEditError(null);
  };
  const cancelEdit = () => { setEditId(null); setEditError(null); setEditAttrs(blankAttrs); };
  const saveEdit = () => {
    if (!editId) return;
    const value = editName.trim();
    if (!value) { setEditError('Enter a yarn name.'); return; }
    const denierValue = parseDenier(editDenier);
    if (typeof denierValue === 'string') { setEditError(denierValue); return; }
    // Allow name-only legacy entries to stay unpriced until both prices are supplied.
    const transport = parseTransportation(editTransportation);
    if (typeof transport === 'string') { setEditError(transport); return; }
    const pricing = !editRate.trim() && !editGst.trim()
      ? { rate: null, gstPercent: null, transportation: transport } : parseYarnPricing(editRate, editGst, editTransportation);
    if (typeof pricing === 'string') { setEditError(pricing); return; }
    const attrError = validateYarnAttributes(editAttrs);
    if (attrError) { setEditError(attrError); return; }
    const err = onUpdate(editId, value, { ...pricing, ...normalizeYarnAttributes(editAttrs) }, denierValue);
    if (err) { setEditError(err); return; }
    cancelEdit();
  };
  const editKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); saveEdit(); }
    if (e.key === 'Escape') { e.preventDefault(); cancelEdit(); }
  };
  const remove = (y: Yarn) => {
    setDeleteError(null);
    setPendingDelete(y);
  };
  const confirmDelete = () => {
    if (!pendingDelete) return;
    const error = onDelete(pendingDelete.id);
    if (error) { setDeleteError(error); return; }
    if (editId === pendingDelete.id) cancelEdit();
    setPendingDelete(null);
  };

  return (
    <section className="yarn-library" aria-label="Yarn Library" data-testid="yarn-library">
      <div className="yarn-library-head">
        <div>
          <p className="yarn-library-kicker">{eyebrow}</p>
        </div>
        <div className="yarn-library-head-actions">
        <span className="yarn-library-count" data-testid="text-yarn-count">
          {yarns.length} {yarns.length === 1 ? 'yarn' : 'yarns'}
        </span>
        <YarnResetDialog count={yarns.length} disabled={!!storageError} onReset={() => {
          const error = onReset();
          if (!error) {
            cancelEdit(); setQuery(''); setPendingDelete(null); setDeleteError(null); setAddError(null);
          }
          return error;
        }} />
        </div>
      </div>
      {storageError && <p className="yarn-library-error-banner" role="alert" data-testid="text-yarn-storage-error">{storageError}</p>}
      {!storageError && showSharing && admin?.renderYarnSharing()}

      <form className="yarn-library-panel yarn-library-add" onSubmit={submitAdd} noValidate>
        <div className="yarn-library-field yarn-library-price-field">
          <label htmlFor="yarn-denier-input">Denier</label>
          <input id="yarn-denier-input" className="yarn-library-input" inputMode="decimal" value={denier}
            onChange={(e) => { setDenier(e.target.value); setAddError(null); }}
            placeholder="e.g. 300" data-testid="yarn-denier-input" />
        </div>
        {specificationFields.map(([key, label, ph]) => <div key={key} className="yarn-library-field yarn-library-attr-field">
          <label htmlFor={`yarn-${key}-input`}>{label}</label>
          <input id={`yarn-${key}-input`} className="yarn-library-input" value={attrs[key]} maxLength={100} autoComplete="off"
            onChange={e => { const v = e.target.value; setAttrs(a => ({ ...a, [key]: v })); setAddError(null); }}
            placeholder={ph} data-testid={`yarn-${key}-input`} />
        </div>)}
        <div className="yarn-library-field yarn-library-name-field">
          <label htmlFor="yarn-name-input">New yarn name</label>
          <input
            id="yarn-name-input"
            className="yarn-library-input"
            value={name}
            onChange={(e) => { setName(formatYarnNameInput(e.target.value)); setAddError(null); }}
            placeholder="e.g. Lichi Cream"
            aria-invalid={addError ? true : undefined}
            aria-describedby={addError ? 'yarn-add-error' : undefined}
            autoComplete="off"
            data-testid="yarn-name-input"
          />
          {addError && <p id="yarn-add-error" className="yarn-library-field-error" role="alert" data-testid="text-yarn-add-error">{addError}</p>}
        </div>
        {attrFields.map(([key, label, ph]) => <div key={key} className="yarn-library-field yarn-library-attr-field">
          <label htmlFor={`yarn-${key}-input`}>{label}</label>
          <input id={`yarn-${key}-input`} className="yarn-library-input" value={attrs[key]} maxLength={100} autoComplete="off"
            onChange={e => { const v = e.target.value; setAttrs(a => ({ ...a, [key]: v })); setAddError(null); }}
            placeholder={ph} data-testid={`yarn-${key}-input`} />
        </div>)}
        <div className="yarn-library-field yarn-library-price-field">
          <label htmlFor="yarn-rate-input">Rate (₹/kg)</label>
          <input id="yarn-rate-input" className="yarn-library-input" inputMode="decimal" value={rate}
            onChange={(e) => { setRate(e.target.value); setAddError(null); }}
            placeholder="e.g. 200.00" data-testid="yarn-rate-input" />
        </div>
        <div className="yarn-library-field yarn-library-price-field">
          <label htmlFor="yarn-gst-input">GST (%)</label>
          <input id="yarn-gst-input" className="yarn-library-input" inputMode="decimal" value={gst}
            onChange={(e) => { setGst(e.target.value); setAddError(null); }}
            placeholder="e.g. 5" data-testid="yarn-gst-input" />
        </div>
        <div className="yarn-library-field yarn-library-price-field">
          <label htmlFor="yarn-transportation-input">Transportation (₹/kg)</label>
          <input id="yarn-transportation-input" className="yarn-library-input" inputMode="decimal" value={transportation}
            onChange={e => { setTransportation(e.target.value); setAddError(null); }}
            placeholder="Optional" data-testid="yarn-transportation-input" />
        </div>
        <div className="yarn-library-field yarn-library-price-field">
          <label htmlFor="yarn-total-preview">Total Rate (₹/kg)</label>
          <output id="yarn-total-preview" className="yarn-library-total" aria-live="polite" data-testid="yarn-total-preview">{previewTotal(rate, gst, transportation)}</output>
        </div>
        <button type="submit" className="yarn-library-btn yarn-library-btn-primary" disabled={!name.trim()} data-testid="yarn-add">
          <Plus size={15} aria-hidden="true" /> Add yarn
        </button>
      </form>

      <div className="yarn-library-toolbar">
      <div className="yarn-library-search">
        <Search size={15} aria-hidden="true" />
        <input
          className="yarn-library-input"
          type="search"
          aria-label="Search by yarn name, filament, TPM, color, shade no. or lot no."
          placeholder="Search yarn, filament, TPM, color, shade, lot"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          data-testid="yarn-search"
        />
      </div>
      {query.trim() && yarns.length > 0 && <span className="yarn-library-match" data-testid="text-yarn-matches">{filtered.length} of {yarns.length} shown</span>}
      </div>

      <div className="yarn-library-table-wrap" tabIndex={0} role="region" aria-label="Yarn table">
        {yarns.length === 0 ? (
          <div className="yarn-library-empty" data-testid="yarn-empty">
            <strong>No yarn names yet</strong>
            Add the first name above to make it available in Designer.
          </div>
        ) : filtered.length === 0 ? (
          <div className="yarn-library-empty" data-testid="yarn-no-results">
            <strong>No matches</strong>
            No yarn name, filament, TPM, color, shade no. or lot no. contains "{query.trim()}".
          </div>
        ) : (
          <table className="yarn-library-table" aria-label="Yarn names and prices">
            <thead>
              <tr>
                <th scope="col" className="yarn-library-num">#</th>
                <th scope="col">Denier</th>
                <th scope="col">Filament</th>
                <th scope="col">TPM</th>
                <th scope="col" className="yarn-library-name-col">Yarn name</th>
                <th scope="col">Color</th>
                <th scope="col">Shade No.</th>
                <th scope="col">Lot No.</th>
                <th scope="col">Rate (₹/kg)</th>
                <th scope="col">GST (%)</th>
                <th scope="col" className="yarn-library-transport-col">Transportation (₹/kg)</th>
                <th scope="col">Total Rate (₹/kg)</th>
                {inventory && <><th scope="col">Purchased (kg)</th><th scope="col">Used (kg)</th><th scope="col">Available Stock (kg)</th></>}
                <th scope="col" className="yarn-library-actions-col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((y, index) => (
                <tr key={y.id} className={editId === y.id ? 'is-editing' : undefined} data-testid={`row-yarn-${y.id}`}>
                  <td className="yarn-library-num">{index + 1}</td>
                  <td className="yarn-library-price">
                    {editId === y.id ? <input className="yarn-library-input" aria-label={`Denier for ${y.name}`}
                      inputMode="decimal" value={editDenier} onChange={(e) => { setEditDenier(e.target.value); setEditError(null); }}
                      onKeyDown={editKey} data-testid={`input-yarn-denier-${y.id}`} />
                      : <span data-testid={`text-yarn-denier-${y.id}`}>{y.denier === null ? 'Not set' : y.denier}</span>}
                  </td>
                  {specificationFields.map(([key, label]) => <td key={key} className="yarn-library-attr">
                    {editId === y.id ? <input className="yarn-library-input" aria-label={`${label} for ${y.name}`} maxLength={100}
                      value={editAttrs[key]} onChange={e => { const v = e.target.value; setEditAttrs(a => ({ ...a, [key]: v })); setEditError(null); }}
                      onKeyDown={editKey} data-testid={`input-yarn-${key}-${y.id}`} />
                      : <span data-testid={`text-yarn-${key}-${y.id}`} className={y[key] ? undefined : 'yarn-library-muted'}>{y[key] || '—'}</span>}
                  </td>)}
                  <td className="yarn-library-name-col">
                    {editId === y.id ? (
                      <>
                        <input
                          className="yarn-library-input"
                          aria-label={`Rename ${y.name}`}
                          value={editName}
                          autoFocus
                          onChange={(e) => { setEditName(formatYarnNameInput(e.target.value)); setEditError(null); }}
                          onKeyDown={editKey}
                          aria-invalid={editError ? true : undefined}
                          data-testid={`input-yarn-edit-${y.id}`}
                        />
                        {editError && <p className="yarn-library-field-error" role="alert">{editError}</p>}
                      </>
                    ) : (
                      <span data-testid={`text-yarn-name-${y.id}`}>{formatYarnName(y.name)}</span>
                    )}
                  </td>
                  {attrFields.map(([key, label]) => <td key={key} className="yarn-library-attr">
                    {editId === y.id ? <input className="yarn-library-input" aria-label={`${label} for ${y.name}`} maxLength={100}
                      value={editAttrs[key]} onChange={e => { const v = e.target.value; setEditAttrs(a => ({ ...a, [key]: v })); setEditError(null); }}
                      onKeyDown={editKey} data-testid={`input-yarn-${key}-${y.id}`} />
                      : <span data-testid={`text-yarn-${key}-${y.id}`} className={y[key] ? undefined : 'yarn-library-muted'}>{y[key] || '—'}</span>}
                  </td>)}
                  <td className="yarn-library-price">
                    {editId === y.id ? <input className="yarn-library-input" aria-label={`Rate for ${y.name} (₹/kg)`}
                      inputMode="decimal" value={editRate} onChange={(e) => { setEditRate(e.target.value); setEditError(null); }}
                      onKeyDown={editKey} data-testid={`input-yarn-rate-${y.id}`} /> : money(y.rate)}
                  </td>
                  <td className="yarn-library-price">
                    {editId === y.id ? <input className="yarn-library-input" aria-label={`GST for ${y.name} (%)`}
                      inputMode="decimal" value={editGst} onChange={(e) => { setEditGst(e.target.value); setEditError(null); }}
                      onKeyDown={editKey} data-testid={`input-yarn-gst-${y.id}`} /> : y.gstPercent === null ? 'Not set' : y.gstPercent}
                  </td>
                  <td className="yarn-library-transport-col">
                    {editId === y.id ? <input className="yarn-library-input" aria-label={`Transportation for ${y.name} (₹/kg)`}
                      inputMode="decimal" value={editTransportation} onChange={e => { setEditTransportation(e.target.value); setEditError(null); }}
                      onKeyDown={editKey} data-testid={`input-yarn-transportation-${y.id}`} /> : <span data-testid={`text-yarn-transportation-${y.id}`}>{y.transportation == null ? '—' : money(y.transportation)}</span>}
                  </td>
                  <td className="yarn-library-price" data-testid={`text-yarn-total-${y.id}`}>
                    {editId === y.id ? <output aria-live="polite">{previewTotal(editRate, editGst, editTransportation)}</output> : money(totalYarnRate(y))}
                  </td>
                  {inventory && (['purchasedKg', 'usedKg', 'availableKg'] as const).map(field => <td key={field} className="yarn-library-price" data-testid={`stock-${field}-${y.id}`}>
                    {inventory.loading || inventory.error ? '—' : (inventory.stockFor(y.id)?.[field] ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 3 })}
                  </td>)}
                  <td>
                    <div className="yarn-library-actions">
                      {editId === y.id ? (
                        <>
                          <button type="button" className="yarn-library-btn yarn-library-btn-primary" onClick={saveEdit} disabled={!editName.trim()} aria-label={`Save ${y.name}`} data-testid={`button-yarn-save-${y.id}`}><Check size={14} aria-hidden="true" /> Save</button>
                          <button type="button" className="yarn-library-btn" onClick={cancelEdit} aria-label={`Cancel editing ${y.name}`} data-testid={`button-yarn-cancel-${y.id}`}><X size={14} aria-hidden="true" /> Cancel</button>
                        </>
                      ) : (
                        <>
                          <button type="button" className="yarn-library-btn" onClick={() => startEdit(y)} aria-label={`Edit ${y.name}`} data-testid={`button-yarn-edit-${y.id}`}><Pencil size={13} aria-hidden="true" /> Edit</button>
                          {inventory && <>
                            <button type="button" className="yarn-library-btn" disabled={inventory.disabled || inventory.loading || !!inventory.error} title={inventory.disabled ? 'Save company library changes first' : undefined}
                              onClick={() => inventory.onPurchase(y)} aria-label={`Add purchase for ${y.name}`} data-testid={`button-yarn-purchase-${y.id}`}>Add Purchase</button>
                            <button type="button" className="yarn-library-btn" disabled={inventory.disabled} title={inventory.disabled ? 'Save company library changes first' : undefined}
                              onClick={() => inventory.onHistory(y)} aria-label={`Yarn history for ${y.name}`} data-testid={`button-yarn-history-${y.id}`}>Yarn History</button>
                          </>}
                          <button type="button" className="yarn-library-btn yarn-library-btn-danger" onClick={(event) => { deleteTrigger.current = event.currentTarget; remove(y); }} aria-label={`Delete ${y.name}`} data-testid={`button-yarn-delete-${y.id}`}><Trash2 size={13} aria-hidden="true" /> Delete</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <YarnDeleteDialog
        yarn={pendingDelete}
        error={deleteError}
        onCancel={() => { setPendingDelete(null); setDeleteError(null); }}
        onConfirm={confirmDelete}
        onRestoreFocus={() => {
          if (deleteTrigger.current?.isConnected) deleteTrigger.current.focus();
          else document.getElementById('yarn-name-input')?.focus();
        }}
      />
    </section>
  );
}

export default YarnLibrary;

const previewTotal = (rate: string, gst: string, transportation = '') => {
  const pricing = parseYarnPricing(rate, gst, transportation);
  return typeof pricing === 'string' ? '—' : money(totalYarnRate(pricing));
};

const blankAttrs: Required<YarnAttributes> = { filament: '', tpm: '', color: '', shadeNo: '', lotNo: '' };
const specificationFields = [['filament', 'Filament', 'e.g. 72'], ['tpm', 'TPM', 'e.g. 1200']] as const;
const attrFields = [['color', 'Color', 'e.g. Navy'], ['shadeNo', 'Shade No.', 'e.g. 0412'], ['lotNo', 'Lot No.', 'e.g. L-07']] as const;

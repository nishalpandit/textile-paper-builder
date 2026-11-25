import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetYarnCatalogue, useSaveYarnCatalogue, useGetTeamIdentity,
  getGetYarnCatalogueQueryKey, getGetTeamIdentityQueryKey, type YarnCatalogue,
} from '@workspace/api-client-react';
import { RotateCcw, Save, Upload } from 'lucide-react';
import YarnLibrary from '../YarnLibrary';
import { readAccountWorkspaceValue } from '../account-storage';
import {
  formatNewYarnName, formatYarnName, parseYarnLibrary, validateDenier, validateYarnName, validateYarnPricing,
  yarnLibraryStorageKey, validateYarnAttributes, normalizeYarnAttributes, type LibraryYarn, type YarnDetails,
} from '../yarn-library-store';
import './account.css';
import './company-yarn-library.css';
import { setCompanyYarns } from '../team-runtime';
import { initialCompanyYarnDraft } from '../default-yarns';
import YarnStockControls from './YarnStockControls';
import { useYarnSync } from '../company-sync/YarnSyncProvider';
import SyncedCompanyYarnLibrary from './SyncedCompanyYarnLibrary';

function errMsg(e: unknown, fallback: string) {
  const d = (e as { data?: { error?: unknown } } | null)?.data;
  return d && typeof d.error === 'string' && d.error ? d.error : fallback;
}
const statusOf = (e: unknown) => (e as { status?: number } | null)?.status;
const toLibrary = (c: YarnCatalogue): LibraryYarn[] => c.yarns.map(y => ({
  id: y.id, name: y.name, denier: y.denier, rate: y.rate, gstPercent: y.gstPercent, transportation: y.transportation ?? null,
  ...normalizeYarnAttributes(y),
}));

type Props = { ownerId: string; onSaved?: (yarns: LibraryYarn[]) => void };

export default function CompanyYarnLibrary({ ownerId, onSaved }: Props) {
  const sync = useYarnSync();
  return sync ? <SyncedCompanyYarnLibrary ownerId={ownerId} onSaved={onSaved} /> : <LegacyCompanyYarnLibrary ownerId={ownerId} onSaved={onSaved} />;
}
function LegacyCompanyYarnLibrary({ ownerId, onSaved }: Props) {
  const qc = useQueryClient();
  const headers = { 'X-Textile-Team': ownerId };
  const queryKey = [...getGetYarnCatalogueQueryKey(), ownerId] as const;
  const catalogue = useGetYarnCatalogue({ request: { headers }, query: { queryKey, refetchOnMount: 'always' } });
  const identity = useGetTeamIdentity({ request: { headers }, query: { queryKey: [...getGetTeamIdentityQueryKey(), ownerId], retry: false, staleTime: 30_000 } });
  const save = useSaveYarnCatalogue({ request: { headers }, mutation: { onSuccess: c => {
    qc.setQueryData<YarnCatalogue>(queryKey, c);
    void qc.invalidateQueries({ queryKey });
  } } });

  const [draft, setDraft] = useState<LibraryYarn[] | null>(null);
  const [baseRevision, setBaseRevision] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [confirmReload, setConfirmReload] = useState(false);
  const initFor = useRef<string | null>(null);
  const onSavedRef = useRef(onSaved); onSavedRef.current = onSaved;

  useEffect(() => {
    if (catalogue.data && initFor.current !== ownerId) {
      initFor.current = ownerId;
      const initial = initialCompanyYarnDraft(catalogue.data);
      setDraft(toLibrary({ ...catalogue.data, yarns: initial.yarns }));
      setBaseRevision(catalogue.data.revision); setDirty(initial.sample);
      if (initial.sample) setStatus('Your original 91-yarn list is included as a sample. Review the example prices or use Reset Library, then save the company library.');
      if (catalogue.data.revision > 0) setCompanyYarns(ownerId, toLibrary(catalogue.data));
    }
  }, [catalogue.data, ownerId]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const isAdmin = identity.data?.role === 'admin';
  const yarns = draft ?? [];
  const change = (next: LibraryYarn[]) => { setDraft(next); setDirty(true); setStatus(null); return null; };

  const onAdd = (name: string, pricing: YarnDetails, denier: number | null) => {
    const e = validateYarnName(yarns, name, denier) ?? validateYarnPricing(pricing) ?? validateDenier(denier) ?? validateYarnAttributes(pricing);
    if (e) return e;
    if (denier === null) return 'Enter a denier value.';
    return change([...yarns, { id: crypto.randomUUID(), name: formatNewYarnName(name), denier, ...pricing, ...normalizeYarnAttributes(pricing) }]);
  };
  const onUpdate = (id: string, name: string, pricing: YarnDetails, denier: number | null) => {
    const existing = yarns.find(y => y.id === id);
    if (!existing) return 'This yarn is no longer in the library.';
    const e = validateYarnName(yarns, name, denier, id) ?? validateYarnPricing(pricing) ?? validateDenier(denier) ?? validateYarnAttributes(pricing);
    if (e) return e;
    return change(yarns.map(y => y.id === id ? { ...y, name: name === existing.name ? existing.name : formatYarnName(name), ...pricing, ...normalizeYarnAttributes(pricing), denier } : y));
  };
  const onDelete = (id: string) => change(yarns.filter(y => y.id !== id));
  const onReset = () => change([]);

  function persist() {
    if (!draft || save.isPending) return;
    setError(null); setStatus(null); setConflict(false);
    const payload = draft.map(y => ({ id: y.id, name: y.name, denier: y.denier, rate: y.rate, gstPercent: y.gstPercent, transportation: y.transportation ?? null, ...normalizeYarnAttributes(y) }));
    save.mutate({ data: { expectedRevision: baseRevision, yarns: payload } }, {
      onSuccess: c => {
        const lib = toLibrary(c);
        setDraft(lib); setBaseRevision(c.revision); setDirty(false);
        setCompanyYarns(ownerId, lib);
        setStatus(`Company library saved. ${lib.length} ${lib.length === 1 ? 'yarn' : 'yarns'} online.`);
        onSavedRef.current?.(lib);
      },
      onError: e => {
        if (statusOf(e) === 409) { setConflict(true); setError(errMsg(e, 'The online library was changed elsewhere. Your unsaved changes are kept here. Reload the online library to continue.')); }
        else setError(errMsg(e, 'The company library could not be saved. Your changes are kept here. Try again.'));
      },
    });
  }

  async function reload() {
    setConfirmReload(false); setError(null); setStatus(null);
    const r = await catalogue.refetch();
    if (r.data && !r.isError) {
      const initial = initialCompanyYarnDraft(r.data);
      setDraft(toLibrary({ ...r.data, yarns: initial.yarns }));
      setBaseRevision(r.data.revision); setDirty(initial.sample); setConflict(false);
      if (r.data.revision > 0) setCompanyYarns(ownerId, toLibrary(r.data));
      setStatus(initial.sample
        ? 'Sample yarn list loaded. Review the example prices or use Reset Library, then save the company library.'
        : 'Online library reloaded.');
    } else setError(errMsg(r.error, 'The online library could not be loaded. Your draft is unchanged.'));
  }

  function importLocal() {
    setError(null); setStatus(null);
    try {
      const raw = readAccountWorkspaceValue(ownerId, yarnLibraryStorageKey);
      if (raw === null) { setError('No yarn library was found on this computer for this account.'); return; }
      const lib = parseYarnLibrary(raw);
      const merged = [...yarns];
      const ids = new Set(merged.map(y => y.id));
      const labels = new Set(merged.map(y => JSON.stringify([y.name.toLowerCase(), y.denier])));
      let added = 0;
      for (const y of lib) {
        const label = JSON.stringify([y.name.toLowerCase(), y.denier]);
        if (labels.has(label)) continue;
        const id = ids.has(y.id) ? crypto.randomUUID() : y.id;
        merged.push({ ...y, id }); ids.add(id); labels.add(label); added++;
      }
      setDraft(merged); setDirty(dirty || added > 0);
      setStatus(`${added} yarns added from this computer; ${lib.length - added} matching entries kept unchanged. Review, then save the company library.`);
    } catch {
      setError('The yarn library on this computer could not be read. Nothing was changed.');
    }
  }

  if (catalogue.isLoading || (!draft && !catalogue.isError)) {
    return <div className="cyl" role="status" data-testid="status-company-yarn-loading"><div className="acct-skel" style={{ width: '40%' }} /><div className="acct-skel" /><div className="acct-skel" style={{ width: '70%' }} /></div>;
  }
  if (!draft) {
    return <div className="cyl acct-stack">
      <div className="acct-error" role="alert">{errMsg(catalogue.error, 'The company yarn library could not be loaded.')}</div>
      <button type="button" className="acct-btn acct-btn-ghost cyl-btn" onClick={() => void catalogue.refetch()} data-testid="button-retry-company-yarn"><RotateCcw size={15} aria-hidden /> Try again</button>
    </div>;
  }

  const showImport = isAdmin;
  return <div className="cyl" data-testid="company-yarn-library">
    <div className="cyl-bar">
      <button type="button" className="acct-btn acct-btn-primary cyl-btn" disabled={save.isPending || !dirty || conflict} onClick={persist} data-testid="button-save-company-yarn">
        <Save size={15} aria-hidden /> {save.isPending ? 'Saving…' : 'Save company library'}
      </button>
      <button type="button" className="acct-btn acct-btn-ghost cyl-btn" disabled={save.isPending || catalogue.isFetching}
        onClick={() => dirty ? setConfirmReload(true) : void reload()} data-testid="button-reload-company-yarn">
        <RotateCcw size={15} aria-hidden /> {catalogue.isFetching ? 'Loading…' : 'Reload online library'}
      </button>
      {showImport && <button type="button" className="acct-btn acct-btn-ghost cyl-btn" disabled={save.isPending} onClick={importLocal} data-testid="button-import-local-yarn">
        <Upload size={15} aria-hidden /> Import library from this computer
      </button>}
      <span className="cyl-state" data-testid="text-company-yarn-state">{dirty ? 'Unsaved changes' : `Saved online, revision ${baseRevision}`}</span>
    </div>
    {confirmReload && <div className="cyl-confirm" role="alertdialog" aria-label="Discard unsaved changes">
      <p>Reloading replaces your unsaved changes with the online library. Continue?</p>
      <div className="cyl-bar">
        <button type="button" className="acct-btn acct-btn-ghost cyl-btn cyl-danger" onClick={() => void reload()} data-testid="button-confirm-reload-company-yarn">Discard and reload</button>
        <button type="button" className="acct-btn acct-btn-ghost cyl-btn" onClick={() => setConfirmReload(false)} data-testid="button-cancel-reload-company-yarn">Keep my changes</button>
      </div>
    </div>}
    {dirty && !confirmReload && <p className="cyl-note" role="status">You have unsaved changes. They are not shared until you save the company library.</p>}
    {isAdmin && baseRevision === 0 && !dirty && <p className="cyl-note">Your saved computer library has not been changed. Import it here to share it with Yarn Managers.</p>}
    {error && <div className="acct-error" role="alert" data-testid="text-company-yarn-error">{error}</div>}
    {status && <div className="cyl-ok" role="status" data-testid="text-company-yarn-status">{status}</div>}
    <fieldset className="cyl-editor" disabled={save.isPending}>
      <YarnStockControls ownerId={ownerId} disabled={dirty || save.isPending || conflict}>
        {inventory => <YarnLibrary yarns={yarns} onAdd={onAdd} onUpdate={onUpdate}
          onDelete={id => {
            if (inventory.loading || inventory.error) return 'Stock could not be verified. Load stock before deleting a yarn.';
            if ((inventory.stockFor(id)?.entryCount ?? 0) > 0) return 'This yarn has purchase history and cannot be deleted. Its stock records must be preserved.';
            return onDelete(id);
          }}
          onReset={() => {
            if (inventory.loading || inventory.error) return 'Stock could not be verified. Load stock before resetting the library.';
            if (yarns.some(y => (inventory.stockFor(y.id)?.entryCount ?? 0) > 0)) return 'Yarns with purchase history cannot be reset. Remove unused yarns individually; purchased yarns and their history stay safe.';
            return onReset();
          }}
          showSharing={false} eyebrow="Company Yarn Library" inventory={inventory} />}
      </YarnStockControls>
    </fieldset>
  </div>;
}

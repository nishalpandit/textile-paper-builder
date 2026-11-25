import { useEffect, useMemo, useState } from "react";
import { Save, Upload } from "lucide-react";
import YarnLibrary from "../YarnLibrary";
import YarnStockControls from "./YarnStockControls";
import { initialCompanyYarnDraft } from "../default-yarns";
import { readAccountWorkspaceValue } from "../account-storage";
import { getTeamContext } from "../team-runtime";
import { useYarnSync } from "../company-sync/YarnSyncProvider";
import YarnSyncControls from "../company-sync/YarnSyncControls";
import {
  formatNewYarnName, formatYarnName, parseYarnLibrary, validateDenier, validateYarnName, validateYarnPricing,
  yarnLibraryStorageKey, validateYarnAttributes, normalizeYarnAttributes, type LibraryYarn, type YarnDetails,
} from "../yarn-library-store";
import "./company-yarn-library.css";

export default function SyncedCompanyYarnLibrary({ ownerId, onSaved }: { ownerId: string; onSaved?: (yarns: LibraryYarn[]) => void }) {
  const sync = useYarnSync()!;
  const [error, setError] = useState<string | null>(null);
  const sample = !sync.hasDocument && !sync.view?.revision;
  const yarns = useMemo(() => sample ? initialCompanyYarnDraft({ revision: 0, yarns: [] }).yarns : sync.yarns ?? [], [sample, sync.yarns]);
  useEffect(() => { if (sync.view?.status === "synced" && sync.yarns) onSaved?.(sync.yarns); }, [sync.view?.status, sync.yarns, onSaved]);
  const change = (next: LibraryYarn[]) => {
    const message = sync.change(next); setError(message); return message;
  };
  const add = (name: string, pricing: YarnDetails, denier: number | null) => {
    const message = validateYarnName(yarns, name, denier) ?? validateYarnPricing(pricing) ?? validateDenier(denier) ?? validateYarnAttributes(pricing);
    if (message) return message;
    if (denier === null) return "Enter a denier value.";
    return change([...yarns, { id: crypto.randomUUID(), name: formatNewYarnName(name), denier, ...pricing, ...normalizeYarnAttributes(pricing) }]);
  };
  const update = (id: string, name: string, pricing: YarnDetails, denier: number | null) => {
    const current = yarns.find(y => y.id === id);
    if (!current) return "This yarn is no longer in the library.";
    const message = validateYarnName(yarns, name, denier, id) ?? validateYarnPricing(pricing) ?? validateDenier(denier) ?? validateYarnAttributes(pricing);
    if (message) return message;
    return change(yarns.map(y => y.id === id ? { ...y, name: name === current.name ? name : formatYarnName(name), denier, ...pricing, ...normalizeYarnAttributes(pricing) } : y));
  };
  const importLocal = () => {
    try {
      const raw = readAccountWorkspaceValue(ownerId, yarnLibraryStorageKey);
      if (raw === null) { setError("No existing yarn library was found on this computer for this account."); return; }
      const imported = parseYarnLibrary(raw), merged = [...yarns], ids = new Set(merged.map(y => y.id));
      const labels = new Set(merged.map(y => JSON.stringify([y.name.toLowerCase(), y.denier])));
      for (const yarn of imported) {
        const label = JSON.stringify([yarn.name.toLowerCase(), yarn.denier]);
        if (labels.has(label)) continue;
        const id = ids.has(yarn.id) ? crypto.randomUUID() : yarn.id;
        merged.push({ ...yarn, id }); ids.add(id); labels.add(label);
      }
      change(merged);
    } catch { setError("The saved computer library could not be read. Nothing was changed."); }
  };
  if (sync.yarns === null) return <div className="acct-error" role="alert">Could not read this PC's yarn library. No online data was replaced.<YarnSyncControls /></div>;
  const conflict = sync.view?.status === "conflict";
  const synced = sync.view?.status === "synced";
  return <div className="cyl" data-testid="company-yarn-library">
    <div className="cyl-bar">
      <button className="acct-btn acct-btn-primary cyl-btn" disabled={sync.view?.busy || conflict} onClick={() => {
        if (!change(yarns)) void sync.engine?.run();
      }} data-testid="button-save-company-yarn"><Save size={15} aria-hidden /> Save company library</button>
      {getTeamContext()?.role === "admin" && <button className="acct-btn acct-btn-ghost cyl-btn" onClick={importLocal} data-testid="button-import-local-yarn"><Upload size={15} aria-hidden /> Import library from this computer</button>}
      <span className="cyl-state" data-testid="text-company-yarn-state">{sample ? "Sample library" : synced ? `Saved online, revision ${sync.view?.revision}` : "Saved on this PC · waiting to sync"}</span>
    </div>
    {sample && <p className="cyl-note">Your original yarn list is included as a sample. Review the example prices or use Reset Library, then save the company library.</p>}
    {!sample && <p className="cyl-note">Changes save on this PC and sync automatically when online. Other authorized accounts receive the same company library.</p>}
    {error && <div className="acct-error" role="alert" data-testid="text-company-yarn-error">{error}</div>}
    {sync.view && ["error", "offline", "conflict"].includes(sync.view.status) && <p className="cyl-note" role="status">{sync.view.message} Open Yarn Library sync below for details.</p>}
    <YarnSyncControls />
    <YarnStockControls ownerId={ownerId} disabled={sample || !synced || !!sync.view?.busy || conflict}>
      {inventory => <YarnLibrary yarns={yarns} onAdd={add} onUpdate={update}
        onDelete={id => {
          if (inventory.loading || inventory.error) return "Stock could not be verified. Load stock before deleting a yarn.";
          if ((inventory.stockFor(id)?.entryCount ?? 0) > 0) return "This yarn has purchase history and cannot be deleted.";
          return change(yarns.filter(y => y.id !== id));
        }}
        onReset={() => {
          if (inventory.loading || inventory.error) return "Stock could not be verified. Load stock before resetting the library.";
          if (yarns.some(y => (inventory.stockFor(y.id)?.entryCount ?? 0) > 0)) return "Purchased yarns and their history must be preserved. Remove unused yarns individually.";
          return change([]);
        }}
        showSharing={false} eyebrow="Company Yarn Library" inventory={inventory} />}
    </YarnStockControls>
  </div>;
}

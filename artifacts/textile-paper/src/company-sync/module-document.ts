import { bindAccountStorage } from "../account-storage";
import { parsePaperArchive, hasSheetEntries } from "../paper-workspace";
import { parseWorkspaceBeams } from "../workspace-beams";
import { parseSalesMetres } from "../sales-costing-store";
import { validPickCharge } from "../sales-pick-charges";
import type { SavedSheet } from "../sheet-types";
import { canonicalBeamNavigation } from "../sync-navigation";

export type CompanyModule = "matching" | "costing";
type Snapshot = { version: 1; values: Record<string, string> };
export const emptyModule = JSON.stringify({ version: 1, values: {} });
export const moduleLabel = { matching: "Matching Center", costing: "Costing" };
// Kept aligned with the server whitelist; boundary tests cover both copies.
export const moduleKey = (moduleId: CompanyModule, key: string) => moduleId === "matching"
  ? key === "loom-matching-workspace-beams-v1" || key === "loom-matching-center-v1"
    || /^loom-matching:loom-(?:paper-designs|sheet|paper-quality-names|paper-choices|sales-pick-charges|sales-fabric-pricing)-v[12]:matching-[a-zA-Z0-9_-]+$/.test(key)
  : /^loom-sales-(?:metres|global-pick-default|global-gst-default)-v1$/.test(key);

export function canonicalModule(moduleId: CompanyModule, raw: string) {
  if (raw.length > 4_000_000 || /data:(?:image|application|video|audio)\//i.test(raw)) throw new Error("Module metadata is too large or contains embedded file bytes. Local data was not changed.");
  const value = JSON.parse(raw) as Snapshot;
  if (!value || value.version !== 1 || !value.values || typeof value.values !== "object" || Array.isArray(value.values)) throw new Error("Invalid company module copy.");
  const values: Record<string, string> = {};
  for (const [key, content] of Object.entries(value.values).sort(([a], [b]) => a.localeCompare(b))) {
    if (!moduleKey(moduleId, key) || typeof content !== "string") throw new Error("This copy contains another workspace's data.");
    const item: unknown = JSON.parse(content);
    if (key.includes("loom-paper-designs-v1")) parsePaperArchive(content);
    if (key === "loom-matching-workspace-beams-v1") {
      const state = parseWorkspaceBeams(content);
      if (state.beams.some(beam => beam.tabs.some(tab => !tab.id.startsWith("matching-")))) throw new Error("Matching pages contain a Designer page.");
    }
    if (key === "loom-sales-metres-v1") parseSalesMetres(content);
    if (key.includes("global-")) {
      const rate = (item as { rate?: unknown } | null)?.rate;
      if (rate !== null && (!validPickCharge(rate) || rate === "" || (key.includes("-gst-") && Number(rate) > 100))) throw new Error("Invalid default Costing rate.");
    }
    values[key] = JSON.stringify(item);
  }
  // The authoritative archive already contains the active paper. Excluding
  // its hydration cache prevents an idle remount from making another revision.
  for (const [key, content] of Object.entries(values)) {
    if (!key.includes("loom-paper-designs-v1")) continue;
    const archive = parsePaperArchive(content);
    if (archive.activeId && archive.documents.some(doc => doc.id === archive.activeId)) {
      delete values[key.replace("loom-paper-designs-v1", "loom-sheet-v2")];
      values[key] = JSON.stringify({ ...archive, activeId: archive.documents[0]!.id });
    }
  }
  if (values["loom-matching-workspace-beams-v1"]) values["loom-matching-workspace-beams-v1"] = canonicalBeamNavigation(values["loom-matching-workspace-beams-v1"]);
  for (const [key, content] of Object.entries(values)) {
    if (!key.includes("loom-sheet-v2")) continue;
    const sheet = JSON.parse(content) as SavedSheet;
    if (!hasSheetEntries(sheet)) values[key] = JSON.stringify({
      ...sheet,
      warpRows: sheet.warpRows.map((row, i) => ({ ...row, id: `sync-warp-${i}` })),
      weftRows: sheet.weftRows.map((row, i) => ({ ...row, id: `sync-weft-${i}` })),
      edgeRows: Object.fromEntries(Object.entries(sheet.edgeRows).map(([name, row]) => [name, { ...row, id: `sync-${name}` }])),
    });
  }
  return JSON.stringify({ version: 1, values });
}
export function moduleCount(raw: string) {
  const snapshot = JSON.parse(raw) as Snapshot;
  return Object.entries(snapshot.values).reduce((n, [key, content]) =>
    n + (key.includes("loom-paper-designs-v1") ? parsePaperArchive(content).documents.length : 0), 0)
    || Object.keys(snapshot.values).length;
}
export function moduleStorage(moduleId: CompanyModule, bound = bindAccountStorage()) {
  const capture = () => {
    const keys = bound.keys().filter(key => moduleKey(moduleId, key));
    if (!keys.length) return null;
    return canonicalModule(moduleId, JSON.stringify({ version: 1, values: Object.fromEntries(keys.map(key => [key, bound.getItem(key)])) }));
  };
  const write = (snapshot: Snapshot) => {
    for (const [key, value] of Object.entries(snapshot.values)) bound.setItem(key, value);
    for (const key of bound.keys().filter(key => moduleKey(moduleId, key))) if (!(key in snapshot.values)) bound.removeItem(key);
  };
  return {
    getItem: () => capture(),
    setItem: (_key: string, raw: string) => {
      if (!bound.isCurrent()) throw new Error("The active account changed.");
      const next = JSON.parse(canonicalModule(moduleId, raw)) as Snapshot;
      const previous = JSON.parse(capture() ?? emptyModule) as Snapshot;
      try { write(next); }
      catch {
        try { write(previous); } catch { /* Durable recovery was saved before applying. */ }
        throw new Error("Not enough PC storage. The recovery copy is safe; no online copy was replaced.");
      }
    },
  };
}

import {
  getTeamWorkspace, getTeamYarnNames, publishTeamYarnNames, saveTeamWorkspace,
  listTeamWorkspaceVersions, type CloudWorkspace,
} from "@workspace/api-client-react";
import { accountStorage } from "./account-storage";
import { hasSheetEntries, parsePaperArchive } from "./paper-workspace";
import type { SavedSheet } from "./sheet-types";
import { setSharedYarnNames, teamHeaders, type TeamContext } from "./team-runtime";
import { teamAssetUrl, uploadTeamBlob } from "./team-files";
import { readSyncState, writeSyncState, type SyncState, type WorkspaceSnapshot } from "./team-sync-store";

// Deliberately exclude yarn pricing, account settings, credentials and all
// arbitrary localStorage keys. This is paper sharing, not computer-folder sync.
export const sharedPaperKey = /^loom-(?:paper-designs|sheet|quality-names|paper-quality-names|paper-choices|paper-quality-choices|workspace-tabs|workspace-beams|sales-pick-charges|sales-fabric-pricing)-v[12](?::[a-zA-Z0-9_-]+)*$/;
function paperStorageKeys() {
  return Array.from({ length: accountStorage.length }, (_, index) => accountStorage.key(index))
    .filter((key): key is string => !!key && sharedPaperKey.test(key)).sort();
}
export function captureWorkspace(): WorkspaceSnapshot {
  const values: Record<string, string> = {};
  for (const key of paperStorageKeys()) {
    const value = accountStorage.getItem(key);
    if (value !== null) values[key] = value;
  }
  return canonicalSnapshot({ version: 1, values });
}
function canonicalSnapshot(snapshot: WorkspaceSnapshot): WorkspaceSnapshot {
  const values = { ...snapshot.values };
  // A sheet key is just the editor's hydration cache when the authoritative
  // archive already contains the active paper. Publishing this duplicate cache
  // made merely opening an admin viewer look like a competing paper edit.
  for (const [key, value] of Object.entries(values)) {
    if (!key.startsWith("loom-paper-designs-v1")) continue;
    const archive = parsePaperArchive(value);
    if (archive.activeId && archive.documents.some(document => document.id === archive.activeId)) {
      delete values[key.replace("loom-paper-designs-v1", "loom-sheet-v2")];
    }
  }
  for (const [key, value] of Object.entries(values)) {
    if (!key.startsWith("loom-sheet-v2")) continue;
    const sheet = JSON.parse(value) as SavedSheet;
    if (!hasSheetEntries(sheet)) {
      // Blank row UUIDs are not user edits. Preserve all entered values while
      // making a newly opened empty workspace identical on both computers.
      values[key] = JSON.stringify({
        ...sheet,
        warpRows: sheet.warpRows.map((row, index) => ({ ...row, id: `team-draft-warp-${index}` })),
        weftRows: sheet.weftRows.map((row, index) => ({ ...row, id: `team-draft-weft-${index}` })),
        edgeRows: Object.fromEntries(Object.entries(sheet.edgeRows).map(([name, row]) => [name, { ...row, id: `team-draft-${name}` }])),
      });
    }
  }
  return { version: 1, values };
}
export function validateSnapshot(value: unknown): WorkspaceSnapshot {
  if (!value || typeof value !== "object") throw new Error("पेपर फ़ाइल सही नहीं है।");
  const data = value as WorkspaceSnapshot;
  if (data.version !== 1 || !data.values || typeof data.values !== "object" || Array.isArray(data.values)) throw new Error("पेपर फ़ाइल सही नहीं है।");
  for (const [key, content] of Object.entries(data.values)) {
    if (!sharedPaperKey.test(key) || typeof content !== "string") throw new Error("इस फ़ाइल में पेपर से अलग डेटा है। पुराना डेटा नहीं बदला गया।");
    if (/^loom-paper-designs-/.test(key)) parsePaperArchive(content);
    else JSON.parse(content);
  }
  return canonicalSnapshot(data);
}
export function replaceWorkspace(snapshot: WorkspaceSnapshot) {
  const normalized = validateSnapshot(snapshot);
  const previous = captureWorkspace();
  const write = (value: WorkspaceSnapshot) => {
    for (const key of paperStorageKeys()) if (!(key in value.values)) accountStorage.removeItem(key);
    for (const [key, content] of Object.entries(value.values)) accountStorage.setItem(key, content);
  };
  try { write(normalized); } catch {
    try { write(previous); } catch { /* Full previous copy was saved to IndexedDB before entering this function. */ }
    throw new Error("ब्राउज़र की जगह कम है। रिकवरी कॉपी सुरक्षित है; स्टोरेज खाली करके वही कॉपी फिर खोलें।");
  }
}
async function fingerprint(snapshot: WorkspaceSnapshot) {
  const sorted = { version: 1, values: Object.fromEntries(Object.entries(snapshot.values).sort(([a], [b]) => a.localeCompare(b))) };
  const bytes = new TextEncoder().encode(JSON.stringify(sorted));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
}
export function teamError(error: unknown) {
  const api = error as { data?: { error?: string }; status?: number };
  if (api?.status === 401) return "सत्र समाप्त या एक्सेस बंद है। लोकल बदलाव सुरक्षित हैं; फिर लॉग इन करें।";
  return api?.data?.error || (error instanceof Error ? error.message : "सिंक नहीं हुआ। इंटरनेट जाँचें।");
}
export type SyncView = { enabled: boolean; message: string; busy: boolean; conflict: boolean; revision: number; recoveries: number };
type Config = {
  context: TeamContext;
  onView: (view: SyncView) => void;
  onApply: (snapshot: WorkspaceSnapshot, stillCurrent: () => boolean) => void;
  getAdminYarnNames: () => string[] | null;
};
export class TeamSync {
  private state: SyncState = { enabled: false, revision: 0, fingerprint: "", recoveries: [] };
  private stopped = false;
  private busy = false;
  private conflict: { head: CloudWorkspace; snapshot: WorkspaceSnapshot } | null = null;
  private abort = new AbortController();
  private timer?: ReturnType<typeof setInterval>;
  private lastYarnNames: string | null = null;
  private get key() { return `${this.config.context.ownerId}:${this.config.context.workspaceId}`; }
  private get options() { return { signal: this.abort.signal, headers: teamHeaders(this.config.context) }; }
  constructor(private config: Config) {}
  private view(message: string) {
    this.lastMessage = message;
    if (!this.stopped) this.config.onView({ enabled: this.state.enabled, message, busy: this.busy, conflict: !!this.conflict, revision: this.state.revision, recoveries: this.state.recoveries.length });
  }
  private async persist() { if (!this.stopped) await writeSyncState(this.key, this.state); }
  async start() {
    try {
      const saved = await readSyncState(this.key);
      if (this.stopped) return;
      this.state = saved ?? { ...this.state, enabled: this.config.context.workspaceId !== "main" };
      await this.run();
      if (!this.stopped) this.timer = setInterval(() => { void this.run(); }, 12000);
    } catch (error) { this.view(teamError(error)); }
  }
  stop() { this.stopped = true; this.abort.abort(); if (this.timer) clearInterval(this.timer); }
  async enable() { this.state.enabled = true; await this.persist(); await this.run(); }
  private async download(head: CloudWorkspace) {
    if (!head.assetId) return { version: 1 as const, values: {} };
    const response = await fetch(teamAssetUrl(this.config.context, head.assetId), this.options);
    if (!response.ok) throw new Error("सर्वर वाला पेपर नहीं खुला। कोई लोकल पेपर नहीं बदला गया।");
    return validateSnapshot(await response.json());
  }
  private async protectLocal(preserve = false) {
    let normalCopies = 0;
    this.state.recoveries = [{ createdAt: new Date().toISOString(), snapshot: captureWorkspace(), protected: preserve }, ...this.state.recoveries]
      .filter(copy => copy.protected || ++normalCopies <= 3);
    await this.persist();
  }
  private async apply(snapshot: WorkspaceSnapshot, expectedFingerprint: string, preserve = false) {
    await this.protectLocal(preserve);
    if (this.stopped) return false;
    const current = await fingerprint(captureWorkspace());
    if (current !== expectedFingerprint) throw new Error("इस बीच लोकल पेपर बदला है। फिर से सिंक करें; दोनों कॉपी सुरक्षित हैं।");
    this.config.onApply(snapshot, () => !this.stopped);
    return true;
  }
  private async yarns() {
    const names = await getTeamYarnNames(this.options);
    if (this.stopped) return;
    if (this.config.context.workspaceId !== "main") setSharedYarnNames(names);
    if (this.config.context.role !== "admin") return;
    const local = this.config.getAdminYarnNames();
    if (!local) return;
    const signature = JSON.stringify(local);
    // Do not let a second computer's old/default catalogue replace names on
    // first load. Subsequent actual local-library changes are published.
    if ((!names.length && local.length) || (this.lastYarnNames !== null && signature !== this.lastYarnNames)) {
      await publishTeamYarnNames({ names: local }, this.options);
    }
    this.lastYarnNames = signature;
  }
  async run() {
    if (this.busy || this.stopped || this.conflict) return;
    this.busy = true;
    this.view("सिंक की जाँच…");
    try {
      await this.yarns();
      if (this.stopped) return;
      if (!this.state.enabled) { this.view("पेपर अभी केवल इस कंप्यूटर पर हैं। सिंक चालू करने पर इस अकाउंट से जुड़ेंगे।"); return; }
      const local = captureWorkspace();
      const localFingerprint = await fingerprint(local);
      const head = await getTeamWorkspace(this.config.context.workspaceId, this.options);
      if (this.stopped) return;
      if (head.revision !== this.state.revision) {
        const remote = await this.download(head);
        const remoteFingerprint = await fingerprint(remote);
        if (this.stopped) return;
        if (localFingerprint !== this.state.fingerprint && Object.keys(local.values).length && localFingerprint !== remoteFingerprint) {
          this.conflict = { head, snapshot: remote };
          this.view("दोनों तरफ़ बदलाव हैं। कोई कॉपी नहीं मिटाई गई। नीचे अपना विकल्प चुनें।");
          return;
        }
        if (localFingerprint !== remoteFingerprint && !await this.apply(remote, localFingerprint)) return;
        this.state.revision = head.revision;
        this.state.fingerprint = remoteFingerprint;
        await this.persist();
      } else if (localFingerprint !== this.state.fingerprint) {
        const blob = new Blob([JSON.stringify(local)], { type: "application/json" });
        if (blob.size > 64 * 1024 * 1024) throw new Error("इस वर्कस्पेस का पेपर डेटा 64 MB से बड़ा है। लोकल काम सुरक्षित है; छोटे अलग वर्कस्पेस में बाँटें।");
        const uploaded = await uploadTeamBlob(this.config.context, blob, "papers.json", "snapshot", undefined, this.abort.signal);
        if (this.stopped) return;
        const saved = await saveTeamWorkspace(this.config.context.workspaceId, { assetId: uploaded.id, expectedRevision: this.state.revision }, this.options);
        if (this.stopped) return;
        this.state.revision = saved.revision;
        this.state.fingerprint = localFingerprint;
        await this.persist();
      }
      this.view(`पेपर सिंक हैं · वर्जन ${this.state.revision} · अटैचमेंट ऑनलाइन साझा हैं`);
    } catch (error) {
      if (this.stopped) return;
      this.view((error as { status?: number })?.status === 409 ? "दूसरी तरफ़ बदलाव हुआ है। फिर से सिंक करके दोनों कॉपी देखें।" : teamError(error));
    } finally { this.busy = false; if (!this.stopped) this.config.onView(this.lastView()); }
  }
  private lastMessage = "";
  private lastView(): SyncView {
    return { enabled: this.state.enabled, message: this.lastMessage, busy: false, conflict: !!this.conflict, revision: this.state.revision, recoveries: this.state.recoveries.length };
  }
  async resolve(choice: "server" | "local") {
    if (!this.conflict || this.busy) return;
    this.busy = true;
    try {
      const conflict = this.conflict;
      const currentFingerprint = await fingerprint(captureWorkspace());
      if (choice === "server") {
        if (!await this.apply(conflict.snapshot, currentFingerprint, true)) return;
        this.state.fingerprint = await fingerprint(conflict.snapshot);
      } else {
        await this.protectLocal(true);
        this.state.fingerprint = await fingerprint(conflict.snapshot);
      }
      this.state.revision = conflict.head.revision;
      await this.persist();
      this.conflict = null;
    } catch (error) { this.view(teamError(error)); }
    finally { this.busy = false; }
    if (!this.conflict) await this.run();
  }
  async versions() { return listTeamWorkspaceVersions(this.config.context.workspaceId, this.options); }
  async restore(version: CloudWorkspace) {
    if (this.busy || this.stopped) return;
    this.busy = true;
    try {
      const before = await fingerprint(captureWorkspace());
      const snapshot = await this.download(version);
      if (!await this.apply(snapshot, before, true)) return;
      this.conflict = null;
      // Treat restoration as a fresh local edit; normal optimistic revision
      // checks prevent overwriting a newer server edit.
      await this.persist();
    } finally { this.busy = false; }
    await this.run();
  }
  localCopies() {
    return this.state.recoveries.map((copy, index) => ({
      index, createdAt: copy.createdAt, protected: !!copy.protected,
      papers: Object.entries(copy.snapshot.values).reduce((total, [key, value]) =>
        total + (key.startsWith("loom-paper-designs-v1") ? parsePaperArchive(value).documents.length : 0), 0),
    }));
  }
  async recoverLocal(index = 0, createdAt?: string) {
    const saved = createdAt ? this.state.recoveries.find(copy => copy.createdAt === createdAt) : this.state.recoveries[index];
    if (!saved || this.busy || this.stopped) return;
    this.busy = true;
    try {
      const before = await fingerprint(captureWorkspace());
      if (!await this.apply(saved.snapshot, before, true)) return;
      this.conflict = null;
    } finally { this.busy = false; }
    await this.run();
  }
}

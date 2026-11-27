import { EMPTY_LOOM_SHED, loomShedKey, parseLoomShed } from "./loom-shed-model";
import { emptyLoomSyncState, type LoomSyncState } from "./loom-sync-store";
import type { LoomSyncView } from "./loom-sync-context";
import { mergeJsonContent } from "../sync-merge";

export type LoomCloudCopy = { revision: number; content: string | null; updatedAt: string | null };
type Config = {
  document?: {
    key: string; empty: string; label: string;
    canonical: (content: string) => string;
    count: (content: string) => number;
  };
  storage: Pick<Storage, "getItem" | "setItem">;
  store: { read: () => Promise<LoomSyncState | null>; write: (state: LoomSyncState) => Promise<void> };
  get: () => Promise<LoomCloudCopy>;
  put: (content: string, expectedRevision: number) => Promise<LoomCloudCopy>;
  isCurrent: () => boolean;
  canApply: () => boolean;
  onApply: () => void;
  onView: (view: LoomSyncView) => void;
};
const empty = JSON.stringify(EMPTY_LOOM_SHED);
export function canonicalLoom(content: string) {
  if (content.length > 4_000_000) throw new Error("This Loom Shed is too large to sync. Your local copy was not changed.");
  return JSON.stringify(parseLoomShed(content));
}
const machineCount = (content: string) => parseLoomShed(content).rows.reduce((n, row) => n + row.machines.length, 0);
const text = (error: unknown) => error instanceof Error ? error.message : "Loom Shed sync is unavailable. Local machines are safe.";

export class LoomSyncEngine {
  private state = emptyLoomSyncState();
  private initialized = false;
  private stopped = false;
  private busy = false;
  private remote: LoomCloudCopy | null = null;
  private status: LoomSyncView["status"] = "local";
  private message = "Saved on this PC. Checking company Loom Shed sync…";
  constructor(private config: Config) {}
  private get key() { return this.config.document?.key ?? loomShedKey; }
  private get empty() { return this.config.document?.empty ?? empty; }
  private canonical(content: string) { return (this.config.document?.canonical ?? canonicalLoom)(content); }
  private count(content: string) { return (this.config.document?.count ?? machineCount)(content); }
  private active() { return !this.stopped && this.config.isCurrent(); }
  stop() { this.stopped = true; }
  notifyLocal() {
    if (this.config.storage.getItem(this.key) === null) {
      this.state.baseRevision = null; this.state.baseContent = null;
    }
    this.emit(this.status === "conflict" ? "conflict" : this.state.paused ? "paused" : "local",
      this.status === "conflict" ? this.message : this.state.paused ? "Saved on this PC. Auto sync is paused." : "Saved on this PC. Waiting to sync…");
  }
  private check() { if (!this.active()) throw new Error("The active workspace changed. No local copy was replaced."); }
  private local() { this.check(); return this.canonical(this.config.storage.getItem(this.key) ?? this.empty); }
  private async persist() {
    this.check();
    await this.config.store.write(structuredClone(this.state));
    this.check();
  }
  private emit(status = this.status, message = this.message) {
    if (!this.active()) return;
    this.status = status; this.message = message;
    let count = 0;
    try { count = this.count(this.local()); } catch { /* Keep the parse error visible through the caller. */ }
    this.config.onView({
      status, message: this.config.document ? message.replaceAll("Loom Shed", this.config.document.label).replaceAll("machine editor", "open editor").replaceAll("machines", "entries") : message,
      busy: this.busy, revision: this.remote?.revision ?? this.state.baseRevision ?? 0,
      updatedAt: this.remote?.updatedAt ?? null, localMachines: count,
      onlineMachines: this.remote?.content ? this.count(this.remote.content) : this.remote ? 0 : null,
      paused: this.state.paused,
      recoveries: this.state.recoveries.map(({ id, createdAt, content, label }) => ({ id, createdAt, label, machines: this.count(content) })),
    });
  }
  private async init() {
    if (this.initialized) return;
    const missingLocal = this.config.storage.getItem(this.key) === null;
    const saved = await this.config.store.read();
    this.check();
    if (saved) {
      if (saved.version !== 1 || typeof saved.paused !== "boolean" || !Array.isArray(saved.recoveries)
        || (saved.baseRevision !== null && (!Number.isSafeInteger(saved.baseRevision) || saved.baseRevision < 0))
        || (saved.baseContent !== null && typeof saved.baseContent !== "string")
        || (saved.baseRevision !== null && saved.baseContent === null)) throw new Error("Saved sync history could not be read. No machines were changed.");
      if (saved.baseContent !== null) this.canonical(saved.baseContent);
      for (const copy of saved.recoveries) {
        if (!copy || typeof copy.id !== "string" || typeof copy.createdAt !== "string" || typeof copy.label !== "string" || typeof copy.content !== "string") throw new Error("Local recovery history is unreadable. Online sync is stopped.");
        this.canonical(copy.content);
      }
      this.state = saved;
    }
    if (missingLocal) { this.state.baseRevision = null; this.state.baseContent = null; }
    if (!saved || missingLocal) await this.persist();
    this.initialized = true;
  }
  private async fetchRemote() {
    const head = await this.config.get();
    this.check();
    if (!head || !Number.isSafeInteger(head.revision) || head.revision < 0
      || (head.updatedAt !== null && typeof head.updatedAt !== "string")
      || (head.revision === 0 ? head.content !== null : typeof head.content !== "string")) throw new Error("Invalid online Loom Shed response. Your local machines were not changed.");
    this.remote = { ...head, content: head.content === null ? null : this.canonical(head.content) };
    return this.remote;
  }
  private async remember(content: string, label: string) {
    if (!this.state.recoveries.some(copy => copy.content === content)) {
      this.state.recoveries.unshift({ id: crypto.randomUUID(), createdAt: new Date().toISOString(), content, label });
      this.state.recoveries = this.state.recoveries.slice(0, 10);
    }
    // Always await durable recovery before replacing a PC copy or resolving.
    await this.persist();
  }
  private async acknowledge(head: LoomCloudCopy, content: string) {
    this.state.baseRevision = head.revision;
    this.state.baseContent = content;
    await this.persist();
  }
  private async apply(content: string, expectedLocal: string) {
    if (!this.config.canApply()) throw new Error("Close the machine editor before receiving an online copy. Your draft is safe.");
    await this.remember(expectedLocal, "Before receiving another copy");
    this.check();
    if (!this.config.canApply() || this.local() !== expectedLocal) throw new Error("The local Loom Shed changed. Sync again after closing the editor.");
    this.config.storage.setItem(this.key, content);
    this.config.onApply();
  }
  private async upload(content: string, revision: number) {
    const saved = await this.config.put(content, revision);
    this.check();
    if (!saved || saved.content === null || this.canonical(saved.content) !== content
      || !Number.isSafeInteger(saved.revision) || saved.revision <= 0) throw new Error("Online save was not confirmed. Your PC copy remains safe.");
    this.remote = saved;
    await this.acknowledge(saved, content);
  }
  private async work(action: () => Promise<void>) {
    if (this.busy || !this.active()) return;
    this.busy = true; this.emit();
    try { await this.init(); await action(); }
    catch (error) {
      const detail = error as { status?: number; code?: string; data?: { code?: string } };
      const conflict = detail.code === "LOOM_REVISION_CONFLICT" || detail.data?.code === "LOOM_REVISION_CONFLICT";
      this.emit(conflict ? "conflict" : detail.status === 0 || error instanceof TypeError ? "offline" : "error", text(error));
    } finally { this.busy = false; this.emit(); }
  }
  async run() {
    await this.work(async () => {
      if (this.state.paused) { this.emit("paused", "Auto sync is paused. Changes remain saved on this PC."); return; }
      if (this.status !== "conflict") this.emit("syncing", "Checking your company's Loom Shed…");
      const head = await this.fetchRemote();
      const local = this.local(), online = head.content ?? this.empty;
      if (this.state.baseRevision !== null && head.revision < this.state.baseRevision) {
        this.emit("conflict", "The online revision is older than this PC last received. Nothing was replaced. Choose a copy explicitly.");
        return;
      }
      if (local === online) {
        await this.acknowledge(head, online);
        this.emit(head.revision ? "synced" : "local", head.revision ? "Loom Shed is synced with your company account." : "Saved on this PC. No company Loom Shed has been uploaded yet.");
        return;
      }
      const baseline = this.state.baseContent;
      // Clearing a browser cache is NOT an intentional company-wide deletion.
      // A user deletion is an explicitly saved empty document, never a missing key.
      const newPC = local === this.empty && (this.state.baseRevision === null || this.config.storage.getItem(this.key) === null);
      const newCompany = this.state.baseRevision === null && head.revision === 0;
      if (newPC || (baseline !== null && local === baseline)) {
        if (!this.config.canApply()) { this.emit("local", "An online copy is ready. Close the editor to receive it; your draft is safe."); return; }
        await this.apply(online, local);
        await this.acknowledge(head, online);
      } else if (newCompany || (baseline !== null && online === baseline)) {
        if (baseline !== null && baseline !== local) await this.remember(baseline, "Previous synced copy before local changes");
        await this.upload(local, head.revision);
      } else if (baseline !== null) {
        const merged = mergeJsonContent(baseline, local, online);
        if (!merged.content) {
          this.emit("conflict", "Both this PC and the online copy changed the same detail. Neither copy was replaced. Choose which copy to use.");
          return;
        }
        const content = this.canonical(merged.content);
        if (!this.config.canApply()) { this.emit("local", "The online copy changed while the editor is open. Close it to merge; this PC copy is safe."); return; }
        if (content !== local) await this.apply(content, local);
        if (content === online) await this.acknowledge(head, content);
        else await this.upload(content, head.revision);
      } else {
        this.emit("conflict", "Both this PC and the online copy have changes. Neither copy has been replaced. Choose which copy to use.");
        return;
      }
      this.emit("synced", "Loom Shed is synced with your company account.");
    });
  }
  async pause(paused: boolean) {
    await this.work(async () => {
      this.state.paused = paused; await this.persist();
      this.emit(paused ? "paused" : "local", paused ? "Auto sync paused. Changes remain on this PC." : "Auto sync resumed.");
    });
    if (!paused) await this.run();
  }
  async resolve(choice: "local" | "online") {
    await this.work(async () => {
      if (!this.config.canApply()) throw new Error("Close the machine editor before choosing a copy.");
      const head = await this.fetchRemote(), local = this.local(), online = head.content ?? this.empty;
      if (choice === "online") {
        await this.apply(online, local);
        await this.acknowledge(head, online);
      } else {
        await this.remember(online, `Online version ${head.revision} before choosing this PC`);
        await this.upload(local, head.revision);
      }
      this.emit("synced", "Your chosen copy is synced. The other copy is kept in recovery history.");
    });
  }
  async recover(id: string) {
    await this.work(async () => {
      const copy = this.state.recoveries.find(item => item.id === id);
      if (!copy) throw new Error("That local recovery copy is no longer available.");
      if (!this.config.canApply()) throw new Error("Close the machine editor before restoring a copy.");
      const content = this.canonical(copy.content), before = this.local();
      // Persist paused first: an interrupted restore must never auto-upload.
      this.state.paused = true;
      await this.persist();
      await this.apply(content, before);
      this.emit("paused", "Recovery copy restored on this PC. Auto sync is paused; review the machines before resuming.");
    });
  }
  async download(id?: string) {
    if (!id) return this.local();
    await this.init(); this.check();
    const copy = this.state.recoveries.find(item => item.id === id);
    if (!copy) throw new Error("Recovery copy not found.");
    return this.canonical(copy.content);
  }
}
// The same recovery/CAS state machine serves other validated, single-company
// metadata documents. Each caller supplies its own strict codec and storage.
export { LoomSyncEngine as OfflineDocumentSyncEngine };

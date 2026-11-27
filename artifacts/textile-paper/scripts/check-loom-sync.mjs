import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = new URL('../', import.meta.url).pathname;
await build({ stdin: { contents: `
export * from './src/loom-shed/loom-sync-engine';
export * from './src/loom-shed/loom-shed-model';
export * from './src/sync-merge';
export * from '../api-server/src/lib/loom-shed-content';
`, resolveDir: root, loader: 'ts' }, outfile: `${root}.cache/loom-sync-tests.cjs`, bundle: true, platform: 'node', format: 'cjs' });
const m = require(`${root}.cache/loom-sync-tests.cjs`);
const empty = JSON.stringify(m.EMPTY_LOOM_SHED);
const populated = name => JSON.stringify(m.addLoomRow(m.EMPTY_LOOM_SHED, name, 1, 1, 'vertical'));
const updateMachine = (raw, field, value) => {
  const state = JSON.parse(raw);
  state.rows[0].machines[0][field] = value;
  return JSON.stringify(state);
};
const edit = (raw, name) => {
  const state = JSON.parse(raw);
  return JSON.stringify(m.renameLoomRow(state, state.rows[0].id, name));
};
const cloud = () => ({
  head: { revision: 0, content: null, updatedAt: null }, writes: 0, offline: false,
  beforePut: null,
  async get() { if (this.offline) throw Object.assign(new Error('Offline test'), { status: 0 }); return structuredClone(this.head); },
  async put(content, revision) {
    if (this.offline) throw Object.assign(new Error('Offline test'), { status: 0 });
    if (this.beforePut) { const fn = this.beforePut; this.beforePut = null; await fn(); }
    if (revision !== this.head.revision) throw Object.assign(new Error('Revision conflict'), { status: 409, data: { code: 'LOOM_REVISION_CONFLICT' } });
    m.validateLoomContent(content);
    this.writes++;
    this.head = { revision: revision + 1, content, updatedAt: new Date().toISOString() };
    return structuredClone(this.head);
  },
});
function pc(server, content = null) {
  const client = { raw: content, meta: null, view: null, active: true, draft: false, applied: 0, quota: false, metaFailure: false, afterStore: null };
  const create = () => new m.LoomSyncEngine({
    storage: {
      getItem: () => client.raw,
      setItem: (_key, value) => { if (client.quota) throw new Error('Quota test'); client.raw = value; },
    },
    store: {
      read: async () => structuredClone(client.meta),
      write: async value => {
        if (client.metaFailure) throw new Error('IDB recovery quota test');
        client.meta = structuredClone(value);
        if (client.afterStore) { const fn = client.afterStore; client.afterStore = null; await fn(); }
      },
    },
    get: () => server.get(), put: (raw, rev) => server.put(raw, rev),
    isCurrent: () => client.active, canApply: () => !client.draft,
    onApply: () => client.applied++, onView: view => { client.view = view; },
  });
  client.engine = create();
  client.reopen = () => { client.engine.stop(); client.engine = create(); };
  return client;
}
// The new empty home PC must NEVER erase an as-yet-offline office PC.
const server = cloud(), officeRaw = populated('Original office department');
const home = pc(server);
await home.engine.run();
assert.equal(server.writes, 0);
assert.equal(home.meta.baseRevision, 0);
const office = pc(server, officeRaw);
await office.engine.run();
assert.equal(server.writes, 1);
assert.equal(office.raw, officeRaw, 'Initial upload does not rewrite local machines');
await home.engine.run();
assert.equal(home.raw, officeRaw);
assert.equal(home.applied, 1);
const stableRevision = server.head.revision;
await home.engine.run(); await office.engine.run();
assert.equal(server.head.revision, stableRevision, 'Idle polling cannot produce new revisions');
// Offline edits survive a restart and upload after reconnection.
server.offline = true;
home.raw = edit(home.raw, 'Home offline edit');
home.reopen();
await home.engine.run();
assert.equal(home.view.status, 'offline');
assert.equal(JSON.parse(home.raw).rows[0].name, 'Home offline edit');
server.offline = false;
await home.engine.run();
assert.equal(server.head.content, home.raw);
await office.engine.run();
assert.equal(office.raw, home.raw);
assert.ok(office.meta.recoveries.some(copy => copy.content === officeRaw));
// Independent changes to one machine merge; the pre-merge local version remains recoverable.
const mergeServer = cloud(), mergeOffice = pc(mergeServer, populated('Shared loom')), mergeHome = pc(mergeServer);
await mergeOffice.engine.run(); await mergeHome.engine.run();
mergeOffice.raw = updateMachine(mergeOffice.raw, 'beamRemaining', '420');
mergeHome.raw = updateMachine(mergeHome.raw, 'rpm', '450');
await mergeOffice.engine.run(); await mergeHome.engine.run();
assert.equal(mergeHome.view.status, 'synced');
assert.equal(JSON.parse(mergeHome.raw).rows[0].machines[0].beamRemaining, '420');
assert.equal(JSON.parse(mergeHome.raw).rows[0].machines[0].rpm, '450');
assert.ok(mergeHome.meta.recoveries.some(copy => {
  const machine = JSON.parse(copy.content).rows[0]?.machines[0];
  return machine?.rpm === '450' && machine?.beamRemaining === '500';
}), 'The pre-merge local copy should remain recoverable.');
// Both PCs change without seeing the other's changes: neither is overwritten.
office.raw = edit(office.raw, 'Office concurrent edit');
home.raw = edit(home.raw, 'Home concurrent edit');
await office.engine.run();
const onlineBeforeConflict = server.head.content, homeBeforeConflict = home.raw;
await home.engine.run();
assert.equal(home.view.status, 'conflict');
assert.equal(server.head.content, onlineBeforeConflict);
assert.equal(home.raw, homeBeforeConflict);
await home.engine.resolve('online');
assert.equal(home.raw, onlineBeforeConflict);
assert.ok(home.meta.recoveries.some(copy => copy.content === homeBeforeConflict));
// Choosing the PC copy keeps the online copy in durable recovery first.
home.raw = edit(home.raw, 'Chosen home copy');
office.raw = edit(office.raw, 'Second office edit');
await office.engine.run(); await home.engine.run();
assert.equal(home.view.status, 'conflict');
const keptOnline = server.head.content;
await home.engine.resolve('local');
assert.equal(server.head.content, home.raw);
assert.ok(home.meta.recoveries.some(copy => copy.content === keptOnline));
// Recovery is local-only and leaves auto sync paused.
const recovery = home.meta.recoveries.find(copy => copy.content === homeBeforeConflict);
const onlineBeforeRecovery = structuredClone(server.head), beforeRecovery = home.raw;
await home.engine.recover(recovery.id);
assert.equal(home.raw, homeBeforeConflict);
assert.equal(home.meta.paused, true);
assert.ok(home.meta.recoveries.some(copy => copy.content === beforeRecovery));
await home.engine.run();
assert.deepEqual(server.head, onlineBeforeRecovery);
assert.equal(await home.engine.download(recovery.id), homeBeforeConflict);
home.reopen(); await home.engine.run();
assert.equal(home.view.status, 'paused');
assert.equal(home.raw, homeBeforeConflict);
// Draft safety: downloads wait until the local form is closed.
await office.engine.run();
home.meta.paused = false; home.reopen();
home.raw = office.raw; home.meta.baseContent = office.raw; home.meta.baseRevision = server.head.revision; home.reopen();
office.raw = edit(office.raw, 'Incoming after draft');
await office.engine.run();
home.draft = true;
const beforeDraft = home.raw;
await home.engine.run();
assert.equal(home.raw, beforeDraft);
assert.match(home.view.message, /Close the editor/);
home.draft = false; await home.engine.run();
assert.equal(home.raw, office.raw);
// API race: another PC wins between GET and PUT. CAS stops stale upload.
home.raw = edit(home.raw, 'Race losing local');
server.beforePut = async () => { server.head = { ...server.head, revision: server.head.revision + 1, content: edit(server.head.content, 'Race winner') }; };
await home.engine.run();
assert.equal(home.view.status, 'conflict');
assert.equal(JSON.parse(server.head.content).rows[0].name, 'Race winner');
assert.equal(JSON.parse(home.raw).rows[0].name, 'Race losing local');
// Deliberate deletion after a known baseline syncs; initial empty PC did not.
const deletion = pc(server);
await deletion.engine.run();
deletion.raw = null;
await deletion.engine.run();
assert.equal(deletion.raw, server.head.content, 'Clearing localStorage cannot delete the company Loom Shed');
deletion.raw = empty;
await deletion.engine.run();
assert.equal(server.head.content, empty);
// An online reset/downgrade cannot erase a known good offline PC copy.
const resetServer = cloud(), preserved = pc(resetServer, populated('Keep after server reset'));
await preserved.engine.run();
const beforeReset = preserved.raw;
resetServer.head = { revision: 0, content: null, updatedAt: null };
await preserved.engine.run();
assert.equal(preserved.raw, beforeReset);
assert.equal(preserved.view.status, 'conflict');
const recreated = pc(resetServer, null);
recreated.meta = structuredClone(preserved.meta);
resetServer.head = { revision: 1, content: beforeReset, updatedAt: null };
recreated.afterStore = async () => { recreated.raw = populated('New work after clearing cache'); };
await recreated.engine.run();
assert.equal(recreated.view.status, 'conflict', 'New work after a missing local document is never treated as an edit of the old baseline');
assert.equal(resetServer.head.content, beforeReset);
// Quota/recovery failures must keep the old local and remote snapshots.
const s2 = cloud(); s2.head = { revision: 1, content: populated('Online safe copy'), updatedAt: null };
const noSpace = pc(s2, empty); noSpace.metaFailure = true;
await noSpace.engine.run();
assert.equal(noSpace.raw, empty);
assert.equal(s2.head.revision, 1);
assert.equal(noSpace.view.status, 'error');
noSpace.metaFailure = false; noSpace.quota = true;
await noSpace.engine.run();
assert.equal(noSpace.raw, empty);
assert.ok(noSpace.meta.recoveries.some(copy => copy.content === empty));
assert.equal(noSpace.view.status, 'error');
// Corrupt local documents or sync histories never upload/overwrite anything.
const broken = pc(s2, '{broken'); await broken.engine.run();
assert.equal(broken.raw, '{broken'); assert.equal(s2.head.revision, 1);
const badHistory = pc(s2, populated('Keep me'));
badHistory.meta = { version: 999 };
await badHistory.engine.run();
assert.equal(JSON.parse(badHistory.raw).rows[0].name, 'Keep me');
assert.equal(s2.head.revision, 1);
// Stop/account switch during an awaited GET: no late response can hydrate.
const s3 = cloud(); s3.head = { revision: 1, content: populated('Other response'), updatedAt: null };
const switched = pc(s3, empty);
const originalGet = s3.get.bind(s3);
s3.get = async () => { const data = await originalGet(); switched.active = false; return data; };
await switched.engine.run();
assert.equal(switched.raw, empty);
assert.equal(switched.applied, 0);
// Unrelated companies have independent cloud state even if locally identical.
const isolatedServer = cloud(), isolated = pc(isolatedServer, populated('Separate company'));
await isolated.engine.run();
assert.notEqual(isolatedServer.head.content, server.head.content);
assert.equal(server.head.content, empty);
// Validation guards run on server and before applying incoming copies.
assert.throws(() => m.validateLoomContent('{"version":1,"rows":null}'));
const duplicate = JSON.parse(populated('Invalid numbers'));
duplicate.rows[0].machines[1].number = duplicate.rows[0].machines[0].number;
assert.throws(() => m.validateLoomContent(JSON.stringify(duplicate)));
const factories = m.addLoomRow(JSON.parse(populated('Factory A')), 'Factory B', 1, 1, 'vertical');
assert.deepEqual(factories.rows.map(row => row.machines.map(machine => machine.number)), [[1, 2], [1, 2]]);
assert.equal(m.validateLoomContent(JSON.stringify(factories)), 4, 'Online sync accepts the same machine numbers in different factories');
assert.deepEqual(m.parseLoomShed(JSON.stringify(factories)), factories, 'Downloaded factory-scoped numbers remain readable');
const duplicateId = structuredClone(factories);
duplicateId.rows[1].machines[0].id = duplicateId.rows[0].machines[0].id;
assert.throws(() => m.validateLoomContent(JSON.stringify(duplicateId)), 'Record IDs still must be globally unique');
assert.throws(() => m.parseLoomShed(JSON.stringify(duplicateId)));
console.log('PASS: empty-PC protection; offline/restart/reconnect; idle idempotence; both conflict choices and recovery; draft safety; stale-revision CAS; intentional deletion; quota/corruption and switched-account safety; company isolation; server validation.');

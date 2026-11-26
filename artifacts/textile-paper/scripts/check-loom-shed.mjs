import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = new URL('../', import.meta.url).pathname;
const outfile = `${root}.cache/loom-shed.cjs`;
await build({ entryPoints: [`${root}src/loom-shed/loom-shed-model.ts`], outfile, bundle: true, platform: 'node', format: 'cjs' });
const { EMPTY_LOOM_SHED, loomShedKey, readLoomShed, saveLoomShed, parseLoomShed, addLoomRow, renameLoomRow,
  addLoomMachines, removeLoomRow, removeLoomMachine, updateLoomMachine, moveLoomRow, moveLoomMachine, estimateProduction } = require(outfile);
const values = new Map([['loom-paper-designs-v1', 'Designer stays'], ['loom-matching-paper-numbers-v1', 'Matching stays']]);
const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
assert.deepEqual(readLoomShed(storage).state, EMPTY_LOOM_SHED);
let state = addLoomRow(EMPTY_LOOM_SHED, 'Row A', 2);
const rowA = state.rows[0].id, original = structuredClone(state);
state = addLoomRow(state, 'Row B', 1);
const rowB = state.rows[1].id;
state = addLoomMachines(state, rowA, 1);
assert.deepEqual(state.rows.flatMap(row => row.machines.map(machine => machine.number)), [1, 2, 3, 1]);
assert.equal(original.rows[0].machines.length, 2, 'Transitions cannot mutate previous layout');
assert.throws(() => addLoomRow(state, 'row a', 1), /unique factory/);
assert.throws(() => addLoomMachines(state, rowA, -1), /between 1 and 200/);
assert.throws(() => addLoomMachines(state, rowA, 201), /between 1 and 200/);
state = renameLoomRow(state, rowA, 'Main line');
state = moveLoomRow(state, rowB, -1);
assert.equal(state.rows[0].id, rowB);
state = moveLoomMachine(state, rowA, state.rows[1].machines[0].id, 1);
assert.deepEqual(state.rows[1].machines.map(machine => machine.number), [2, 1, 3]);
const machine = state.rows[1].machines[0], checkpoint = '2026-11-25T10:00:00.000Z';
const configured = { ...machine, number: 20, beamColor: '#12abef', beamYarn: 'Cotton 40', beamLength: '2000',
  beamRemaining: '1500', pannaCount: 3, designNo: 'DES-1', compatibleDesigns: 'DES-1, DES-2', rpm: '600', fabricWidth: '56.5', picksPerInch: '60',
  efficiency: '100', hoursPerDay: '24', party: 'Test party', pendingMeters: '914.4', status: 'running' };
state = updateLoomMachine(state, rowA, machine.id, configured, checkpoint);
assert.equal(original.rows[0].machines[0].fabricWidth, undefined, 'Existing machines do not need a width migration');
for (const fabricWidth of ['0', '-1', 'abc', 'Infinity', null]) {
  assert.throws(() => updateLoomMachine(state, rowA, machine.id, { ...configured, fabricWidth }), /Fabric Width/);
}
assert.doesNotThrow(() => updateLoomMachine(state, rowA, machine.id, { ...configured, fabricWidth: '' }), 'Width can be cleared');
assert.equal(original.rows[0].machines[0].pannaCount, undefined, 'Existing machines remain single-panna without rewriting saved data');
for (const pannaCount of [0, 4, -1, 1.5, '2', null]) {
  assert.throws(() => updateLoomMachine(state, rowA, machine.id, { ...configured, pannaCount }), /pannas/);
}
for (const pannaCount of [1, 2, 3]) {
  assert.doesNotThrow(() => updateLoomMachine(state, rowA, machine.id, { ...configured, pannaCount }));
}
const current = () => state.rows.find(row => row.id === rowA).machines.find(item => item.id === machine.id);
assert.equal(current().beamColor, '#12abef');
assert.equal(current().number, 20, 'The display number is editable without replacing the machine');
assert.equal(current().id, machine.id);
let estimate = estimateProduction(current());
assert.deepEqual(estimateProduction({ ...current(), pannaCount: 1 }), estimateProduction({ ...current(), pannaCount: 3 }),
  'Panna display does not invent a new production multiplier');
assert.ok(Math.abs(estimate.metersPerHour - 15.24) < 1e-9);
assert.ok(Math.abs(estimate.remainingRunHours - 60) < 1e-9);
assert.equal(estimate.completionAt, '2026-11-27T22:00:00.000Z');
for (const patch of [{ rpm: '-1' }, { efficiency: '101' }, { hoursPerDay: '25' }, { number: 1 },
  { number: 0 }, { number: -1 }, { number: 1.5 }, { number: 1000000001 }, { number: NaN },
  { beamRemaining: '2001' }, { beamColor: 'blue' }, { pendingMeters: 'NaN' }, { status: 'stopped', stopReason: '' }]) {
  assert.throws(() => updateLoomMachine(state, rowA, machine.id, { ...current(), ...patch }));
}
const stopped = '2026-11-25T10:30:00.000Z', resumed = '2026-11-25T11:00:00.000Z';
state = updateLoomMachine(state, rowA, machine.id, { ...current(), status: 'stopped', stopReason: 'Warp break' }, stopped);
assert.equal(current().stops.length, 1);
assert.equal(estimateProduction(current(), Date.parse(resumed)).downtimeMinutes, 30);
assert.equal(estimateProduction(current()).completionAt, null);
state = updateLoomMachine(state, rowA, machine.id, { ...current(), status: 'running' }, resumed);
assert.equal(current().stops[0].endedAt, resumed);
assert.equal(estimateProduction(current()).downtimeMinutes, 30);
assert.equal(estimateProduction(current()).completionAt, '2026-11-27T22:30:00.000Z', 'Only recorded stoppage, not earlier running time, delays the forecast');
state = updateLoomMachine(state, rowA, machine.id, { ...current(), beamColor: '#ef1234' }, '2026-11-25T12:00:00.000Z');
assert.equal(current().updatedAt, checkpoint, 'Changing beam color must not restart production timing');
assert.equal(estimateProduction(current()).completionAt, '2026-11-27T22:30:00.000Z');
const beforeRenumber = structuredClone(current());
state = updateLoomMachine(state, rowA, machine.id, { ...current(), number: 25 }, '2026-11-25T12:01:00.000Z');
assert.deepEqual(current(), { ...beforeRenumber, number: 25 }, 'Renumbering preserves beam, production checkpoint, machine identity and full stop history');
const addedAfterRenumber = addLoomMachines(state, rowA, 1);
assert.equal(addedAfterRenumber.rows.find(row => row.id === rowA).machines.at(-1).number, 26, 'Auto numbering follows the highest current machine number');
assert.equal(estimateProduction({ ...current(), beamRemaining: '500' }).completionAt, null);
assert.match(estimateProduction({ ...current(), beamRemaining: '500' }).warning, /beam change/);
assert.equal(estimateProduction({ ...current(), rpm: '' }).metersPerHour, null);
assert.equal(saveLoomShed(state, storage), null);
assert.deepEqual(readLoomShed(storage).state, state, 'Full layout, actual beam color and downtime survive reopen');
assert.equal(readLoomShed({ getItem: () => null }).state.rows.length, 0, 'Other accounts start independently');
const saved = values.get(loomShedKey);
assert.match(saveLoomShed(state, { ...storage, setItem() { throw new Error('Quota exceeded'); } }), /previous saved layout was kept/);
assert.equal(values.get(loomShedKey), saved);
for (const raw of ['not JSON', '{"version":2,"rows":[]}', JSON.stringify({ version: 1, rows: [...state.rows, state.rows[0]] })]) {
  values.set(loomShedKey, raw);
  assert.equal(readLoomShed(storage).blocked, true);
  assert.equal(values.get(loomShedKey), raw, 'Unreadable data must never be reset automatically');
}
assert.deepEqual(parseLoomShed(saved), state);
state = removeLoomMachine(state, rowA, machine.id);
assert.equal(state.rows.find(row => row.id === rowA).machines.some(item => item.id === machine.id), false);
state = removeLoomRow(state, rowB);
assert.equal(state.rows.length, 1);
assert.equal(values.get('loom-paper-designs-v1'), 'Designer stays');
assert.equal(values.get('loom-matching-paper-numbers-v1'), 'Matching stays');
console.log('PASS: row/machine CRUD, ordering, unique numbers, beam colors, numeric validation, manual production estimates, stoppage history, isolated persistence, quota and corrupt-data protection.');

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = new URL('../', import.meta.url).pathname;
const outfile = `${root}.cache/loom-department-lines.cjs`;
await build({ entryPoints: [`${root}src/loom-shed/loom-shed-model.ts`], outfile, bundle: true, platform: 'node', format: 'cjs' });
const m = require(outfile);
let state = m.addLoomRow(m.EMPTY_LOOM_SHED, 'Department A', 2, 2, 'vertical');
const rowId = state.rows[0].id, machineId = state.rows[0].machines[0].id;
state = m.addLoomRow(state, 'Department B', 1, 1, 'horizontal');
const row = () => state.rows[0];
const target = () => row().machines.find(machine => machine.id === machineId);
state = m.updateLoomMachine(state, rowId, machineId, {
  ...target(), beamLength: '2000', beamRemaining: '1500', party: 'Preserved party', designNo: 'KEEP',
  rpm: '600', picksPerInch: '60', pendingMeters: '100', hoursPerDay: '24', efficiency: '80',
  status: 'stopped', stopReason: 'Preserved stop', warpColors: [
    { id: 'red', color: '#ff0000', yarn: 'Cotton red', ends: '500' },
    { id: 'gold', color: '#ffcc00', yarn: 'Cotton gold', ends: '300' },
  ],
}, '2026-11-25T10:00:00.000Z');
const legacy = JSON.stringify(state), before = structuredClone(state);
const values = new Map([[m.loomShedKey, legacy], ['loom-paper-designs-v1', 'Designer unchanged'],
  ['loom-matching-paper-numbers-v1', 'Matching unchanged']]);
const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
assert.deepEqual(m.readLoomShed(storage).state, before);
assert.equal(values.get(m.loomShedKey), legacy, 'Reading an existing department does not write a migration');
assert.deepEqual(m.getLoomLines(row()), [{ id: rowId, name: 'Line 1', orientation: 'vertical' }]);
assert.deepEqual(m.getLoomLineMachines(row(), rowId), row().machines);
assert.equal(row().lines, undefined);
state = m.addLoomLine(state, rowId, 'Line 2', 1, 2, 'vertical');
const line2 = row().lines[1].id;
assert.equal(state.rows.length, 2, 'Add line cannot create another department');
assert.equal(row().lines.length, 2);
assert.deepEqual(m.getLoomLineMachines(row(), rowId), before.rows[0].machines, 'Every original machine remains byte-for-byte unchanged on the first line');
assert.deepEqual(state.rows[1], before.rows[1], 'Other departments are unchanged');
assert.deepEqual(m.getLoomLineMachines(row(), line2).map(machine => [machine.number, machine.side]),
  [[5, 'A'], [6, 'B'], [7, 'B']], 'Line numbering continues within its factory, not across factories');
const line2Before = structuredClone(m.getLoomLineMachines(row(), line2));
state = m.addLoomMachines(state, rowId, 1, 'B', line2);
assert.equal(m.getLoomLineMachines(row(), line2).at(-1).number, 8);
assert.deepEqual(m.getLoomLineMachines(row(), rowId), before.rows[0].machines);
state = m.addLoomMachines(state, rowId, 1, 'A');
assert.equal(m.getLoomLineMachines(row(), rowId).at(-1).number, 9, 'Default +Machines still appends to the original line');
assert.deepEqual(m.getLoomLineMachines(row(), line2).slice(0, 3), line2Before);
const firstLineBefore = structuredClone(m.getLoomLineMachines(row(), rowId));
const assignments = Object.fromEntries(m.getLoomLineMachines(row(), line2).map(machine => [machine.id, machine.side === 'A' ? 'B' : 'A']));
state = m.updateLoomLineLayout(state, rowId, line2, 'horizontal', assignments);
assert.equal(row().lines[1].orientation, 'horizontal');
assert.equal(row().orientation, 'vertical');
assert.deepEqual(m.getLoomLineMachines(row(), rowId), firstLineBefore, 'Line 2 layout cannot touch Line 1');
assert.deepEqual(target(), before.rows[0].machines[0], 'Legacy colors, Ends, IDs, number, meters, checkpoint and stops survive all line operations');
const secondLineBefore = structuredClone(m.getLoomLineMachines(row(), line2));
const firstAssignments = Object.fromEntries(firstLineBefore.map(machine => [machine.id, machine.side]));
state = m.updateLoomRowLayout(state, rowId, 'horizontal', firstAssignments);
assert.equal(row().orientation, 'horizontal');
assert.equal(row().lines[0].orientation, 'horizontal');
assert.deepEqual(m.getLoomLineMachines(row(), line2), secondLineBefore);
const lastFirstSide = m.getLoomLineMachines(row(), rowId).filter(machine => machine.side === 'A').at(-1);
assert.deepEqual(m.moveLoomMachine(state, rowId, lastFirstSide.id, 1), state, 'Ordering cannot cross into another line');
assert.throws(() => m.addLoomMachines(state, rowId, 1, 'A', 'missing-line'), /no longer exists/);
assert.throws(() => m.updateLoomLineLayout(state, rowId, 'missing-line', 'vertical', {}), /no longer exists/);
assert.throws(() => m.updateLoomLineLayout(state, rowId, line2, 'vertical', firstAssignments), /every machine/);
for (const [name, a, b] of [['Line 1', 1, 1], [' line 2 ', 1, 1], ['', 1, 1], ['x'.repeat(49), 1, 1],
  ['Invalid', 0, 0], ['Invalid', -1, 1], ['Invalid', 1, 201], ['Invalid', 0.5, 1]]) {
  assert.throws(() => m.addLoomLine(state, rowId, name, a, b));
}
assert.throws(() => m.addLoomLine(state, rowId, 'Invalid', 1, 1, 'diagonal'));
const bOnly = m.addLoomLine(state, rowId, 'B only', 0, 1);
assert.equal(m.getLoomLineMachines(bOnly.rows[0], bOnly.rows[0].lines.at(-1).id)[0].side, 'B');
for (const invalid of [
  saved => { saved.rows[0].lines = []; },
  saved => { saved.rows[0].lines = null; },
  saved => { saved.rows[0].lines[0].id = 'changed-original-line'; },
  saved => { saved.rows[0].lines[1].id = rowId; },
  saved => { saved.rows[0].lines[1].id = saved.rows[1].id; },
  saved => { saved.rows[0].lines[1].name = 'LINE 1'; },
  saved => { saved.rows[0].machines[0].lineId = state.rows[1].id; },
  saved => { saved.rows[0].lines[1].orientation = 'diagonal'; },
]) {
  const bad = structuredClone(state);
  invalid(bad);
  const raw = JSON.stringify(bad);
  assert.equal(m.readLoomShed({ getItem: () => raw }).blocked, true, 'Bad line membership must never silently hide or reassign a machine');
}
assert.equal(m.saveLoomShed(state, storage), null);
assert.deepEqual(m.readLoomShed(storage).state, state, 'Departments, lines and exact machine records persist together');
const saved = values.get(m.loomShedKey);
assert.match(m.saveLoomShed(state, { ...storage, setItem() { throw new Error('Quota'); } }), /previous saved layout was kept/);
assert.equal(values.get(m.loomShedKey), saved);
const thirdDepartment = m.addLoomRow(state, 'Department C', 1, 1);
assert.equal(thirdDepartment.rows.length, 3, 'Create Factory creates another independent factory');
assert.deepEqual(thirdDepartment.rows[2].machines.map(machine => machine.number), [1, 2], 'Each new factory starts at M1');
assert.deepEqual(thirdDepartment.rows.slice(0, 2), state.rows);
assert.equal(thirdDepartment.rows[2].lines, undefined, 'Top-level creation schema remains unchanged');
const oldGlobalNumbers = structuredClone(before);
oldGlobalNumbers.rows[1].machines.forEach((machine, index) => { machine.number = index + 5; });
const oldRaw = JSON.stringify(oldGlobalNumbers);
assert.deepEqual(m.parseLoomShed(oldRaw), oldGlobalNumbers, 'Previously saved globally numbered factories are not renumbered');
const newFactory = m.addLoomRow(oldGlobalNumbers, 'New Factory', 1, 1);
assert.deepEqual(newFactory.rows.slice(0, 2), oldGlobalNumbers.rows, 'Creating a factory preserves all prior machine identities, numbers, beams and history');
assert.deepEqual(newFactory.rows[2].machines.map(machine => machine.number), [1, 2]);
const continued = m.addLoomMachines(newFactory, newFactory.rows[1].id, 1);
assert.equal(continued.rows[1].machines.at(-1).number, 7, 'Legacy factories continue from their own highest existing number');
assert.equal(values.get('loom-paper-designs-v1'), 'Designer unchanged');
assert.equal(values.get('loom-matching-paper-numbers-v1'), 'Matching unchanged');
console.log('PASS: factory/line separation, independent factory numbering, lossless legacy membership, invalid membership blocking, colors/history/checkpoints, save/reopen and quota protection.');

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = new URL('../', import.meta.url).pathname;
const outfile = `${root}.cache/loom-facing-layout.cjs`;
await build({ entryPoints: [`${root}src/loom-shed/loom-shed-model.ts`], outfile, bundle: true, platform: 'node', format: 'cjs' });
const { EMPTY_LOOM_SHED, loomShedKey, readLoomShed, saveLoomShed, parseLoomShed,
  addLoomRow, addLoomMachines, updateLoomMachine, updateLoomRowLayout, moveLoomMachine } = require(outfile);

let state = addLoomRow(EMPTY_LOOM_SHED, 'Facing line', 2, 3, 'vertical');
let row = state.rows[0];
assert.equal(row.orientation, 'vertical');
assert.deepEqual(row.machines.map(machine => [machine.number, machine.side]), [[1, 'A'], [2, 'A'], [3, 'B'], [4, 'B'], [5, 'B']]);
state = addLoomMachines(state, row.id, 1, 'A');
assert.equal(state.rows[0].machines.at(-1).number, 6);
assert.equal(state.rows[0].machines.at(-1).side, 'A');
state = addLoomMachines(state, row.id, 1, 'B');
assert.equal(state.rows[0].machines.at(-1).number, 7);
assert.equal(state.rows[0].machines.at(-1).side, 'B');
for (const [a, b] of [[0, 0], [-1, 1], [1, -1], [201, 0], [0, 201], [1.5, 1]]) {
  assert.throws(() => addLoomRow(EMPTY_LOOM_SHED, 'Invalid', a, b));
}
assert.throws(() => addLoomRow(EMPTY_LOOM_SHED, 'Invalid', 1, 1, 'diagonal'));
assert.equal(addLoomRow(EMPTY_LOOM_SHED, 'A only', 1, 0).rows[0].machines[0].side, 'A');
assert.equal(addLoomRow(EMPTY_LOOM_SHED, 'B only', 0, 1).rows[0].machines[0].side, 'B');

// Migrating a real version-one single-line row must add layout metadata only.
let oldState = addLoomRow(EMPTY_LOOM_SHED, 'Existing row', 3);
const originalRow = oldState.rows[0], originalMachine = originalRow.machines[0];
oldState = updateLoomMachine(oldState, originalRow.id, originalMachine.id, { ...originalMachine,
  beamColor: '#f83719', beamYarn: 'Preserved yarn', beamLength: '2000', beamRemaining: '1250',
  designNo: 'KEEP-1', party: 'Preserved party', rpm: '600', status: 'stopped', stopReason: 'Preserved stop' });
const legacy = structuredClone(oldState);
delete legacy.rows[0].orientation;
for (const machine of legacy.rows[0].machines) delete machine.side;
const raw = JSON.stringify(legacy);
const values = new Map([[loomShedKey, raw], ['loom-paper-designs-v1', 'Designer kept'], ['loom-matching-paper-numbers-v1', 'Matching kept']]);
let writes = 0;
const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => { writes++; values.set(key, value); } };
const migrated = readLoomShed(storage);
assert.equal(migrated.blocked, false);
assert.deepEqual(migrated.state, oldState);
assert.equal(writes, 0, 'Reading a legacy row cannot overwrite its saved data');
assert.equal(values.get(loomShedKey), raw);
row = migrated.state.rows[0];
const assignments = Object.fromEntries(row.machines.map((machine, index) => [machine.id, index === 1 ? 'B' : 'A']));
state = updateLoomRowLayout(migrated.state, row.id, 'vertical', assignments);
const withoutSide = machine => { const { side, ...details } = machine; return details; };
assert.deepEqual(state.rows[0].machines.map(withoutSide), row.machines.map(withoutSide), 'Layout changes preserve IDs, numbers, beam colors, production and stop records');
assert.equal(state.rows[0].orientation, 'vertical');
assert.throws(() => updateLoomRowLayout(state, row.id, 'horizontal', {}), /every machine/);
assert.throws(() => updateLoomRowLayout(state, row.id, 'horizontal', { ...assignments, extra: 'A' }), /every machine/);
assert.throws(() => updateLoomRowLayout(state, row.id, 'horizontal', { ...assignments, [row.machines[0].id]: 'C' }), /every machine/);

const oppositeSide = state.rows[0].machines.filter(machine => machine.side === 'B');
state = moveLoomMachine(state, row.id, row.machines[2].id, -1);
assert.deepEqual(state.rows[0].machines.filter(machine => machine.side === 'A').map(machine => machine.number), [3, 1]);
assert.deepEqual(state.rows[0].machines.filter(machine => machine.side === 'B'), oppositeSide, 'Reordering one side must never move the opposite line');
const sideAFirst = state.rows[0].machines.find(machine => machine.side === 'A');
assert.deepEqual(moveLoomMachine(state, row.id, sideAFirst.id, -1), state);
state = updateLoomRowLayout(state, row.id, 'horizontal', assignments);
assert.equal(saveLoomShed(state, storage), null);
assert.deepEqual(readLoomShed(storage).state, state, 'Both sides, direction, exact machine records and ordering survive reopen');
const saved = values.get(loomShedKey);
const bad = JSON.parse(saved);
bad.rows[0].orientation = 'invalid';
assert.throws(() => parseLoomShed(JSON.stringify(bad)));
bad.rows[0].orientation = 'horizontal';
bad.rows[0].machines[0].side = null;
assert.throws(() => parseLoomShed(JSON.stringify(bad)));
assert.equal(values.get('loom-paper-designs-v1'), 'Designer kept');
assert.equal(values.get('loom-matching-paper-numbers-v1'), 'Matching kept');
console.log('PASS: facing Side A/B counts, Horizontal/Vertical layouts, lossless legacy migration, per-side ordering, layout edits, validation, save/reopen and unchanged machine/Designer/Matching records.');

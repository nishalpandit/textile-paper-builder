import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = new URL('../', import.meta.url).pathname;
const outfile = `${root}.cache/loom-warp-colors.cjs`;
await build({ stdin: { contents: 'export * from "./src/loom-shed/loom-shed-model"; export * from "./src/loom-shed/loom-warp-library";', resolveDir: root, loader: 'ts' }, outfile, bundle: true, platform: 'node', format: 'cjs' });
const m = require(outfile);
const catalogue = [
  { id: 'fine', name: 'Kota', denier: 150, filament: '72', tpm: '0', rate: null, gstPercent: null },
  { id: 'twisted', name: 'Kota', denier: 300, filament: '144', tpm: '1200', rate: null, gstPercent: null },
];
assert.deepEqual(m.warpYarnSuggestions(catalogue).map(s => s.label),
  ['150 / 72 / 0 — Kota', '300 / 144 / 1200 — Kota']);
const existingWarp = { id: 'warp', yarn: 'Old', color: '#ff0000', ends: '750' };
const selectedWarp = m.chooseWarpYarn(existingWarp, catalogue[1]);
assert.deepEqual(selectedWarp, { ...existingWarp, yarn: 'Kota', libraryYarnId: 'twisted', denier: '300', filament: '144', tpm: '1200' },
  'Selecting the exact catalogue entry copies all specifications without changing color or Ends');
const duplicates = m.warpYarnSuggestions([catalogue[0], { ...catalogue[0], id: 'duplicate' }]);
assert.equal(new Set(duplicates.map(s => s.label)).size, 2, 'Identical display names remain independently selectable');
const incomplete = { ...catalogue[0], denier: null, filament: '', tpm: undefined };
assert.equal(m.libraryWarpLabel(incomplete), '— / — / — — Kota', 'Missing catalogue details are not invented or requested again');
assert.equal(m.chooseWarpYarn(existingWarp, incomplete).tpm, '');
let state = m.addLoomRow(m.EMPTY_LOOM_SHED, 'Warp tests', 1, 1, 'vertical');
const rowId = state.rows[0].id, machineId = state.rows[0].machines[0].id;
const machine = () => state.rows[0].machines[0];
const checkpoint = '2026-11-25T10:00:00.000Z';
state = m.updateLoomMachine(state, rowId, machineId, { ...machine(), beamYarn: 'Legacy cotton',
  beamColor: '#cc4422', rpm: '600', picksPerInch: '60', efficiency: '90',
  hoursPerDay: '24', pendingMeters: '100', status: 'running' }, checkpoint);
state = m.updateLoomMachine(state, rowId, machineId,
  { ...machine(), status: 'stopped', stopReason: 'Warp check' }, '2026-11-25T10:05:00.000Z');
state = m.updateLoomMachine(state, rowId, machineId,
  { ...machine(), status: 'running' }, '2026-11-25T10:10:00.000Z');
const legacy = JSON.stringify(state);
const values = new Map([[m.loomShedKey, legacy], ['loom-paper-designs-v1', 'Designer untouched'],
  ['loom-matching-paper-numbers-v1', 'Matching untouched']]);
const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
const legacyRead = m.readLoomShed(storage);
assert.equal(legacyRead.blocked, false);
assert.equal(values.get(m.loomShedKey), legacy, 'Opening legacy data never auto-writes a migration');
assert.equal(legacyRead.state.rows[0].machines[0].warpColors, undefined);
assert.deepEqual(m.getLoomWarpColors(machine()), [{
  id: `legacy-${machineId}`, yarn: 'Legacy cotton', color: '#cc4422', ends: '',
}], 'Legacy Ends are unknown, never fabricated');
assert.equal(m.getLoomWarpBands(machine())[0].percentage, 100);
const colors = [
  { id: 'red', yarn: 'Cotton red', color: '#ff0000', ends: '500' },
  { id: 'gold', yarn: 'Cotton gold', color: '#ffcc00', ends: '300' },
  { id: 'blue', yarn: 'Cotton blue', color: '#0033ff', ends: '200' },
];
const before = structuredClone(machine()), otherMachine = structuredClone(state.rows[0].machines[1]);
state = m.updateLoomMachine(state, rowId, machineId, { ...machine(), warpColors: colors }, '2026-11-25T12:00:00.000Z');
assert.deepEqual(machine(), { ...before, warpColors: colors, beamYarn: colors[0].yarn, beamColor: colors[0].color },
  'Color changes preserve ID, side, number, beam meters, timing and all stoppage history');
assert.deepEqual(state.rows[0].machines[1], otherMachine);
assert.deepEqual(m.getLoomWarpBands(machine()).map(({ start, end, percentage }) => [start, end, percentage]),
  [[0, 50, 50], [50, 80, 30], [80, 100, 20]]);
assert.equal(m.saveLoomShed(state, storage), null);
assert.deepEqual(m.readLoomShed(storage).state, state, 'Every yarn, color, Ends and order survives reopening');
for (const ends of ['', '0', '-2', '1.5', '1e3', 'Infinity', 'NaN', '1000000001']) {
  const invalid = colors.map((c, i) => i === 1 ? { ...c, ends } : c);
  assert.match(m.validateLoomWarpColors(invalid), /Ends/);
  assert.throws(() => m.updateLoomMachine(state, rowId, machineId, { ...machine(), warpColors: invalid }), /Ends/);
}
for (const invalid of [[], null, [{ ...colors[0], color: 'red' }], [{ ...colors[0], ends: '0' }],
  [{ ...colors[0], yarn: '' }, colors[1]], [colors[0], colors[0]],
  Array.from({ length: 101 }, (_, i) => ({ ...colors[0], id: String(i) }))]) {
  assert.equal(typeof m.validateLoomWarpColors(invalid), 'string');
  const damaged = structuredClone(state);
  damaged.rows[0].machines[0].warpColors = invalid;
  const raw = JSON.stringify(damaged);
  const failed = m.readLoomShed({ getItem: () => raw });
  assert.equal(failed.blocked, true);
  const saved = values.get(m.loomShedKey);
  assert.match(m.saveLoomShed(damaged, storage), /previous saved layout was kept/);
  assert.equal(values.get(m.loomShedKey), saved);
}
const provisional = m.getLoomWarpBands({ ...machine(), warpColors: colors.map(c => ({ ...c, ends: '' })) });
assert.ok(provisional.every(c => Math.abs(c.percentage - 100 / 3) < 1e-9), 'Incomplete drafts have equal-width previews only');
assert.equal(provisional.at(-1).end, 100);
state = m.updateLoomMachine(state, rowId, machineId, {
  ...machine(), warpColors: [{ ...colors[2], ends: '' }],
});
assert.equal(m.getLoomWarpBands(machine())[0].percentage, 100);
assert.equal(machine().beamColor, '#0033ff', 'Removing colors updates the legacy color alias');
assert.equal(machine().updatedAt, checkpoint);
assert.equal(m.saveLoomShed(state, storage), null);
assert.deepEqual(m.readLoomShed(storage).state, state);
const detailed = [{ ...m.chooseWarpYarn(colors[0], catalogue[0]), ends: '' }];
assert.equal(m.validateLoomWarpColors(detailed, true), null, 'Zero TPM is an explicit value, not missing');
for (const field of ['denier', 'filament', 'tpm', 'yarn']) {
  assert.equal(typeof m.validateLoomWarpColors([{ ...detailed[0], [field]: ' ' }], true), 'string', `${field} is required for new/edited warp`);
}
assert.equal(m.validateLoomWarpColors(colors), null, 'Existing warp without specifications remains readable');
state = m.updateLoomMachine(state, rowId, machineId, { ...machine(), warpColors: detailed });
assert.equal(m.saveLoomShed(state, storage), null);
assert.deepEqual(m.readLoomShed(storage).state.rows[0].machines[0].warpColors, detailed, 'All warp specifications survive save/reopen');
assert.equal(values.get('loom-paper-designs-v1'), 'Designer untouched');
assert.equal(values.get('loom-matching-paper-numbers-v1'), 'Matching untouched');
console.log('PASS: legacy single-color preservation, unknown legacy Ends, multi-color proportions, validation, color removal, unchanged machine history/checkpoints, save/reopen and unrelated storage isolation.');

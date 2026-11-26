import { accountStorage } from '../account-storage';

export type LoomStatus = 'idle' | 'running' | 'stopped';
export type LoomSide = 'A' | 'B';
export type LoomOrientation = 'horizontal' | 'vertical';
export type LoomStop = { id: string; reason: string; startedAt: string; endedAt: string | null };
export type LoomWarpColor = { id: string; yarn: string; color: string; ends: string; libraryYarnId?: string; denier?: string; filament?: string; tpm?: string };
export type LoomLine = { id: string; name: string; orientation: LoomOrientation };
export type LoomMachine = {
  id: string; number: number; side: LoomSide; beamYarn: string; beamColor: string;
  lineId?: string;
  fabricWidth?: string;
  pannaCount?: 1 | 2 | 3;
  warpColors?: LoomWarpColor[];
  beamLength: string; beamRemaining: string; designNo: string; compatibleDesigns: string;
  rpm: string; party: string; pendingMeters: string; picksPerInch: string;
  efficiency: string; hoursPerDay: string; status: LoomStatus; stopReason: string;
  updatedAt: string; stops: LoomStop[];
};
export type LoomRow = { id: string; name: string; orientation: LoomOrientation; machines: LoomMachine[]; lines?: LoomLine[] };
export type LoomShedState = { version: 1; rows: LoomRow[] };
export const loomShedKey = 'loom-shed-v1';
export const EMPTY_LOOM_SHED: LoomShedState = { version: 1, rows: [] };
type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>;
const textFields = ['beamYarn', 'beamLength', 'beamRemaining', 'designNo', 'compatibleDesigns',
  'rpm', 'party', 'pendingMeters', 'picksPerInch', 'efficiency', 'hoursPerDay', 'stopReason'] as const;
const dateIsValid = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const fail = (message: string): never => { throw new Error(message); };

// Existing top-level rows represent factories. Old machines remain in their
// original first line without rewriting their IDs, records or storage on read.
export function getLoomLines(row: LoomRow): LoomLine[] {
  return row.lines ?? [{ id: row.id, name: 'Line 1', orientation: row.orientation }];
}

export function getLoomLineMachines(row: LoomRow, lineId: string): LoomMachine[] {
  const primary = getLoomLines(row)[0].id;
  return row.machines.filter(machine => (machine.lineId ?? primary) === lineId);
}

export function validateLoomWarpColors(colors: unknown, requireDetails = false): string | null {
  if (!Array.isArray(colors) || colors.length < 1 || colors.length > 100) {
    return 'Keep between 1 and 100 warp colors on one beam.';
  }
  const ids = new Set<string>();
  for (let i = 0; i < colors.length; i++) {
    const color: unknown = colors[i];
    if (!record(color) || typeof color.id !== 'string' || !color.id || color.id.length > 200 || ids.has(color.id)) {
      return 'Each warp color needs a unique record.';
    }
    ids.add(color.id);
    if (color.libraryYarnId !== undefined && (typeof color.libraryYarnId !== 'string' || color.libraryYarnId.length > 200)) {
      return `Choose a valid library yarn for warp color ${i + 1}.`;
    }
    for (const [key, label] of [['denier', 'Denier'], ['filament', 'Filament'], ['tpm', 'TPM']] as const) {
      const value = color[key];
      if (value !== undefined && (typeof value !== 'string' || value.length > 100)) {
        return `${label} for warp color ${i + 1} must be text with at most 100 characters.`;
      }
      if (requireDetails && (typeof value !== 'string' || !value.trim())) {
        return `Enter ${label} for warp color ${i + 1}.`;
      }
    }
    if (typeof color.yarn !== 'string' || color.yarn.length > 1000
      || ((requireDetails || colors.length > 1) && !color.yarn.trim())) {
      return `Enter a yarn name for warp color ${i + 1}.`;
    }
    if (typeof color.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color.color)) {
      return `Choose a valid hex color for warp color ${i + 1}.`;
    }
    if (typeof color.ends !== 'string') return `Enter Ends for warp color ${i + 1}.`;
    // Unknown Ends on a legacy single-color beam must remain unknown.
    if (colors.length === 1 && !color.ends.trim()) continue;
    const ends = Number(color.ends.trim());
    if (!/^\d+$/.test(color.ends.trim()) || !Number.isSafeInteger(ends) || ends < 1 || ends > 1e9) {
      return `Ends for warp color ${i + 1} must be a whole number from 1 to 1000000000.`;
    }
  }
  return null;
}

type WarpSource = Pick<LoomMachine, 'id' | 'beamYarn' | 'beamColor' | 'warpColors'>;

export function getLoomWarpColors(machine: WarpSource): LoomWarpColor[] {
  return machine.warpColors ?? [{
    id: `legacy-${machine.id}`, yarn: machine.beamYarn, color: machine.beamColor, ends: '',
  }];
}

export function getLoomWarpBands(machine: WarpSource): Array<LoomWarpColor & {
  percentage: number; start: number; end: number;
}> {
  const colors = getLoomWarpColors(machine);
  const measured = colors.every(color => /^\d+$/.test(color.ends.trim())
    && Number.isSafeInteger(Number(color.ends)) && Number(color.ends) > 0 && Number(color.ends) <= 1e9);
  // Equal widths are only a provisional preview for incomplete form drafts.
  // Multi-color records with missing/invalid Ends cannot be saved.
  const weights = colors.map(color => measured ? Number(color.ends) : 1);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let cursor = 0;
  return colors.map((color, i) => {
    const start = cursor;
    const percentage = weights[i] / total * 100;
    cursor = i === colors.length - 1 ? 100 : cursor + percentage;
    return { ...color, percentage, start, end: cursor };
  });
}

function checkNumber(value: string, label: string, allowZero = false, maximum = 1e12) {
  if (!value.trim()) return;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || (!allowZero && number === 0) || number > maximum) {
    fail(`${label} must be ${allowZero ? 'zero or a positive' : 'a positive'} number${maximum < 1e12 ? `, up to ${maximum}` : ''}.`);
  }
}

export function parseLoomShed(raw: string): LoomShedState {
  const state: unknown = JSON.parse(raw);
  if (!record(state) || state.version !== 1 || !Array.isArray(state.rows) || state.rows.length > 100) fail('Invalid Loom Shed layout.');
  const checked = state as unknown as LoomShedState;
  const ids = new Set<string>();
  const names = new Set<string>();
  const uniqueId = (id: unknown) => {
    if (typeof id !== 'string' || !id || ids.has(id)) fail('Loom Shed contains an invalid or repeated record.');
    ids.add(id as string);
  };
  let machineCount = 0;
  for (const row of checked.rows) {
    const numbers = new Set<number>();
    if (!record(row) || typeof row.name !== 'string' || !row.name.trim() || row.name.length > 48
      || !Array.isArray(row.machines) || names.has(row.name.trim().toLowerCase())) fail('Use a unique factory name of 1–48 characters.');
    uniqueId(row.id);
    // Version-one rows previously contained just one line. Preserve its exact
    // order and records on Side A; the admin explicitly places machines on B.
    if (row.orientation === undefined) row.orientation = 'horizontal';
    if (row.orientation !== 'horizontal' && row.orientation !== 'vertical') fail('Choose Horizontal or Vertical for the row.');
    if (row.lines !== undefined) {
      if (!Array.isArray(row.lines) || row.lines.length < 1 || row.lines.length > 100) fail('Keep between 1 and 100 lines in a factory.');
      const lineIds = new Set<string>(), lineNames = new Set<string>();
      for (const line of row.lines) {
        if (!record(line) || typeof line.id !== 'string' || !line.id || lineIds.has(line.id)
          || typeof line.name !== 'string' || !line.name.trim() || line.name.length > 48
          || lineNames.has(line.name.trim().toLowerCase())) fail('Use unique line names of 1–48 characters within each factory.');
        if (line.orientation !== 'horizontal' && line.orientation !== 'vertical') fail('Choose Horizontal or Vertical for each line.');
        lineIds.add(line.id);
        lineNames.add(line.name.trim().toLowerCase());
        if (line.id !== row.id) uniqueId(line.id);
      }
      if (row.lines[0].id !== row.id) fail('The original machine line identity must be preserved.');
      if (row.lines[0].orientation !== row.orientation) fail('The first line direction must match the factory layout.');
    }
    const lineIds = new Set(getLoomLines(row).map(line => line.id));
    names.add(row.name.trim().toLowerCase());
    machineCount += row.machines.length;
    for (const machine of row.machines) {
      if (!record(machine) || !Number.isSafeInteger(machine.number) || machine.number < 1 || machine.number > 1e9
        || numbers.has(machine.number)) fail('Every machine needs a unique positive machine number within its factory.');
      uniqueId(machine.id);
      if (machine.side === undefined) machine.side = 'A';
      if (machine.side !== 'A' && machine.side !== 'B') fail('Choose Side A or Side B for each machine.');
      if (machine.lineId !== undefined && (typeof machine.lineId !== 'string' || !lineIds.has(machine.lineId))) {
        fail('Every machine must belong to an existing line in its own factory.');
      }
      numbers.add(machine.number);
      if (machine.pannaCount !== undefined && ![1, 2, 3].includes(machine.pannaCount)) {
        fail('Choose 1, 2 or 3 pannas for this machine.');
      }
      for (const field of textFields) {
        if (typeof machine[field] !== 'string' || machine[field].length > 1000) fail('Machine details must be text of at most 1,000 characters.');
      }
      if (machine.fabricWidth !== undefined) {
        if (typeof machine.fabricWidth !== 'string' || machine.fabricWidth.length > 1000) fail('Fabric Width must be text of at most 1,000 characters.');
        checkNumber(machine.fabricWidth, 'Fabric Width');
      }
      if (typeof machine.beamColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(machine.beamColor)) fail('Choose a valid beam color.');
      if (machine.warpColors !== undefined) {
        const error = validateLoomWarpColors(machine.warpColors);
        if (error) fail(error);
      }
      if (!['idle', 'running', 'stopped'].includes(machine.status) || !dateIsValid(machine.updatedAt)
        || !Array.isArray(machine.stops)) fail('Invalid machine status or history.');
      checkNumber(machine.beamLength, 'Beam length');
      checkNumber(machine.beamRemaining, 'Remaining beam', true);
      checkNumber(machine.rpm, 'RPM');
      checkNumber(machine.pendingMeters, 'Pending meters', true);
      checkNumber(machine.picksPerInch, 'Picks per inch');
      checkNumber(machine.efficiency, 'Efficiency', false, 100);
      checkNumber(machine.hoursPerDay, 'Daily running hours', false, 24);
      if (machine.beamLength.trim() && machine.beamRemaining.trim()
        && Number(machine.beamRemaining) > Number(machine.beamLength)) fail('Remaining beam cannot exceed total beam length.');
      let openStops = 0;
      for (const stop of machine.stops) {
        if (!record(stop) || typeof stop.reason !== 'string' || !stop.reason.trim() || stop.reason.length > 1000
          || !dateIsValid(stop.startedAt) || (stop.endedAt !== null
            && (!dateIsValid(stop.endedAt) || Date.parse(stop.endedAt) < Date.parse(stop.startedAt)))) fail('Invalid machine stoppage history.');
        uniqueId(stop.id);
        if (stop.endedAt === null) openStops++;
      }
      if ((machine.status === 'stopped' && (!machine.stopReason.trim() || openStops !== 1))
        || (machine.status !== 'stopped' && openStops !== 0)) fail('A stopped machine needs a reason and one open stoppage.');
    }
  }
  if (machineCount > 2000) fail('Keep at most 2,000 machines in this local shed.');
  return checked;
}

export function readLoomShed(storage: StorageAccess = accountStorage) {
  try {
    const raw = storage.getItem(loomShedKey);
    return { state: raw === null ? structuredClone(EMPTY_LOOM_SHED) : parseLoomShed(raw), error: null, blocked: false };
  } catch {
    return { state: structuredClone(EMPTY_LOOM_SHED), blocked: true,
      error: 'Saved Loom Shed data could not be read. It has not been changed. Keep a backup and restore valid data before editing.' };
  }
}

export function saveLoomShed(state: LoomShedState, storage: StorageAccess = accountStorage): string | null {
  try {
    const raw = JSON.stringify(state);
    parseLoomShed(raw);
    storage.setItem(loomShedKey, raw);
    if (storage === accountStorage && typeof window !== 'undefined') window.dispatchEvent(new Event('loom-shed-local-saved'));
    return null;
  } catch (error) {
    return `Loom Shed could not be saved. ${error instanceof Error ? error.message : 'Browser storage is unavailable.'} Your previous saved layout was kept.`;
  }
}

function finish(state: LoomShedState): LoomShedState {
  return parseLoomShed(JSON.stringify(state));
}
function findRow(state: LoomShedState, id: string): LoomRow {
  return state.rows.find(row => row.id === id) ?? fail('This row no longer exists. Reopen Loom Shed.');
}
function countValid(count: number) {
  if (!Number.isInteger(count) || count < 1 || count > 200) fail('Add between 1 and 200 machines at a time.');
}
function newMachine(number: number, side: LoomSide): LoomMachine {
  return { id: crypto.randomUUID(), number, side, beamYarn: '', beamColor: '#b5bdcc', beamLength: '500', beamRemaining: '500',
    designNo: '', compatibleDesigns: '', rpm: '200', party: '', pendingMeters: '', picksPerInch: '',
    efficiency: '', hoursPerDay: '', status: 'idle', stopReason: '', updatedAt: new Date().toISOString(), stops: [] };
}
function nextMachines(row: LoomRow, count: number, side: LoomSide = 'A') {
  countValid(count);
  if (side !== 'A' && side !== 'B') fail('Choose Side A or Side B.');
  const highest = Math.max(0, ...row.machines.map(machine => machine.number));
  return Array.from({ length: count }, (_, index) => newMachine(highest + index + 1, side));
}

export function addLoomRow(state: LoomShedState, name: string, countA: number, countB = 0,
  orientation: LoomOrientation = 'horizontal'): LoomShedState {
  for (const count of [countA, countB]) {
    if (!Number.isInteger(count) || count < 0 || count > 200) fail('Each side needs a whole number of machines from 0 to 200.');
  }
  if (countA + countB === 0) fail('Add at least one machine on Side A or Side B.');
  const first = 1;
  const machines = Array.from({ length: countA + countB }, (_, index) =>
    newMachine(first + index, index < countA ? 'A' : 'B'));
  return finish({ ...state, rows: [...state.rows, { id: crypto.randomUUID(), name: name.trim(), orientation, machines }] });
}
export function renameLoomRow(state: LoomShedState, rowId: string, name: string): LoomShedState {
  findRow(state, rowId);
  return finish({ ...state, rows: state.rows.map(row => row.id === rowId ? { ...row, name: name.trim() } : row) });
}
export function addLoomLine(state: LoomShedState, rowId: string, name: string, countA: number, countB = 0,
  orientation?: LoomOrientation): LoomShedState {
  const row = findRow(state, rowId);
  const lines = getLoomLines(row);
  if (lines.length >= 100) fail('Keep at most 100 lines in a factory.');
  for (const count of [countA, countB]) {
    if (!Number.isInteger(count) || count < 0 || count > 200) fail('Each side needs a whole number of machines from 0 to 200.');
  }
  if (countA + countB === 0) fail('Add at least one machine on Side A or Side B.');
  const line: LoomLine = { id: crypto.randomUUID(), name: name.trim(),
    orientation: orientation === undefined ? row.orientation : orientation };
  const first = Math.max(0, ...row.machines.map(machine => machine.number)) + 1;
  const machines = Array.from({ length: countA + countB }, (_, index) => ({
    ...newMachine(first + index, index < countA ? 'A' : 'B'), lineId: line.id,
  }));
  return finish({ ...state, rows: state.rows.map(item => item.id === rowId ? {
    ...item, lines: [...lines, line], machines: [...item.machines, ...machines],
  } : item) });
}

export function addLoomMachines(state: LoomShedState, rowId: string, count: number, side: LoomSide = 'A', lineId?: string): LoomShedState {
  const row = findRow(state, rowId);
  const target = lineId ?? getLoomLines(row)[0].id;
  if (!getLoomLines(row).some(line => line.id === target)) fail('This machine line no longer exists. Reopen Loom Shed.');
  const machines = nextMachines(row, count, side).map(machine =>
    row.lines === undefined && lineId === undefined ? machine : { ...machine, lineId: target });
  return finish({ ...state, rows: state.rows.map(row => row.id === rowId ? { ...row, machines: [...row.machines, ...machines] } : row) });
}
export function updateLoomRowLayout(state: LoomShedState, rowId: string, orientation: LoomOrientation,
  assignments: Record<string, LoomSide>): LoomShedState {
  const row = findRow(state, rowId);
  return updateLoomLineLayout(state, rowId, getLoomLines(row)[0].id, orientation, assignments);
}

export function updateLoomLineLayout(state: LoomShedState, rowId: string, lineId: string, orientation: LoomOrientation,
  assignments: Record<string, LoomSide>): LoomShedState {
  const row = findRow(state, rowId), lines = getLoomLines(row);
  if (!lines.some(line => line.id === lineId)) fail('This machine line no longer exists. Reopen Loom Shed.');
  const machines = getLoomLineMachines(row, lineId);
  const machineIds = new Set(machines.map(machine => machine.id));
  if (!record(assignments) || Object.keys(assignments).length !== machines.length
    || machines.some(machine => !Object.hasOwn(assignments, machine.id)
      || (assignments[machine.id] !== 'A' && assignments[machine.id] !== 'B'))) {
    fail('Choose Side A or Side B for every machine in this line. No machines were changed.');
  }
  return finish({ ...state, rows: state.rows.map(item => item.id === rowId ? { ...item,
    orientation: lines[0].id === lineId ? orientation : item.orientation,
    ...(item.lines === undefined ? {} : { lines: item.lines.map(line => line.id === lineId ? { ...line, orientation } : line) }),
    machines: item.machines.map(machine => machineIds.has(machine.id) ? { ...machine, side: assignments[machine.id] } : machine),
  } : item) });
}
export function removeLoomRow(state: LoomShedState, rowId: string): LoomShedState {
  findRow(state, rowId);
  return finish({ ...state, rows: state.rows.filter(row => row.id !== rowId) });
}
export function removeLoomMachine(state: LoomShedState, rowId: string, machineId: string): LoomShedState {
  const row = findRow(state, rowId);
  if (!row.machines.some(machine => machine.id === machineId)) fail('This machine no longer exists.');
  return finish({ ...state, rows: state.rows.map(item => item.id === rowId
    ? { ...item, machines: item.machines.filter(machine => machine.id !== machineId) } : item) });
}
export function updateLoomMachine(state: LoomShedState, rowId: string, machineId: string, draft: LoomMachine,
  now = new Date().toISOString()): LoomShedState {
  const row = findRow(state, rowId);
  const previous = row.machines.find(machine => machine.id === machineId) ?? fail('This machine no longer exists.');
  const stops = structuredClone(previous.stops);
  if (draft.status === 'stopped') {
    const open = stops.find(stop => stop.endedAt === null);
    if (open) open.reason = draft.stopReason.trim();
    else stops.push({ id: crypto.randomUUID(), reason: draft.stopReason.trim(), startedAt: now, endedAt: null });
  } else {
    for (const stop of stops) if (stop.endedAt === null) stop.endedAt = now;
  }
  const checkpointChanged = (['rpm', 'picksPerInch', 'efficiency', 'hoursPerDay', 'pendingMeters'] as const)
    .some(field => draft[field] !== previous[field])
    || (previous.status === 'idle' && draft.status === 'running');
  const firstWarp = draft.warpColors?.[0];
  const updated: LoomMachine = { ...draft, id: machineId, stops,
    beamYarn: firstWarp ? firstWarp.yarn : draft.beamYarn,
    beamColor: firstWarp ? firstWarp.color : draft.beamColor,
    updatedAt: checkpointChanged ? now : previous.updatedAt };
  return finish({ ...state, rows: state.rows.map(item => item.id === rowId ? { ...item,
    machines: item.machines.map(machine => machine.id === machineId ? updated : machine) } : item) });
}
function moved<T>(items: T[], index: number, direction: -1 | 1): T[] {
  if (index < 0 || index + direction < 0 || index + direction >= items.length) return items;
  const result = [...items];
  [result[index], result[index + direction]] = [result[index + direction], result[index]];
  return result;
}
export function moveLoomRow(state: LoomShedState, rowId: string, direction: -1 | 1): LoomShedState {
  findRow(state, rowId);
  return finish({ ...state, rows: moved(state.rows, state.rows.findIndex(row => row.id === rowId), direction) });
}
export function moveLoomMachine(state: LoomShedState, rowId: string, machineId: string, direction: -1 | 1): LoomShedState {
  const row = findRow(state, rowId);
  const index = row.machines.findIndex(machine => machine.id === machineId);
  if (index < 0) fail('This machine no longer exists.');
  const primary = getLoomLines(row)[0].id;
  const lineId = row.machines[index].lineId ?? primary;
  const sameSide = row.machines.map((machine, position) => ({ machine, position }))
    .filter(item => item.machine.side === row.machines[index].side
      && (item.machine.lineId ?? primary) === lineId);
  const sideIndex = sameSide.findIndex(item => item.position === index);
  const neighbor = sameSide[sideIndex + direction];
  if (!neighbor) return state;
  const machines = [...row.machines];
  [machines[index], machines[neighbor.position]] = [machines[neighbor.position], machines[index]];
  return finish({ ...state, rows: state.rows.map(item => item.id === rowId
    ? { ...item, machines } : item) });
}

export function estimateProduction(machine: LoomMachine, now = Date.now()): {
  metersPerHour: number | null; remainingRunHours: number | null; completionAt: string | null;
  warning: string | null; downtimeMinutes: number;
} {
  const downtimeMinutes = machine.stops.reduce((sum, stop) =>
    sum + Math.max(0, (stop.endedAt ? Date.parse(stop.endedAt) : now) - Date.parse(stop.startedAt)) / 60000, 0);
  const base = { metersPerHour: null, remainingRunHours: null, completionAt: null, warning: null, downtimeMinutes };
  const rpm = Number(machine.rpm), picks = Number(machine.picksPerInch), efficiency = Number(machine.efficiency);
  if (!(rpm > 0 && picks > 0 && efficiency > 0 && efficiency <= 100)) {
    return { ...base, warning: 'Enter RPM, picks per inch and efficiency to estimate production.' };
  }
  // A conventional loom inserts one pick per revolution; convert inches to meters.
  const metersPerHour = rpm * 60 * (efficiency / 100) / (picks / 0.0254);
  if (!machine.pendingMeters.trim()) return { ...base, metersPerHour, warning: 'Enter pending order meters.' };
  const remainingRunHours = Number(machine.pendingMeters) / metersPerHour;
  const result = { ...base, metersPerHour, remainingRunHours };
  if (machine.beamRemaining.trim() && Number(machine.pendingMeters) > Number(machine.beamRemaining)) {
    return { ...result, warning: 'A beam change may be needed before this order finishes.' };
  }
  if (machine.status !== 'running') return { ...result,
    warning: machine.status === 'stopped' ? 'Machine stopped. Completion time will be recalculated when resumed.' : 'Start the machine to estimate a completion date.' };
  const dailyHours = Number(machine.hoursPerDay);
  if (!(dailyHours > 0 && dailyHours <= 24)) return { ...result, warning: 'Enter daily running hours (up to 24).' };
  // This is a manual checkpoint forecast, not live telemetry or a shift calendar.
  const checkpoint = Date.parse(machine.updatedAt);
  const stopDelay = machine.stops.reduce((sum, stop) => sum + (stop.endedAt
    ? Math.max(0, Date.parse(stop.endedAt) - Math.max(checkpoint, Date.parse(stop.startedAt))) : 0), 0);
  const completion = checkpoint + remainingRunHours * (24 / dailyHours) * 3600000 + stopDelay;
  if (!Number.isFinite(completion) || Math.abs(completion) > 8.64e15) {
    return { ...result, warning: 'The entered values produce a completion date outside the supported range.' };
  }
  return { ...result, completionAt: new Date(completion).toISOString() };
}

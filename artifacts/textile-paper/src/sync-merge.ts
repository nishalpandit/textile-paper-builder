import type { WorkspaceSnapshot } from "./team-sync-store";

const removed = Symbol("removed");
type MergeResult = { value?: unknown; conflicts: string[] };

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    const row = value as Record<string, unknown>;
    return `{${Object.keys(row).sort().map(key => `${JSON.stringify(key)}:${stable(row[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}
function equal(a: unknown, b: unknown) { return a === b || (a !== undefined && b !== undefined && stable(a) === stable(b)); }
function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function define(target: Record<string, unknown>, key: string, value: unknown) {
  Object.defineProperty(target, key, { value, enumerable: true, configurable: true, writable: true });
}
function keyed(array: unknown): array is Record<string, unknown>[] {
  return Array.isArray(array) && array.every(item => object(item) && typeof item.id === "string")
    && new Set(array.map(item => item.id)).size === array.length;
}

function mergeValue(base: unknown, local: unknown, remote: unknown, path: string): MergeResult {
  if (equal(local, remote)) return { value: local, conflicts: [] };
  if (equal(local, base)) return { value: remote, conflicts: [] };
  if (equal(remote, base)) return { value: local, conflicts: [] };
  // Document modification time is metadata, not a competing cell edit.
  if (/\/documents\/@[^/]+\/updatedAt$/.test(path)
    && typeof local === "string" && typeof remote === "string"
    && Number.isFinite(Date.parse(local)) && Number.isFinite(Date.parse(remote))) {
    return { value: Date.parse(local) >= Date.parse(remote) ? local : remote, conflicts: [] };
  }

  if (object(base) && object(local) && object(remote)) {
    const result: Record<string, unknown> = {};
    const conflicts: string[] = [];
    for (const key of new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])) {
      const child = mergeValue(base[key], local[key], remote[key], `${path}/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`);
      conflicts.push(...child.conflicts);
      if (child.value !== removed && child.value !== undefined) define(result, key, child.value);
    }
    return { value: result, conflicts };
  }

  if (keyed(base) && keyed(local) && keyed(remote)) {
    const ids = new Set([...base, ...local, ...remote].map(item => item.id as string));
    const b = new Map(base.map(item => [item.id as string, item]));
    const l = new Map(local.map(item => [item.id as string, item]));
    const r = new Map(remote.map(item => [item.id as string, item]));
    const conflicts: string[] = [];
    const merged = new Map<string, Record<string, unknown>>();
    for (const id of ids) {
      const child = mergeValue(b.get(id), l.get(id), r.get(id), `${path}/@${id}`);
      conflicts.push(...child.conflicts);
      if (child.value !== removed && object(child.value)) merged.set(id, child.value);
    }
    const sequence = (items: Record<string, unknown>[]) => items.map(item => item.id as string);
    const bo = sequence(base), lo = sequence(local), ro = sequence(remote);
    const commonBase = new Set(bo.filter(id => l.has(id) && r.has(id)));
    const commonBaseOrder = bo.filter(id => commonBase.has(id));
    const localExistingOrder = lo.filter(id => commonBase.has(id));
    const remoteExistingOrder = ro.filter(id => commonBase.has(id));
    const localOrderChanged = !equal(localExistingOrder, commonBaseOrder);
    const remoteOrderChanged = !equal(remoteExistingOrder, commonBaseOrder);
    if (localOrderChanged && remoteOrderChanged && !equal(localExistingOrder, remoteExistingOrder)) conflicts.push(`${path}/$order`);
    const order = localOrderChanged && !remoteOrderChanged ? lo : ro;
    const idsInOrder = [...order, ...[...ids].filter(id => !order.includes(id))];
    return { value: idsInOrder.flatMap(id => merged.has(id) ? [merged.get(id)!] : []), conflicts };
  }

  // Arrays without stable row IDs and two edits to the same scalar are
  // intentionally not merged. The original local/online recovery copies remain.
  if (local === undefined && (remote === undefined || equal(remote, base))) return { value: removed, conflicts: [] };
  if (remote === undefined && equal(local, base)) return { value: removed, conflicts: [] };
  return { conflicts: [path || "/"] };
}

export function mergeWorkspaceSnapshots(base: WorkspaceSnapshot, local: WorkspaceSnapshot, remote: WorkspaceSnapshot) {
  const values: Record<string, string> = {};
  const conflicts: string[] = [];
  for (const key of new Set([...Object.keys(base.values), ...Object.keys(local.values), ...Object.keys(remote.values)])) {
    const beforeRaw = base.values[key], localRaw = local.values[key], remoteRaw = remote.values[key];
    if (localRaw === remoteRaw) {
      if (localRaw !== undefined) values[key] = localRaw;
      continue;
    }
    if (localRaw === beforeRaw) {
      if (remoteRaw !== undefined) values[key] = remoteRaw;
      continue;
    }
    if (remoteRaw === beforeRaw) {
      if (localRaw !== undefined) values[key] = localRaw;
      continue;
    }
    let before: unknown, onLocal: unknown, onRemote: unknown;
    try {
      if (beforeRaw !== undefined) before = JSON.parse(beforeRaw);
      if (localRaw !== undefined) onLocal = JSON.parse(localRaw);
      if (remoteRaw !== undefined) onRemote = JSON.parse(remoteRaw);
    } catch {
      conflicts.push(key); continue;
    }
    const result = mergeValue(before, onLocal, onRemote, key);
    conflicts.push(...result.conflicts);
    if (!result.conflicts.length && result.value !== removed && result.value !== undefined) {
      values[key] = JSON.stringify(result.value);
    }
  }
  return conflicts.length ? { conflicts: [...new Set(conflicts)] } : {
    conflicts: [] as string[], snapshot: { version: 1 as const, values },
  };
}

export function mergeJsonContent(baseContent: string, localContent: string, remoteContent: string) {
  try {
    const result = mergeValue(JSON.parse(baseContent), JSON.parse(localContent), JSON.parse(remoteContent), "");
    return result.conflicts.length || result.value === undefined || result.value === removed
      ? { conflicts: [...new Set(result.conflicts.length ? result.conflicts : ["/"])] }
      : { conflicts: [] as string[], content: JSON.stringify(result.value) };
  } catch {
    return { conflicts: ["/"] };
  }
}

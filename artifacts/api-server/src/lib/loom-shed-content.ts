// The client also performs the detailed production/beam validations before
// applying a cloud copy. Reject malformed or ambiguous identities server-side.
export function validateLoomContent(content: string) {
  const value = JSON.parse(content);
  if (!value || value.version !== 1 || !Array.isArray(value.rows) || value.rows.length > 100) throw new Error();
  const ids = new Set<string>();
  let count = 0;
  const id = (key: unknown) => {
    if (typeof key !== "string" || !key || key.length > 200 || ids.has(key)) throw new Error();
    ids.add(key);
  };
  for (const row of value.rows) {
    const numbers = new Set<number>();
    if (!row || typeof row.name !== "string" || row.name.length > 48 || !row.name.trim()
      || !Array.isArray(row.machines) || !["horizontal", "vertical"].includes(row.orientation)) throw new Error();
    id(row.id);
    const lines = new Set<string>([row.id]);
    if (row.lines !== undefined) {
      if (!Array.isArray(row.lines) || row.lines.length < 1 || row.lines.length > 100
        || row.lines[0].id !== row.id || row.lines[0].orientation !== row.orientation) throw new Error();
      lines.clear();
      for (const line of row.lines) {
        if (!line || typeof line.id !== "string" || !line.id || lines.has(line.id)
          || typeof line.name !== "string" || !line.name.trim() || line.name.length > 48
          || !["horizontal", "vertical"].includes(line.orientation)) throw new Error();
        lines.add(line.id);
        if (line.id !== row.id) id(line.id);
      }
    }
    for (const machine of row.machines) {
      if (!machine || !Number.isInteger(machine.number) || machine.number < 1 || machine.number > 1e9
        || numbers.has(machine.number) || !["A", "B"].includes(machine.side)
        || !["idle", "running", "stopped"].includes(machine.status)
        || !Array.isArray(machine.stops) || (machine.lineId !== undefined && !lines.has(machine.lineId))) throw new Error();
      id(machine.id);
      numbers.add(machine.number);
      if (++count > 2000) throw new Error();
    }
  }
  return count;
}

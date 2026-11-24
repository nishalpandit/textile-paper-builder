type NumberedDesigner = { id: string; designerNumber: number | null };

// The caller orders legacy rows by creation time, then ID for ties. Existing
// assigned numbers are never changed; legacy rows take the first unused slots.
export function resolveDesignerNumbers(rows: readonly NumberedDesigner[]) {
  const numbers = new Map<string, number>();
  const taken = new Set<number>();
  let highest = 0;
  for (const { id, designerNumber } of rows) {
    if (designerNumber === null) continue;
    numbers.set(id, designerNumber);
    taken.add(designerNumber);
    highest = Math.max(highest, designerNumber);
  }
  let slot = 1;
  for (const { id, designerNumber } of rows) {
    if (designerNumber !== null) continue;
    while (taken.has(slot)) slot++;
    numbers.set(id, slot);
    highest = Math.max(highest, slot);
    slot++;
  }
  return { numbers, next: highest + 1 };
}

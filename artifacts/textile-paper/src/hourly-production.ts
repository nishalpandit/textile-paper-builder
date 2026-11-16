/** Average Pick is picks/inch; each loom revolution inserts one pick. */
export function hourlyProduction(rpm: string | undefined, averagePick: number | null): number | null {
  if (!rpm?.trim() || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(rpm)) return null;
  const speed = Number(rpm);
  if (!Number.isFinite(speed) || speed < 0 || averagePick === null ||
    !Number.isFinite(averagePick) || averagePick <= 0) return null;
  const metres = speed * 60 / averagePick * 0.0254;
  return Number.isFinite(metres) ? metres : null;
}

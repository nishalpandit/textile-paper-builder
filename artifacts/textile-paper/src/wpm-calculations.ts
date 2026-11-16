export const wpmLengthWeightagePercent = 10;

export function calculateWpm(rxp: string, denier: string, width: string): string {
  if (!rxp.trim() || !denier.trim() || !width.trim()) return '';

  const averagePick = Number(rxp);
  const yarnDenier = Number(denier);
  const fabricWidth = Number(width);
  if (
    !Number.isFinite(averagePick) || averagePick < 0 ||
    !Number.isFinite(yarnDenier) || yarnDenier < 0 ||
    !Number.isFinite(fabricWidth) || fabricWidth <= 0
  ) {
    return '';
  }

  const weight = averagePick * yarnDenier * fabricWidth *
    (1 + wpmLengthWeightagePercent / 100) / 9_000_000;
  if (!Number.isFinite(weight)) return '';
  return (Math.round((weight + Number.EPSILON) * 1000) / 1000).toFixed(3);
}

export function hydrateWpm(
  rxp: string,
  denier: string,
  width: string,
  savedWpm: string,
  savedManualOverride?: boolean,
): { wpm: string; wpmManual: boolean } {
  const calculated = calculateWpm(rxp, denier, width);
  const wpmManual = savedManualOverride ?? (!calculated && Boolean(savedWpm.trim()));
  return { wpm: wpmManual ? savedWpm : calculated, wpmManual };
}

export function syncSelvedge<T extends {
  card: string; rxp: string; denier: string; wpm: string; wpmManual?: boolean;
}>(row: T, resetManual = false) {
  // Both Selvedge and Lino CARD already count total ends, not ends per inch.
  // Each end contributes one metre plus the existing 10% length allowance.
  return {
    ...row,
    rxp: row.card,
    ...hydrateWpm(row.card, row.denier, '1', row.wpm, resetManual ? false : row.wpmManual),
  };
}

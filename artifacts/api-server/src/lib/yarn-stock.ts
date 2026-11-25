export const maximumStockGrams = 1_000_000_000_000;
export function purchaseGrams(quantityKg: number): number | null {
  const grams = Math.round(quantityKg * 1000);
  return Number.isFinite(quantityKg) && quantityKg > 0 && quantityKg <= 1_000_000 &&
    Number.isSafeInteger(grams) && grams > 0 && Math.abs(quantityKg * 1000 - grams) < 0.00001 ? grams : null;
}
export function validPurchaseDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1900-01-01" || value > "9999-12-31") return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
export function stockSummary(yarnId: string, grams = 0, entryCount = 0) {
  // Usage is intentionally not implemented until the business rule is agreed.
  return { yarnId, purchasedKg: grams / 1000, usedKg: 0, availableKg: grams / 1000, entryCount };
}
export function samePurchase(
  existing: { yarnId: string; quantityGrams: number; purchasedOn: string; note: string },
  incoming: { yarnId: string; quantityGrams: number; purchasedOn: string; note: string },
) {
  return existing.yarnId === incoming.yarnId && existing.quantityGrams === incoming.quantityGrams &&
    existing.purchasedOn === incoming.purchasedOn && existing.note === incoming.note;
}

export function calculateWarpCard(width: string, rxp: string): string {
  if (!width.trim() || !rxp.trim()) return '';
  const widthValue = Number(width);
  const rxpValue = Number(rxp);
  if (!Number.isFinite(widthValue) || widthValue <= 0 || !Number.isFinite(rxpValue) || rxpValue < 0) return '';
  return String(Math.round(widthValue * rxpValue));
}

export function warpRowMarker(marker: string | undefined, index: number): string {
  return marker?.trim() ? marker : index === 0 ? '' : String(index + 1);
}

export function migrateLegacyWarpMarker(marker: string): string {
  return marker.trim() === '0' ? '1' : marker;
}

export function nextWarpMarker(markers: string[]): string {
  const numericMarkers = markers
    .map((marker) => marker.trim())
    .filter((marker) => /^\d+$/.test(marker))
    .map(Number);
  return String(Math.max(markers.length, ...numericMarkers) + 1);
}

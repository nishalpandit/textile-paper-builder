export type NavigationKey = 'Enter' | 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

// Native datalist acceptance and sheet navigation share this decision.
// A selected Denier variant is displayed as its plain yarn name afterwards.
export function shouldDeferYarnEnter(value: string, options: string[], acceptedName = ''): boolean {
  const normalize = (text: string) => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  const typed = normalize(value);
  if (!typed || (acceptedName && normalize(acceptedName) === typed)) return false;
  const suggestions = options.map(normalize);
  if (suggestions.includes(typed)) return false;
  return suggestions.some((suggestion) => suggestion.startsWith(typed));
}

export function spreadsheetTarget(
  rows: number[][],
  rowIndex: number,
  cellIndex: number,
  key: NavigationKey,
  atTextBoundary = false,
): { rowIndex: number; cellIndex: number } | null {
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    if (!atTextBoundary) return null;
    const direction = key === 'ArrowRight' ? 1 : -1;
    const sameRow = rows[rowIndex] ?? [];
    const horizontal = sameRow
      .filter((column) => direction > 0 ? column > cellIndex : column < cellIndex)
      .sort((a, b) => direction > 0 ? a - b : b - a);
    if (horizontal.length) return { rowIndex, cellIndex: horizontal[0] };

    for (let nextRow = rowIndex + direction; nextRow >= 0 && nextRow < rows.length; nextRow += direction) {
      const cells = rows[nextRow] ?? [];
      if (cells.length) {
        return { rowIndex: nextRow, cellIndex: direction > 0 ? cells[0] : cells[cells.length - 1] };
      }
    }
    return null;
  }

  const direction = key === 'ArrowUp' ? -1 : 1;
  for (let nextRow = rowIndex + direction; nextRow >= 0 && nextRow < rows.length; nextRow += direction) {
    const cells = rows[nextRow] ?? [];
    if (cells.length) {
      const sameColumn = cells.find((column) => column === cellIndex);
      const closestColumn = cells.reduce((best, column) =>
        Math.abs(column - cellIndex) < Math.abs(best - cellIndex) ? column : best,
      );
      return { rowIndex: nextRow, cellIndex: sameColumn ?? closestColumn };
    }
  }
  return null;
}

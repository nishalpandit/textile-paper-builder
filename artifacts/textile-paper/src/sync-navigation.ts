// Selection is local UI state, not a competing edit to a company document.
// Use stable selections in snapshots so two PCs can browse independently.
export function canonicalBeamNavigation(raw: string) {
  const state = JSON.parse(raw);
  if (state?.version !== 1 || !Array.isArray(state.beams) || !state.beams.length) return raw;
  return JSON.stringify({
    ...state, activeBeamId: state.beams[0].id,
    beams: state.beams.map((beam: { tabs?: { id: string }[] }) => ({
      ...beam, ...(beam.tabs?.length ? { activeTabId: beam.tabs[0]!.id } : {}),
    })),
  });
}

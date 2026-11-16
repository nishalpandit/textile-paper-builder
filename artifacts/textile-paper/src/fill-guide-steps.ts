export type FillStep = { id: string; selector: string; title: string; help: string };
const input = (label: string) => `input[aria-label="${label}"]`;

export function resolveFillStep(steps: FillStep[], previous: FillStep[], id: string): number {
  const current = steps.findIndex((step) => step.id === id);
  if (current >= 0) return current;
  const oldIndex = previous.findIndex((step) => step.id === id);
  if (oldIndex < 0) return 0;
  // A deleted row should advance to the next surviving field, not restart.
  const candidates = [...previous.slice(oldIndex + 1), ...previous.slice(0, oldIndex).reverse()];
  for (const candidate of candidates) {
    const next = steps.findIndex((step) => step.id === candidate.id);
    if (next >= 0) return next;
  }
  return 0;
}

export function buildFillSteps(warpIds: string[], weftIds: string[]): FillStep[] {
  const steps: FillStep[] = [
    { id: 'design', selector: 'textarea[aria-label="Design number"]', title: 'Warp · Design title', help: 'Enter your design title or number, e.g. LK-12-50. Letters are always saved in CAPITALS.' },
    { id: 'width', selector: input('Width'), title: 'Fabric width', help: 'Enter the fabric width in inches, e.g. 62. Do not enter centimetres.' },
  ];
  warpIds.forEach((id, index) => {
    const name = `Warp ${index + 1}`;
    const row = `[data-testid="row-warp-${id}"] `;
    steps.push(
      { id: `${id}:rxp`, selector: row + input(`${name} R x P`), title: `${name} · R × P`, help: 'Enter the warp ends per inch, e.g. 168. W.P/M is calculated automatically; the first Warp CARD is also calculated.' },
      { id: `${id}:yarn`, selector: row + input(`${name} yarn`), title: `${name} · Yarn name`, help: 'Choose a Yarn Library suggestion; its Denier will fill automatically. For a yarn not in the library, enter its name and Denier directly.' },
    );
  });
  for (const kind of ['selvedge', 'lino'] as const) {
    const name = kind === 'selvedge' ? 'Selvedge' : 'Lino';
    steps.push(
      { id: `${kind}:card`, selector: input(`${kind} card`), title: `${name} end's · CARD`, help: 'First enter the total edge ends in CARD. R × P will match it. Use Skip if this edge is not needed.' },
      { id: `${kind}:yarn`, selector: input(`${kind} yarn`), title: `${name} · Yarn name`, help: 'Now choose the edge yarn from the library. Its saved Denier fills automatically and W.P/M is calculated. For a new yarn, also enter Denier directly.' },
    );
  }
  steps.push({ id: 'height', selector: input('Design height'), title: 'Weft · Design height', help: 'Now fill the Weft chart. Enter the design repeat height in inches, e.g. 30.' });
  weftIds.forEach((id, index) => {
    const name = `Weft ${index + 1}`;
    const row = `[data-testid="row-weft-${id}"] `;
    steps.push(
      { id: `${id}:card`, selector: row + input(`${name} card`), title: `${name} · CARD`, help: 'First enter this row’s Card count. Average Pick is calculated from Card and Design Height.' },
      { id: `${id}:yarn`, selector: row + input(`${name} yarn`), title: `${name} · Yarn details`, help: 'Now choose the yarn from the library. Denier fills automatically and W.P/M updates. For a new yarn, also enter Denier directly.' },
    );
  });
  return steps;
}

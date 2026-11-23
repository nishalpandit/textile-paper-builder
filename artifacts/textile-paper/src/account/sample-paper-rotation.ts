export const SAMPLE_INTERVAL_MS = 5_000;
export const SAMPLE_FADE_MS = 600;
export type SampleRotation = { order: number[]; position: number };
export function shouldPauseSamples(flags: {
  hovered: boolean; focused: boolean; userPaused: boolean; reducedMotion: boolean; hidden: boolean;
}): boolean {
  return Object.values(flags).some(Boolean);
}

export function armSampleTimer(
  advance: () => void,
  shouldRun: boolean,
  schedule: (callback: () => void, delay: number) => () => void = (callback, delay) => {
    const timer = setTimeout(callback, delay);
    return () => clearTimeout(timer);
  },
): () => void {
  return shouldRun ? schedule(advance, SAMPLE_INTERVAL_MS) : () => {};
}

/** Fisher–Yates, with no repeat at the boundary between two complete rounds. */
export function shuffleSampleOrder(count: number, lastIndex: number | null = null, random = Math.random): number[] {
  if (!Number.isInteger(count) || count < 1) throw new Error('At least one sample paper is required.');
  const order = Array.from({ length: count }, (_, index) => index);
  for (let index = count - 1; index > 0; index--) {
    const target = Math.floor(random() * (index + 1));
    [order[index], order[target]] = [order[target], order[index]];
  }
  if (count > 1 && order[0] === lastIndex) [order[0], order[1]] = [order[1], order[0]];
  return order;
}

export function nextSampleRotation(current: SampleRotation, random = Math.random): SampleRotation {
  if (current.position + 1 < current.order.length) {
    return { order: current.order, position: current.position + 1 };
  }
  return {
    order: shuffleSampleOrder(current.order.length, current.order[current.position], random),
    position: 0,
  };
}

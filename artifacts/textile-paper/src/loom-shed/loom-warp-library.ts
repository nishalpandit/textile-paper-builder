import type { LibraryYarn } from '../yarn-library-store';
import type { LoomWarpColor } from './loom-shed-model';

export const libraryWarpLabel = (yarn: Pick<LibraryYarn, 'denier' | 'filament' | 'tpm' | 'name'>) =>
  `${yarn.denier ?? '—'} / ${yarn.filament?.trim() || '—'} / ${yarn.tpm?.trim() || '—'} — ${yarn.name}`;

export function warpYarnSuggestions(yarns: LibraryYarn[]) {
  const used = new Set<string>();
  return yarns.map(yarn => {
    const base = libraryWarpLabel(yarn);
    let label = base;
    let suffix = 2;
    while (used.has(label)) label = `${base} (${suffix++})`;
    used.add(label);
    return { label, yarn };
  });
}

export function chooseWarpYarn(warp: LoomWarpColor, yarn: LibraryYarn): LoomWarpColor {
  return { ...warp, libraryYarnId: yarn.id, yarn: yarn.name,
    denier: yarn.denier === null ? '' : String(yarn.denier),
    filament: yarn.filament ?? '', tpm: yarn.tpm ?? '' };
}

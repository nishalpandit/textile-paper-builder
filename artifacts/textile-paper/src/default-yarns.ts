import type { LibraryYarn } from './yarn-library-store';

export const defaultYarnsSeedKey = 'loom-yarn-catalog-seeded-v1';
export const spunYarnsSeedKey = 'loom-yarn-spun-catalog-seeded-v1';
export const chenillYarnsSeedKey = 'loom-yarn-chenill-catalog-seeded-v1';

/** User-supplied catalogue. Repeated 50D/75D Lichi colours are listed only once. */
function filamentYarns(): LibraryYarn[] {
  const entries: Array<[number, string]> = [
    ...[20, 30, 40].map(denier => [denier, 'Mono'] as [number, string]),
    ...[50, 60, 75, 100, 110, 150].map(denier => [denier, 'Bright'] as [number, string]),
    [50, 'Semi Dull'],
    ...[75, 100, 150].map(denier => [denier, 'Roto'] as [number, string]),
    ...[50, 75, 100].map(denier => [denier, 'Kota'] as [number, string]),
    ...[50, 75, 110, 150, 300].flatMap(denier =>
      ['Red', 'Green', 'Rani', 'Rama', 'Mustard', 'Navy Blue', 'Black', 'Yellow']
        .map(colour => [denier, `Lichi ${colour}`] as [number, string])),
    [220, 'Nsy'], [220, 'Hsy'], [300, 'Hsy'], [300, 'Nsy'],
  ];
  return createEntries(entries);
}

function createEntries(entries: Array<[number, string]>): LibraryYarn[] {
  return entries.map(([denier, name]) => ({
    id: `catalog-${denier}-${name.toLowerCase().replaceAll(' ', '-')}`,
    name, denier, rate: 150, gstPercent: 7.5, transportation: null,
  }));
}

export function spunYarns(): LibraryYarn[] {
  const counts: Array<[number, string]> = [
    [664.38, '8s'], [531.50, '10s'], [265.75, '20s'], [531.50, '2/20s'],
    [177.17, '30s'], [354.33, '2/30s'], [132.88, '40s'], [265.75, '2/40s'],
  ];
  return createEntries([
    ...['Cotton', 'Viscose'].flatMap(material =>
      counts.map(([denier, count]) => [denier, `${count} ${material}`] as [number, string])),
    ...['PC (Polyester Cotton)', 'PV (Polyester Viscose)'].flatMap(material =>
      [[265.75, '20s'], [177.17, '30s'], [132.88, '40s']].map(([denier, count]) =>
        [Number(denier), `${count} ${material}`] as [number, string])),
  ]);
}

export function defaultYarns(): LibraryYarn[] {
  return [...filamentYarns(), ...spunYarns(), ...chenillYarns()];
}

// A saved empty catalogue is an intentional reset, not a new library.
export function initialCompanyYarnDraft(catalogue: { revision: number; yarns: LibraryYarn[] }) {
  const sample = catalogue.revision === 0 && catalogue.yarns.length === 0;
  return { sample, yarns: sample ? defaultYarns() : catalogue.yarns };
}

export function chenillYarns(): LibraryYarn[] {
  return createEntries([
    [220, 'Champing'], [300, 'Champing'], [300, 'Fdy'],
    [2572, '3.5nm Chenill'], [2572, '3.5nm Big Pile Chenill'],
    [1800, '5nm Chenill'], [1800, '5nm Big Pile Chenill'],
    [1285, '7nm Chenill'], [1285, '7nm Big Pile Chenill'],
  ]);
}

// Apply only each new catalogue batch: never restore older deleted/reset items.
export const yarnCatalogueMigrations = [
  { key: defaultYarnsSeedKey, yarns: filamentYarns },
  { key: spunYarnsSeedKey, yarns: spunYarns },
  { key: chenillYarnsSeedKey, yarns: chenillYarns },
];

export function mergeDefaultYarns(existing: LibraryYarn[], catalogue = defaultYarns()): LibraryYarn[] {
  const identity = (yarn: LibraryYarn) => JSON.stringify([yarn.name.trim().replace(/\s+/g, ' ').toLowerCase(), yarn.denier]);
  const defaults = new Map(catalogue.map(yarn => [identity(yarn), yarn]));
  const preserved = existing.map(yarn => {
    const initial = defaults.get(identity(yarn));
    return initial ? { ...yarn, rate: yarn.rate ?? initial.rate, gstPercent: yarn.gstPercent ?? initial.gstPercent } : yarn;
  });
  const identities = new Set(existing.map(identity));
  const ids = new Set(existing.map(yarn => yarn.id));
  const additions = catalogue.filter(yarn => !identities.has(identity(yarn))).map(yarn => {
    let id = yarn.id;
    while (ids.has(id)) id += '-new';
    ids.add(id);
    return { ...yarn, id };
  });
  return [...preserved, ...additions];
}

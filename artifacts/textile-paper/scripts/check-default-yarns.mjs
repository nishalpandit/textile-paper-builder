import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const catalogueOut = path.join(root, '.cache/default-yarns-check.cjs');
const storeOut = path.join(root, '.cache/default-yarns-store-check.cjs');
await Promise.all([
  build({ entryPoints: [path.join(root, 'src/default-yarns.ts')], outfile: catalogueOut, bundle: true, platform: 'node', format: 'cjs' }),
  build({ entryPoints: [path.join(root, 'src/yarn-library-store.ts')], outfile: storeOut, bundle: true, platform: 'node', format: 'cjs', external: ['react'] }),
]);
const { defaultYarns, initialCompanyYarnDraft, spunYarns, chenillYarns, mergeDefaultYarns, defaultYarnsSeedKey, spunYarnsSeedKey, chenillYarnsSeedKey } = require(catalogueOut);
const { parseYarnLibrary, loadLibrary, yarnLibraryStorageKey, totalYarnRate, formatYarnName } = require(storeOut);
const catalogue = defaultYarns();
assert.equal(catalogue.length, 91);
assert.equal(new Set(catalogue.map(yarn => `${yarn.denier}:${yarn.name}`)).size, 91);
assert.deepEqual(initialCompanyYarnDraft({ revision: 0, yarns: [] }), { sample: true, yarns: catalogue },
  'New company libraries show the original list as editable samples');
assert.deepEqual(initialCompanyYarnDraft({ revision: 1, yarns: [] }), { sample: false, yarns: [] },
  'Saved Reset Library must stay empty when reopened');
const customCompany = [{ id: 'custom', name: 'Own Yarn', denier: 50, rate: 299, gstPercent: 5 }];
assert.deepEqual(initialCompanyYarnDraft({ revision: 4, yarns: customCompany }), { sample: false, yarns: customCompany },
  'Existing company names and prices must not be replaced or supplemented');
assert.deepEqual(initialCompanyYarnDraft({ revision: 0, yarns: customCompany }), { sample: false, yarns: customCompany },
  'Even an unexpected nonempty first revision must be preserved');
assert.deepEqual(chenillYarns().map(({ denier, name }) => [denier, name]), [
  [220, 'Champing'], [300, 'Champing'], [300, 'Fdy'],
  [2572, '3.5nm Chenill'], [2572, '3.5nm Big Pile Chenill'],
  [1800, '5nm Chenill'], [1800, '5nm Big Pile Chenill'],
  [1285, '7nm Chenill'], [1285, '7nm Big Pile Chenill'],
]);
assert.equal(spunYarns().length, 22);
for (const material of ['Cotton', 'Viscose']) {
  for (const [count, denier] of [
    ['8s', 664.38], ['10s', 531.50], ['20s', 265.75], ['2/20s', 531.50],
    ['30s', 177.17], ['2/30s', 354.33], ['40s', 132.88], ['2/40s', 265.75],
  ]) assert.equal(catalogue.find(yarn => yarn.name === `${count} ${material}`)?.denier, denier);
}
for (const material of ['PC (Polyester Cotton)', 'PV (Polyester Viscose)']) {
  for (const [count, denier] of [['20s', 265.75], ['30s', 177.17], ['40s', 132.88]]) {
    assert.equal(catalogue.find(yarn => yarn.name === `${count} ${material}`)?.denier, denier);
  }
}
assert.deepEqual(parseYarnLibrary(JSON.stringify(catalogue)), catalogue.map(yarn => ({ ...yarn, name: formatYarnName(yarn.name) })));
for (const yarn of catalogue) {
  assert.equal(yarn.rate, 150); assert.equal(yarn.gstPercent, 7.5);
  assert.equal(totalYarnRate(yarn), 161.25);
}
for (const denier of [50, 75, 110, 150, 300]) assert.equal(catalogue.filter(yarn => yarn.denier === denier && yarn.name.startsWith('Lichi ')).length, 8);
const existing = [
  { id: 'own', name: 'mono', denier: 20, rate: 250, gstPercent: 0, transportation: 12 },
  { id: 'unpriced', name: 'Bright', denier: 50, rate: null, gstPercent: null },
  { id: 'custom', name: 'Custom Yarn', denier: 999, rate: null, gstPercent: null },
];
const merged = mergeDefaultYarns(existing);
assert.equal(merged.length, 92);
assert.deepEqual(merged[0], existing[0]);
assert.equal(merged[1].id, 'unpriced');
assert.equal(merged[1].rate, 150);
assert.equal(merged[1].gstPercent, 7.5);
assert.deepEqual(merged[2], existing[2]);
assert.deepEqual(mergeDefaultYarns(merged), merged);
const records = new Map([[yarnLibraryStorageKey, JSON.stringify(existing)]]);
const storage = { getItem: key => records.get(key) ?? null, setItem: (key, value) => records.set(key, value) };
assert.equal(loadLibrary(storage).yarns.length, 92);
assert.equal(loadLibrary(storage).yarns.length, 92);
records.set(yarnLibraryStorageKey, '[]');
assert.deepEqual(loadLibrary(storage).yarns, [], 'Reset must remain empty across reload');
records.delete(defaultYarnsSeedKey);
records.set(yarnLibraryStorageKey, '{broken');
assert.ok(loadLibrary(storage).storageError);
assert.equal(records.get(yarnLibraryStorageKey), '{broken');
records.set(yarnLibraryStorageKey, JSON.stringify(existing));
const failure = loadLibrary({ ...storage, setItem: () => { throw Error('quota'); } });
assert.ok(failure.storageError);
assert.equal(failure.yarns.length, 3, 'Failed migration must retain readable existing yarns');
assert.equal(JSON.parse(records.get(yarnLibraryStorageKey)).length, 3);
let writes = 0;
records.delete(spunYarnsSeedKey);
const markerFailureStorage = { ...storage, setItem: (key, value) => { if (++writes === 2) throw Error('marker failed'); storage.setItem(key, value); } };
assert.equal(loadLibrary(markerFailureStorage).yarns.length, 61);
assert.equal(loadLibrary(storage).yarns.length, 83, 'Retry after marker failure must not duplicate seeds or restore an already seeded batch');
records.delete(spunYarnsSeedKey);
records.set(defaultYarnsSeedKey, '1');
const editedCotton = { ...spunYarns()[0], id: 'user-cotton', rate: 222, gstPercent: 0, transportation: 5 };
records.set(yarnLibraryStorageKey, JSON.stringify([existing[0], editedCotton]));
const upgraded = loadLibrary(storage);
assert.equal(upgraded.yarns.length, 23, 'Only add 22 new yarns; do not resurrect deleted filament yarns');
assert.deepEqual(upgraded.yarns[1], parseYarnLibrary(JSON.stringify([editedCotton]))[0]);
assert.equal(upgraded.yarns[0].rate, 250);
records.set(yarnLibraryStorageKey, '[]');
assert.deepEqual(loadLibrary(storage).yarns, [], 'Reset must remain empty after both migrations');
records.delete(chenillYarnsSeedKey);
const editedChenill = { ...chenillYarns()[3], id: 'user-chenill', rate: 333, gstPercent: 0, transportation: 9 };
records.set(yarnLibraryStorageKey, JSON.stringify([existing[0], editedChenill]));
const chenillUpgrade = loadLibrary(storage);
assert.equal(chenillUpgrade.yarns.length, 10, 'Only new nine yarns should be merged, without restoring older deleted yarns');
assert.deepEqual(chenillUpgrade.yarns[1], parseYarnLibrary(JSON.stringify([editedChenill]))[0]);
assert.equal(chenillUpgrade.yarns[0].rate, 250);
assert.equal(loadLibrary(storage).yarns.length, 10, 'Reload must not duplicate new yarns');
records.set(yarnLibraryStorageKey, '[]');
assert.deepEqual(loadLibrary(storage).yarns, [], 'Reset remains empty after all catalogue batches');
console.log('PASS: 91 unique yarns, exact spun/Champing/FDY/Chenill deniers, defaults ₹150 + 7.5%, existing prices preserved, one-time incremental migration, reset and storage failure safety.');

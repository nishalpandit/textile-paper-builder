import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { resolveDesignerNumbers } from '../src/lib/designer-numbering.ts';

const schemas = await build({
  stdin: {
    contents: "export { CreateTeamDesignerBody, ListTeamDesignersResponse } from '@workspace/api-zod';",
    resolveDir: fileURLToPath(new URL('../', import.meta.url)),
  },
  platform: 'node', format: 'esm', bundle: true, write: false,
});
const { CreateTeamDesignerBody, ListTeamDesignersResponse } = await import(
  `data:text/javascript;base64,${Buffer.from(schemas.outputFiles[0].text).toString('base64')}`
);

assert.equal(resolveDesignerNumbers([]).next, 1);
const legacy = [
  { id: 'legacy-first', designerNumber: null },
  { id: 'legacy-second', designerNumber: null },
];
const provisional = resolveDesignerNumbers(legacy);
assert.deepEqual([...provisional.numbers.values()], [1, 2]);
assert.equal(provisional.next, 3);
const mixed = resolveDesignerNumbers([...legacy, { id: 'new-designer', designerNumber: 3 }]);
assert.equal(mixed.numbers.get('legacy-first'), 1);
assert.equal(mixed.numbers.get('legacy-second'), 2);
assert.equal(mixed.numbers.get('new-designer'), 3);
assert.equal(mixed.next, 4);
const preAssigned = resolveDesignerNumbers([{ id: 'kept', designerNumber: 1 }, { id: 'legacy', designerNumber: null }]);
assert.equal(preAssigned.numbers.get('kept'), 1);
assert.equal(preAssigned.numbers.get('legacy'), 2);

const payload = { name: 'Sample Designer', loginId: 'studio-test', password: 'TestValue12345' };
assert.equal(CreateTeamDesignerBody.safeParse(payload).success, false);
assert.equal(CreateTeamDesignerBody.safeParse({ ...payload, workLocation: 'other' }).success, false);
assert.equal(CreateTeamDesignerBody.safeParse({ ...payload, workLocation: 'office' }).success, true);
assert.equal(CreateTeamDesignerBody.safeParse({ ...payload, workLocation: 'home' }).success, true);
assert.equal(ListTeamDesignersResponse.safeParse([{
  designerNumber: 1, id: 'legacy', loginId: 'legacy-id', name: 'Existing Designer', disabled: false,
  createdAt: '2026-11-24T00:00:00Z',
}]).success, true);
console.log('PASS: owner-local sequential numbering, legacy records, and Office/Home validation.');

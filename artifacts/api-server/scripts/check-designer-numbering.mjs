import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { resolveDesignerNumbers } from '../src/lib/designer-numbering.ts';
import { insertWithDesignerLoginId } from '../src/lib/designer-login-id.ts';

const schemas = await build({
  stdin: {
    contents: "export { CreateTeamDesignerBody, ListTeamDesignersResponse, LoginDesignerBody } from '@workspace/api-zod';",
    resolveDir: fileURLToPath(new URL('../', import.meta.url)),
  },
  platform: 'node', format: 'esm', bundle: true, write: false,
});
const { CreateTeamDesignerBody, ListTeamDesignersResponse, LoginDesignerBody } = await import(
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

const payload = { name: 'Sample Designer', password: 'TestValue12345' };
assert.equal(CreateTeamDesignerBody.safeParse(payload).success, false);
assert.equal(CreateTeamDesignerBody.safeParse({ ...payload, workLocation: 'other' }).success, false);
assert.equal(CreateTeamDesignerBody.safeParse({ ...payload, workLocation: 'office' }).success, true);
assert.equal(CreateTeamDesignerBody.safeParse({ ...payload, workLocation: 'home' }).success, true);
assert.equal(CreateTeamDesignerBody.parse({ ...payload, workLocation: 'home', loginId: 'not-assigned-by-the-client' }).loginId, undefined);
assert.equal(ListTeamDesignersResponse.safeParse({ nextDesignerNumber: 3, designers: [{
  designerNumber: 1, id: 'legacy', loginId: 'legacy-id', name: 'Existing Designer', disabled: false, canDelete: false,
  createdAt: '2026-11-24T00:00:00Z',
}] }).success, true);
const claimed = new Set();
const tryInsert = async loginId => {
  if (claimed.has(loginId)) return undefined;
  claimed.add(loginId);
  return loginId;
};
assert.equal(await insertWithDesignerLoginId(3, 'Kavita', tryInsert), 'pc3kavita');
const collision = await insertWithDesignerLoginId(3, '  KAVITA ', tryInsert);
assert.match(collision, /^pc3kavita-[0-9a-f]{8}$/);
assert.equal(LoginDesignerBody.safeParse({ loginId: collision, password: payload.password }).success, true);
assert.equal(await insertWithDesignerLoginId(4, 'Éva Patel', tryInsert), 'pc4evapatel');
assert.equal(await insertWithDesignerLoginId(5, 'कविता', tryInsert), 'pc5designer');
assert.equal((await insertWithDesignerLoginId(6, 'a'.repeat(80), tryInsert)).length, 64);
assert.equal(await insertWithDesignerLoginId(3, 'Kavita', async () => undefined), undefined);
console.log('PASS: sequential numbering, automatic valid login IDs, collision handling, legacy records, and Office/Home validation.');

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve("vite/package.json"))("esbuild");
const root = fileURLToPath(new URL("../", import.meta.url));
const outfile = path.join(root, ".cache/workspace-roles-check.cjs");
await build({
  stdin: { contents: `
    export * from './src/team-runtime';
    export { default as Navigation } from './src/WorkspaceNavigation';
    export * from '../../artifacts/api-server/src/lib/team-permissions';
    export { LoginYarnManagerBody, CreateYarnManagerBody, GetTeamIdentityResponse } from '../../lib/api-zod/src/generated/api';
  `, resolveDir: root, loader: "tsx" },
  outfile, bundle: true, platform: "node", format: "cjs",
  external: ["react", "react-dom/server"], jsx: "automatic",
});
const m = require(outfile);
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const cases = [
  ["admin", ["designer", "yarn-library", "matching-center", "loom-shed", "sales"]],
  ["designer", ["designer"]],
  ["yarn_manager", ["yarn-library"]],
  ["matching_manager", ["matching-center"]],
  ["loom_manager", ["loom-shed"]],
];
for (const [role, visible] of cases) {
  const identity = { id: role, ownerId: "test-company", workspaceId: "test", name: "Test", role };
  assert.equal(m.GetTeamIdentityResponse.safeParse(identity).success, true);
  m.setTeamContext(identity);
  const html = renderToStaticMarkup(createElement(m.Navigation, {
    activeSection: "designer", onDesigner() {}, onAdmin() {}, onYarn() {}, onMatching() {}, onLoomShed() {},
  }));
  assert.deepEqual([...html.matchAll(/data-testid="nav-([^"]+)"/g)].map(x => x[1]), visible);
  for (const moduleId of ["matching", "loom-shed", "costing"]) {
    const allowed = role === "admin" || (role === "matching_manager" && moduleId === "matching") || (role === "loom_manager" && moduleId === "loom-shed");
    assert.equal(m.canOpenCompanyModule(role, moduleId), allowed);
  }
}
assert.equal(m.canOpenCompanyModule("unknown", "matching"), false);
for (const role of ["yarn_manager", "matching_manager", "loom_manager"]) {
  assert.equal(m.LoginYarnManagerBody.safeParse({ loginId: "test-role", password: "test-password", role }).success, true);
  assert.equal(m.CreateYarnManagerBody.safeParse({ name: "Test", password: "TestPass123", workLocation: "office", role }).success, true);
}
assert.equal(m.LoginYarnManagerBody.safeParse({ loginId: "test-role", password: "test-password", role: "admin" }).success, false);
assert.equal(m.CreateYarnManagerBody.safeParse({ name: "Test", password: "TestPass123", workLocation: "office", role: "admin" }).success, false);
m.setTeamContext({ id: "matching", ownerId: "test-company", workspaceId: "matching", name: "Test", role: "matching_manager" });
assert.equal(m.assignedWorkspaceSection(), "matching");
assert.equal(m.canAccessWorkspaceSection("designer"), false);
assert.equal(m.canAccessWorkspaceSection("sales"), false);
m.setTeamContext(null);
console.log("PASS: five role navigation paths, server module authorization matrix, role escalation rejection and assigned workspace selection.");

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
await build({
  stdin: {
    contents: `import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import StaffSessionResume from './src/account/StaffSessionResume';
      export const render = (enabled = true) => renderToStaticMarkup(
        <StaffSessionResume enabled={enabled}><form data-sign-in="true" /></StaffSessionResume>);`,
    resolveDir: root, loader: 'tsx',
  },
  outfile: `${root}.cache/staff-session-resume.cjs`, bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
  plugins: [{
    name: 'session-fixtures',
    setup(build) {
      build.onResolve({ filter: /^(@clerk\/react|@workspace\/api-client-react|wouter)$/ }, args => ({ path: args.path, namespace: 'fixture' }));
      build.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({
        contents: args.path === '@clerk/react' ? `export const useAuth = () => globalThis.staffTest.auth;`
          : args.path === 'wouter' ? `import React from 'react'; export const Redirect = ({to}) => <span data-redirect={to} />;`
          : `export const useGetTeamIdentity = options => { globalThis.staffTest.options = options; return globalThis.staffTest.account; };`,
        loader: 'tsx', resolveDir: root,
      }));
    },
  }],
});
const { render } = require(`${root}.cache/staff-session-resume.cjs`);
const anonymous = { isFetchedAfterMount: true, isFetching: false, isSuccess: false, data: undefined };
globalThis.staffTest = { auth: { isLoaded: true, isSignedIn: false }, account: anonymous };
assert.match(render(), /data-sign-in/);
for (const role of ['designer', 'yarn_manager', 'matching_manager', 'loom_manager']) {
  staffTest.account = { ...anonymous, isSuccess: true, data: { role } };
  assert.match(render(), /data-redirect="\/workspace"/, role);
  assert.equal(staffTest.options.query.retry, false);
  assert.equal(staffTest.options.query.refetchOnMount, 'always');
  assert.equal(staffTest.options.request.cache, 'no-store');
}
staffTest.account = { ...anonymous, isSuccess: true, data: { role: 'admin' } };
assert.match(render(), /data-sign-in/, 'Admin is not resumed by staff routing');
staffTest.auth.isSignedIn = true;
assert.match(render(), /data-sign-in/);
assert.equal(staffTest.options.query.enabled, false, 'Existing Clerk admin login is untouched');
staffTest.auth.isSignedIn = false;
staffTest.account = { ...anonymous, isSuccess: true, isFetching: true, data: { role: 'designer' } };
assert.match(render(), /Checking your saved staff sign-in/);
staffTest.account = { ...staffTest.account, isFetching: false, isFetchedAfterMount: false };
assert.match(render(), /Checking your saved staff sign-in/, 'Cached identity is not enough without revalidation');
staffTest.account = { ...anonymous, data: { role: 'designer' } };
assert.match(render(), /data-sign-in/, 'Rejected session cannot resume from stale cached data');
assert.match(render(false), /data-sign-in/, 'Clerk callback subpaths bypass staff routing');
assert.equal(staffTest.options.query.enabled, false);
console.log('PASS: all four staff roles resume only after verification; revoked/anonymous sessions, stale cache, Admin and callback routes remain protected.');

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const outfile = path.join(root, '.cache/workspace-connection-check.cjs');
await build({
  entryPoints: [path.join(root, 'src/account/WorkspaceConnection.tsx')],
  outfile, bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
  external: ['react', 'react-dom', 'react-dom/server'],
  define: { 'import.meta.env': JSON.stringify({ BASE_URL: '/' }) },
  tsconfig: path.join(root, 'tsconfig.json'),
});

const { WorkspaceConnectionButton } = require(outfile);
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
for (const [connection, label] of [['checking', 'Checking connection'], ['online', 'Online'], ['offline', 'Offline']]) {
  const html = renderToStaticMarkup(createElement(WorkspaceConnectionButton, { connection }, 'Enable workspace sync'));
  assert.equal(html.match(/data-testid="workspace-connection"/g)?.length, 1);
  assert.match(html, new RegExp(`data-connection="${connection}"`));
  assert.match(html, new RegExp(`aria-label="${label}\\. Connection and sync details"`));
  assert.equal(html.match(/<svg\b/g)?.length, 1);
  assert.equal(html.includes('workspace-cloud-icon'), connection !== 'checking');
  assert.equal(html.includes('<linearGradient'), connection === 'online');
  assert.equal(html.includes('data-offline-slash'), connection === 'offline');
  assert.doesNotMatch(html, /Enable workspace sync/, 'Sync controls are not shown until the icon is opened');
}
const conflict = renderToStaticMarkup(createElement(WorkspaceConnectionButton, { connection: 'online', needsAttention: true }));
assert.match(conflict, /Online · Account sync needs attention/);
const app = readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
assert.match(app, /data-testid="workspace-zoom-dock">\s*<WorkspaceDockStatus/);
const workspace = readFileSync(path.join(root, 'src/account/TeamWorkspace.tsx'), 'utf8');
assert.doesNotMatch(workspace, /team-toolbar|team-sync-strip/);
assert.doesNotMatch(workspace, /Open your work on this computer|Create a separate workspace/, 'website logins must not show a workspace-selection page');
for (const action of ['Enable workspace sync', 'Version history', 'Local recovery copies', 'Back to my workspace']) {
  assert.ok(workspace.includes(action), `${action} remains available`);
}
console.log('PASS: a single labeled bottom-bar connection icon in all states, with sync and recovery actions kept on demand.');

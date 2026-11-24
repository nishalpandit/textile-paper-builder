import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/admin-settings-check.cjs');
await build({
  stdin: {
    contents: `
      import { renderToStaticMarkup } from 'react-dom/server';
      import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
      import Settings from './src/SalesSettingsNotice';
      import TeamSettings from './src/account/TeamSettings';
      import { AdminSettingsContext } from './src/admin-settings-context';
      const noop = () => {};
      const renderDesignerPage = onBack => <TeamSettings embedded ownerId="test-owner"
        onClose={onBack} onOpenWorkspace={noop} getYarnNames={() => []} />;
      export function renderAdminSettings() {
        return renderToStaticMarkup(<AdminSettingsContext.Provider value={{renderDesignerPage}}>
          <Settings />
        </AdminSettingsContext.Provider>);
      }
      export const renderGuestSettings = () => renderToStaticMarkup(<Settings />);
      export const renderDesignerPageHtml = () => renderToStaticMarkup(
        <QueryClientProvider client={new QueryClient()}>
          {renderDesignerPage(noop)}
        </QueryClientProvider>);
    `,
    resolveDir: root, loader: 'tsx',
  },
  outfile, bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
  external: ['react', 'react-dom/server'], loader: { '.css': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ BASE_URL: '/' }) },
});
const views = require(outfile);
const settings = views.renderAdminSettings();
assert.match(settings, /User Admin · Settings/);
assert.match(settings, /data-testid="button-settings-create-designer"/);
assert.doesNotMatch(settings, /बाद में तय होंगी|Account Settings · Designers/);
assert.doesNotMatch(views.renderGuestSettings(), /data-testid="button-settings-create-designer"/);
const form = views.renderDesignerPageHtml();
assert.match(form, /team-settings-embedded/);
assert.match(form, /User Admin · Settings · Create Designer/);
assert.match(form, /Back to Settings/);
assert.match(form, /data-testid="button-create-designer"/);
for (const field of ['name', 'id', 'password']) {
  assert.match(form, new RegExp(`data-testid="input-designer-${field}"`));
}
assert.doesNotMatch(form, /role="dialog"|aria-modal="true"/);
assert.doesNotMatch(readFileSync(path.join(root, 'src/account/TeamWorkspace.tsx'), 'utf8'), /button-team-settings|team-settings-overlay/);
console.log('PASS: existing User Admin Settings entry, admin-only Create Designer link, embedded real account form, back navigation and removed separate toolbar entry.');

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
      import { getListTeamDesignersQueryKey } from '@workspace/api-client-react';
      import Settings, { SettingsDetail, SettingsNavigation } from './src/SalesSettingsNotice';
      import TeamSettings from './src/account/TeamSettings';
      import DailyBackupPage from './src/account/DailyBackupPage';
      import { AdminSettingsContext } from './src/admin-settings-context';
      export { encodeWorkspaceBackup } from './src/workspace-backup';
      const noop = () => {};
      const renderDesignerPage = onBack => <TeamSettings embedded ownerId="test-owner"
        onClose={onBack} onOpenWorkspace={noop} getYarnNames={() => []} />;
      export function renderAdminSettings() {
        return renderToStaticMarkup(<AdminSettingsContext.Provider value={{
          renderDesignerPage, renderProfile: noop, renderBackup: noop,
        }}>
          <Settings />
        </AdminSettingsContext.Provider>);
      }
      export const renderGuestSettings = () => renderToStaticMarkup(<Settings />);
      export const renderActiveBar = activePage => renderToStaticMarkup(<SettingsNavigation activePage={activePage} onSelect={noop} />);
      export const renderDetail = page => renderToStaticMarkup(<SettingsDetail page={page} onBack={noop}>
        {page === 'daily-backup' && <DailyBackupPage workspaceName="My workspace" />}
      </SettingsDetail>);
      export const renderDesignerPageHtml = rows => {
        const client = new QueryClient();
        if (rows) client.setQueryData([...getListTeamDesignersQueryKey(), 'test-owner'], rows);
        return renderToStaticMarkup(<QueryClientProvider client={client}>
          {renderDesignerPage(noop)}
        </QueryClientProvider>);
      };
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
assert.equal((settings.match(/data-testid="admin-settings-bar"/g) ?? []).length, 1);
assert.match(settings, /data-testid="admin-settings-bar"[\s\S]*<\/nav>\s*<section/);
assert.doesNotMatch(settings, /admin-settings-card|admin-settings-grid/);
for (const page of ['profile', 'create-designer', 'create-production-account', 'plan-bills', 'storage', 'daily-backup']) {
  assert.match(settings, new RegExp(`data-testid="button-settings-${page}"`));
  assert.doesNotMatch(views.renderGuestSettings(), new RegExp(`data-testid="button-settings-${page}"`));
  const activeBar = views.renderActiveBar(page);
  assert.equal((activeBar.match(/aria-current="page"/g) ?? []).length, 1);
  assert.match(activeBar, new RegExp(`aria-current="page" data-testid="button-settings-${page}"`));
  if (page !== 'create-designer') assert.match(views.renderDetail(page), /Back to Settings/);
}
assert.match(views.renderDetail('create-production-account'), /Account creation is not enabled/);
assert.match(views.renderDetail('plan-bills'), /Billing is not connected/);
assert.match(views.renderDetail('storage'), /Purchased.*Used.*Remaining/);
assert.doesNotMatch(views.renderDetail('storage'), /\b\d+ ?(?:%|GB)/);
assert.match(views.renderDetail('daily-backup'), /data-testid="button-download-daily-backup"/);
assert.doesNotMatch(settings, /Account Settings · Designers/);
const form = views.renderDesignerPageHtml();
assert.match(form, /team-settings-embedded/);
assert.match(form, /User Admin · Settings · Create Designer/);
assert.match(form, /Back to Settings/);
assert.match(form, /data-testid="button-create-designer"/);
for (const field of ['number', 'name', 'id', 'password']) {
  assert.match(form, new RegExp(`data-testid="input-designer-${field}"`));
}
assert.match(form, /input-designer-number.*input-designer-name.*select-designer-work-location.*input-designer-id/);
assert.match(form, /<option value="office">Office<\/option><option value="home">Home<\/option>/);
assert.match(views.renderDesignerPageHtml([]), /input-designer-number[^>]*value="1"/);
const existing = views.renderDesignerPageHtml([
  { id: 'sample', designerNumber: 1, loginId: 'sample-id', name: 'Sample', disabled: true, workLocation: 'home', createdAt: '2026-11-24T00:00:00Z' },
]);
assert.match(existing, /input-designer-number[^>]*value="2"/);
assert.match(existing, /Designer No\. 1 · Home/);
assert.doesNotMatch(form, /role="dialog"|aria-modal="true"/);
assert.doesNotMatch(readFileSync(path.join(root, 'src/account/TeamWorkspace.tsx'), 'utf8'), /button-team-settings|team-settings-overlay/);
const paperDate = new Date(2026, 10, 24, 12);
const iso = paperDate.toISOString();
const row = { id: 'row', marker: '1', yarn: '', denier: '', rxp: '', wpm: '', card: '' };
const sheet = {
  blankTemplateVersion: 1, swatch: null, swatchScale: 1, swatchScaleY: 1, cellFormats: {},
  details: Object.fromEntries('brand date designNo width warp onLoomPick designHeight totalMeters referenceWpm referenceWeight warpNote weftWastage'.split(' ').map(key => [key, ''])),
  warpRows: [row], weftRows: [row], edgeRows: { selvedge: row, lino: row },
};
sheet.details.weftTotalCard = null;
const snapshot = { version: 1, values: { 'loom-paper-designs-v1:sample': JSON.stringify({
  version: 1, activeId: 'paper-1', documents: [{ id: 'paper-1', createdAt: iso, updatedAt: iso, sheet }],
}) } };
const files = [
  { id: 'asset-a', paperId: 'paper-1', name: '../design.des', size: 4, createdAt: iso, contentType: 'application/octet-stream', previewable: false },
  { id: 'asset-b', paperId: 'unrelated', name: 'other.des', size: 4, createdAt: iso, contentType: 'application/octet-stream', previewable: false },
];
const signal = new AbortController().signal;
const { archive, filename } = await views.encodeWorkspaceBackup(snapshot, files, paperDate, async file => {
  assert.equal(file.id, 'asset-a');
  return new Blob(['data']);
}, signal);
assert.equal(filename, 'Textile-Paper-Backup-2026-11-24.zip');
const zip = await require('jszip').loadAsync(await archive.arrayBuffer());
assert.deepEqual(JSON.parse(await zip.file('papers.json').async('string')), snapshot);
const manifest = JSON.parse(await zip.file('backup-info.json').async('string'));
assert.equal(manifest.attachments.length, 1);
assert.equal(manifest.attachments[0].path, 'attachments/1/_design.des');
assert.equal(await zip.file(manifest.attachments[0].path).async('string'), 'data');
await assert.rejects(() => views.encodeWorkspaceBackup(snapshot, files, paperDate, async () => new Blob(['bad']), signal), /complete attachment/);
console.log('PASS: single Settings top bar with six admin-only buttons and active highlighting, preserved designer form and backup.');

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
      import TeamSettings, { DesignerCreateForm } from './src/account/TeamSettings';
      import TeamYarnSharing from './src/account/TeamYarnSharing';
      import DailyBackupPage from './src/account/DailyBackupPage';
      import { AdminSettingsContext } from './src/admin-settings-context';
      import WorkspaceNavigation from './src/WorkspaceNavigation';
      import { setTeamContext, canAccessUserAdmin } from './src/team-runtime';
      export { encodeWorkspaceBackup } from './src/workspace-backup';
      const noop = () => {};
      export function renderRoleNavigation(role, workspaceId, section = 'sales') {
        setTeamContext(role ? { id: 'test-identity', ownerId: 'test-owner', role, workspaceId, name: 'Test' } : null);
        const result = {
          allowed: canAccessUserAdmin(),
          html: renderToStaticMarkup(<WorkspaceNavigation activeSection={section} onDesigner={noop} onAdmin={noop} onYarn={noop} />),
        };
        setTeamContext(null);
        return result;
      }
      const renderDesignerPage = () => <TeamSettings ownerId="test-owner" />;
      export function renderAdminSettings() {
        return renderToStaticMarkup(<AdminSettingsContext.Provider value={{
          renderDesignerPage, renderYarnManagerPage: noop, renderProfile: noop, renderBackup: noop, renderYarnSharing: noop,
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
        if (rows) client.setQueryData([...getListTeamDesignersQueryKey(), 'test-owner'], { designers: rows, nextDesignerNumber: 4 });
        return renderToStaticMarkup(<QueryClientProvider client={client}>
          {renderDesignerPage()}
        </QueryClientProvider>);
      };
      export const renderCreateFormHtml = nextNumber => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>
        <DesignerCreateForm ownerId="test-owner" nextNumber={nextNumber} onCancel={noop} onCreated={noop} />
      </QueryClientProvider>);
      export const renderYarnSharingHtml = () => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>
        <TeamYarnSharing ownerId="test-owner" getYarnNames={() => []} />
      </QueryClientProvider>);
    `,
    resolveDir: root, loader: 'tsx',
  },
  outfile, bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
  external: ['react', 'react-dom/server'], loader: { '.css': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ BASE_URL: '/' }) },
});
const views = require(outfile);
const designerNavigation = views.renderRoleNavigation('designer', 'main');
assert.equal(designerNavigation.allowed, false);
assert.match(designerNavigation.html, /aria-current="page"[^>]*data-testid="nav-designer"/);
assert.doesNotMatch(designerNavigation.html, /nav-sales|User Admin/);
assert.doesNotMatch(designerNavigation.html, /nav-yarn-library/);
const managerNavigation = views.renderRoleNavigation('yarn_manager', 'yarn-library');
assert.equal(managerNavigation.allowed, false);
assert.match(managerNavigation.html, /data-testid="nav-yarn-library"/);
assert.doesNotMatch(managerNavigation.html, /nav-designer|nav-sales|User Admin/);
for (const [role, workspace] of [['admin', 'main'], ['admin', 'test-designer'], [null, 'main']]) {
  const navigation = views.renderRoleNavigation(role, workspace);
  assert.equal(navigation.allowed, true);
  assert.match(navigation.html, /data-testid="nav-designer"/);
  assert.match(navigation.html, /data-testid="nav-sales"/);
  assert.match(navigation.html, /nav-designer.*nav-yarn-library.*nav-sales/);
}
const appSource = readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
assert.equal((appSource.match(/const activeSection = canAccessUserAdmin\(\) \? requestedSection : assignedWorkspaceSection\(\)/g) ?? []).length, 2);
assert.match(appSource, /setActiveSection\(canAccessUserAdmin\(\) \? section : assignedWorkspaceSection\(\)\)/);
const settings = views.renderAdminSettings();
assert.match(settings, /User Admin · Settings/);
assert.equal((settings.match(/data-testid="admin-settings-bar"/g) ?? []).length, 1);
assert.match(settings, /data-testid="admin-settings-bar"[\s\S]*<\/nav>\s*<section/);
assert.doesNotMatch(settings, /admin-settings-card|admin-settings-grid/);
for (const page of ['profile', 'create-designer', 'create-yarn-manager', 'create-production-account', 'plan-bills', 'storage', 'daily-backup']) {
  assert.match(settings, new RegExp(`data-testid="button-settings-${page}"`));
  assert.doesNotMatch(views.renderGuestSettings(), new RegExp(`data-testid="button-settings-${page}"`));
  const activeBar = views.renderActiveBar(page);
  assert.equal((activeBar.match(/aria-current="page"/g) ?? []).length, 1);
  assert.match(activeBar, new RegExp(`aria-current="page" data-testid="button-settings-${page}"`));
  if (page !== 'create-designer' && page !== 'create-yarn-manager') assert.match(views.renderDetail(page), /Back to Settings/);
}
assert.match(views.renderDetail('create-production-account'), /Account creation is not enabled/);
assert.match(views.renderDetail('plan-bills'), /Billing is not connected/);
assert.match(views.renderDetail('storage'), /Purchased.*Used.*Remaining/);
assert.doesNotMatch(views.renderDetail('storage'), /\b\d+ ?(?:%|GB)/);
assert.match(views.renderDetail('daily-backup'), /data-testid="button-download-daily-backup"/);
assert.doesNotMatch(settings, /Account Settings · Designers/);
const overview = views.renderDesignerPageHtml([]);
assert.match(overview, /team-settings-embedded/);
assert.match(overview, /aria-expanded="false" data-testid="button-open-create-designer"/);
assert.match(overview, /No designers yet\./);
assert.equal((overview.match(/<button\b/g) ?? []).length, 1);
assert.doesNotMatch(overview, /form-create-designer|input-designer-number|Back to Settings|Admin \(you\)|Publish yarn names|role="dialog"|aria-modal="true"/);
const form = views.renderCreateFormHtml(1);
assert.match(form, /data-testid="button-create-designer"/);
for (const field of ['number', 'name', 'id', 'password']) {
  assert.match(form, new RegExp(`data-testid="input-designer-${field}"`));
}
assert.match(form, /input-designer-number.*input-designer-name.*select-designer-work-location.*input-designer-id/);
assert.match(form, /<input[^>]*data-testid="input-designer-id"[^>]*placeholder="Assigned automatically when you save"[^>]*readOnly/i);
assert.match(form, /<option value="office">Office<\/option><option value="home">Home<\/option>/);
assert.match(form, /input-designer-number[^>]*value="1"/);
assert.match(form, /button-cancel-create-designer/);
assert.match(form, /<input[^>]*data-testid="input-designer-password"[^>]*type="text"/);
assert.match(form, /<button type="button" aria-controls="ts-pw" aria-label="Hide password"[^>]*data-testid="button-toggle-designer-password"/);
const existing = views.renderDesignerPageHtml([
  { id: 'sample', designerNumber: 1, loginId: 'sample-id', name: 'Sample', disabled: true, canDelete: false, workLocation: 'home', createdAt: '2026-11-24T00:00:00Z' },
  { id: 'newer', designerNumber: 2, loginId: 'newer-id', name: 'Newer', disabled: false, canDelete: true, workLocation: 'office', createdAt: '2026-11-24T01:00:00Z' },
]);
assert.match(existing, /row-designer-newer.*row-designer-sample/);
assert.match(existing, /class="ts-designer-grid"/);
assert.equal((existing.match(/class="ts-designer-card"/g) ?? []).length, 2);
assert.match(existing, /class="ts-card-number" aria-hidden="true">2<\/span><h3 class="ts-card-heading">Newer<\/h3>/);
assert.match(existing, /class="ts-card-number" aria-hidden="true">1<\/span><h3 class="ts-card-heading">Sample<\/h3>/);
assert.match(existing, /<dt>PC No\.<\/dt>.*<dt>Name<\/dt>.*<dt>PC Name<\/dt>.*<dt>Login ID<\/dt>/);
assert.doesNotMatch(existing, />Designer Account<|>Account information</);
assert.match(existing, /text-designer-location-newer">Office PC 2/);
assert.match(existing, /text-designer-location-sample">Home PC 1/);
assert.match(existing, /text-designer-login-sample">sample-id/);
assert.match(existing, /aria-label="More options for Newer"[^>]*aria-expanded="false"[^>]*data-testid="button-designer-details-newer"/);
assert.match(existing, /Account active.*Pause Account.*Edit Designer.*Account paused.*Resume Account/);
assert.match(existing, /data-testid="button-delete-designer-newer">Delete Account/);
assert.doesNotMatch(existing, /Password change required|button-delete-designer-sample|button-confirm-delete-designer/);
assert.doesNotMatch(existing, /form-create-designer|button-reset-password|button-open-workspace|button-publish-yarns/);
assert.match(views.renderYarnSharingHtml(), /button-publish-yarns/);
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
console.log('PASS: designer form closed by default, separate compact newest-first cards, preserved creation fields, yarn sharing and backup.');

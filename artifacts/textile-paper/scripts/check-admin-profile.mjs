import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/admin-profile-check.cjs');
await build({
  stdin: {
    contents: `
      import { renderToStaticMarkup } from 'react-dom/server';
      import { AdminProfileCard } from './src/account/AdminProfilePage';
      import AdminProfileForm from './src/account/AdminProfileForm';
      export * from './src/account/admin-profile-model';
      export const renderCard = profile => renderToStaticMarkup(<AdminProfileCard
        profile={profile} email="studio@example.test" joined={new Date(2026, 10, 24, 12)} onEdit={() => {}} />);
      export const renderForm = initial => renderToStaticMarkup(<AdminProfileForm
        initial={initial} email="studio@example.test" onSave={async () => {}} onCancel={() => {}} />);
    `,
    resolveDir: root, loader: 'tsx',
  },
  outfile, bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
  tsconfig: path.join(root, 'tsconfig.json'),
  external: ['react', 'react-dom', 'react-dom/server', '@clerk/react'],
  loader: { '.css': 'empty' },
});
const { readAdminProfile, renderCard, renderForm, updatedAdminProfileMetadata, validateProfileDraft, joinedBillingAddress } = require(outfile);
const original = {
  fullName: 'Studio Owner', company: 'Sample Studio', unrelated: { retained: true },
  registrationProfile: {
    phone: '+91 99999 01234', gstNumber: '22AAAAA0000A1Z5', billingAddress: '10 Studio Street\r\nSecond floor\nUnit B',
    city: 'Surat', state: 'Gujarat', pincode: '395001', country: 'India',
    termsVersion: 'saved-terms', privacyVersion: 'saved-privacy', consent: true, unrelated: 'retain',
  },
};
const draft = readAdminProfile({ unsafeMetadata: original });
assert.equal(draft.billingAddress, '10 Studio Street');
assert.equal(draft.addressLine2, 'Second floor\nUnit B');
assert.equal(joinedBillingAddress(draft), '10 Studio Street\nSecond floor\nUnit B');
assert.deepEqual(validateProfileDraft(draft), {});
const edited = { ...draft, city: 'Ahmedabad', gst: '', addressLine2: '', pincode: '380001', company: ' New Studio ' };
const saved = updatedAdminProfileMetadata(original, edited);
assert.equal(saved.company, 'New Studio');
assert.equal(saved.registrationProfile.city, 'Ahmedabad');
assert.equal(saved.registrationProfile.gstNumber, '');
assert.equal(saved.registrationProfile.billingAddress, '10 Studio Street');
assert.deepEqual(saved.unrelated, original.unrelated);
for (const key of ['termsVersion', 'privacyVersion', 'consent', 'unrelated']) {
  assert.equal(saved.registrationProfile[key], original.registrationProfile[key]);
}
assert.equal(original.registrationProfile.city, 'Surat');
assert.doesNotMatch(JSON.stringify(saved), /"email"|"password"/);
const reloaded = readAdminProfile({ unsafeMetadata: JSON.parse(JSON.stringify(saved)) });
assert.equal(reloaded.city, edited.city);
assert.equal(reloaded.addressLine2, '');
assert.equal(reloaded.gst, '');
assert.equal(validateProfileDraft({ ...draft, pincode: 'abcd' }).pincode, 'Enter a valid 6-digit Indian pincode.');
assert.ok(validateProfileDraft({ ...draft, phone: '1' }).phone);
assert.ok(validateProfileDraft({ ...draft, gst: 'wrong' }).gst);
assert.ok(validateProfileDraft({ ...draft, addressLine2: 'x'.repeat(501) }).billingAddress);
assert.deepEqual(validateProfileDraft({ ...draft, city: '', state: '', country: '', pincode: '' }), {});

const custom = readAdminProfile({ unsafeMetadata: { ...original, registrationProfile: {
  ...original.registrationProfile, country: 'Kenya', state: 'Nairobi County', pincode: '00100',
} } });
assert.equal(custom.state, 'Other');
assert.equal(custom.country, 'Other');
assert.deepEqual(validateProfileDraft(custom), {});
assert.match(renderCard(reloaded), /button-edit-profile/);
assert.match(renderCard(reloaded), /Ahmedabad/);
const form = renderForm(custom);
assert.match(form, /readonly=""[^>]*data-testid="input-profile-email"/i);
assert.match(form, /data-testid="input-profile-otherCountry"[^>]*value="Kenya"/);
assert.match(form, /data-testid="input-profile-otherState"[^>]*value="Nairobi County"/);
assert.match(form, /button-save-admin-profile/);
assert.match(form, /button-cancel-edit-profile/);
assert.doesNotMatch(form, /type="password"/);
console.log('PASS: profile summary, editable billing with a locked login email, validation, and saved metadata round trip preserving legal consent.');

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(root, '.cache/check-registration.cjs');
await build({
  entryPoints: [path.join(root, 'src/account/registration-model.ts')], outfile,
  bundle: true, platform: 'node', format: 'cjs',
});
const { initialRegistrationValues, validateRegistration, registrationMetadata, registrationState, registrationCountry, registrationDisplayName, updateRegistrationValue } = require(outfile);
const valid = {
  ...initialRegistrationValues, fullName: 'Sample Designer', email: 'sample@example.com', phone: '+91 9876543210',
  company: 'Sample Studio', city: 'Mumbai', state: 'Maharashtra', pincode: '400001',
  password: 'DemoNeverPersist782!', confirmPassword: 'DemoNeverPersist782!', consent: true,
};
assert.deepEqual(validateRegistration(valid), {});
const emptyErrors = validateRegistration(initialRegistrationValues);
for (const field of ['fullName', 'email', 'phone', 'company', 'city', 'state', 'pincode', 'password', 'confirmPassword', 'consent']) {
  assert.ok(emptyErrors[field], `${field} must be required.`);
}
assert.equal(initialRegistrationValues.consent, false);
assert.ok(validateRegistration({ ...valid, consent: false }).consent);
for (const password of ['short1', 'longpasswordonly', '123456789']) {
  assert.ok(validateRegistration({ ...valid, password, confirmPassword: password }).password);
}
assert.ok(validateRegistration({ ...valid, confirmPassword: 'Different782!' }).confirmPassword);
for (const phone of ['123', 'not a phone', '1'.repeat(16)]) assert.ok(validateRegistration({ ...valid, phone }).phone);
assert.ok(validateRegistration({ ...valid, email: 'invalid' }).email);
assert.ok(validateRegistration({ ...valid, pincode: '123' }).pincode);
assert.ok(validateRegistration({ ...valid, state: 'not a listed state' }).state);
assert.ok(validateRegistration({ ...valid, country: 'not a listed country' }).country);
assert.ok(validateRegistration({ ...valid, state: 'Other', otherState: '' }).otherState);
assert.ok(validateRegistration({ ...valid, country: 'Other', otherCountry: '' }).otherCountry);
const international = { ...valid, country: 'Other', otherCountry: ' Example Country ', state: 'Other', otherState: ' Example State ', pincode: 'AB12 3CD' };
assert.deepEqual(validateRegistration(international), {});
assert.equal(registrationState(international), 'Example State');
assert.equal(registrationCountry(international), 'Example Country');
assert.deepEqual(validateRegistration({ ...valid, gst: '22AAAAA0000A1Z5' }), {});
assert.ok(validateRegistration({ ...valid, gst: 'invalid' }).gst);
assert.deepEqual(validateRegistration({ ...valid, gst: '', billingAddress: '' }), {});
assert.ok(validateRegistration({ ...valid, billingAddress: 'a'.repeat(501) }).billingAddress);
const original = JSON.stringify(international);
const metadata = registrationMetadata(international);
assert.equal(JSON.stringify(international), original);
assert.equal(metadata.registrationProfile.state, 'Example State');
assert.equal(metadata.registrationProfile.country, 'Example Country');
assert.equal(metadata.company, valid.company);
assert.equal(metadata.fullName, valid.fullName);
assert.equal(registrationDisplayName({ unsafeMetadata: metadata }), valid.fullName);
assert.equal(registrationDisplayName({ firstName: 'Legacy', lastName: 'Designer' }), 'Legacy Designer');
assert.equal(registrationDisplayName({ unsafeMetadata: { fullName: {} } }), '');
const manualState = { ...valid, state: 'Other', otherState: 'Typed State' };
assert.equal(updateRegistrationValue(manualState, 'country', 'Other').otherState, 'Typed State');
assert.equal(updateRegistrationValue(manualState, 'country', 'India').state, 'Other');
assert.equal(updateRegistrationValue(valid, 'country', 'Canada').state, 'Other');
assert.equal(metadata.registrationProfile.consent, true);
const persisted = JSON.stringify(metadata);
assert.ok(!persisted.includes(valid.password));
assert.ok(!persisted.includes('confirmPassword'));
assert.ok(!persisted.includes('"password"'));
assert.equal(registrationMetadata({ ...valid, gst: '22aaaaa0000a1z5' }).registrationProfile.gstNumber, '22AAAAA0000A1Z5');
console.log('PASS: required fields, country/state Other, optional GST/address, phone/email/pincode, password strength/match, explicit consent and credential-free metadata.');

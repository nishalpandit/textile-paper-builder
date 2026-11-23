import { useState, type ReactNode } from 'react';
import type { AnchorHTMLAttributes } from 'react';
function Link({children,...props}:AnchorHTMLAttributes<HTMLAnchorElement>){return <a {...props} onClick={e=>e.preventDefault()}>{children}</a>;}

import { Eye, EyeOff } from 'lucide-react';
import type { RegistrationController } from './_controller';
import { COUNTRIES, INDIAN_STATES, OTHER, type RegistrationValues } from './_model';
import './_updated.css';

const base = import.meta.env.BASE_URL.replace(/\/$/, '');
type Key = keyof RegistrationValues;

const MAX: Partial<Record<Key, number>> = {
  fullName: 80, email: 254, phone: 30, company: 120, gst: 15, billingAddress: 500, city: 80,
  otherState: 80, pincode: 16, otherCountry: 80, password: 128, confirmPassword: 128,
};

export default function RegistrationForm({ controller: c }: { controller: RegistrationController }) {
  return c.step === 'verify' ? <Verify c={c} /> : <Details c={c} />;
}

function Steps({ on }: { on: 1 | 2 }) {
  return (
    <div className="reg-steps" aria-hidden="true">
      <span data-on={on === 1}>1 Details</span><span data-on={on === 2}>2 Verify</span>
    </div>
  );
}

function Messages({ c }: { c: RegistrationController }) {
  return (
    <>
      {c.generalError && <div className="acct-error reg-msg" role="alert" data-testid="text-general-error">{c.generalError}</div>}
      {c.notice && <div className="reg-notice" role="status" data-testid="text-notice">{c.notice}</div>}
    </>
  );
}

function Details({ c }: { c: RegistrationController }) {
  const { values: v, errors: e } = c;
  const disabled = !c.isLoaded || c.isSubmitting;
  const [showPw, setShowPw] = useState(false);
  const [showCpw, setShowCpw] = useState(false);

  const a = (key: Key, id: string) => ({
    id, name: key, disabled, maxLength: MAX[key],
    'aria-invalid': e[key] ? true : undefined,
    'aria-describedby': [e[key] ? `${id}-err` : '', key === 'password' ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined,
  });
  const text = (key: Key) => ({
    value: v[key] as string,
    onChange: (ev: { target: { value: string } }) => c.setField(key, ev.target.value as never),
  });

  const Field = ({ id, k, label, required, children, full, hint }: {
    id: string; k: Key; label: string; required?: boolean; children: ReactNode; full?: boolean; hint?: string;
  }) => (
    <div className={`reg-field${full ? ' reg-full' : ''}`}>
      <label htmlFor={id}>{label}{required ? <span className="req" aria-hidden="true">*</span> : <span className="opt">(optional)</span>}</label>
      {children}
      {hint && <span id={`${id}-hint`} className="reg-hint">{hint}</span>}
      {e[k] && <span id={`${id}-err`} className="reg-err" data-testid={`error-${k}`}>{e[k]}</span>}
    </div>
  );

  return (
    <section className="reg acct-fade">
      <div className="acct-card reg-card">
        <div className="reg-head">
          <div><span className="acct-eyebrow">KING DESIGN STUDIO</span><h1>Create your account</h1></div>
          <Steps on={1} />
        </div>
        <Messages c={c} />
        <form className="registration-form" noValidate onSubmit={c.onSubmit} aria-busy={c.isSubmitting}>
          <fieldset className="reg-section">
            <legend>Account & studio</legend>
            <div className="reg-grid">
              {Field({ id: 'reg-name', k: 'fullName', label: 'Full Name', required: true, children:
                <input {...a('fullName', 'reg-name')} {...text('fullName')} type="text" autoComplete="name" required data-testid="input-full-name" /> })}
              {Field({ id: 'reg-email', k: 'email', label: 'Email Address', required: true, children:
                <input {...a('email', 'reg-email')} {...text('email')} type="email" autoComplete="email" inputMode="email" required data-testid="input-email" /> })}
              {Field({ id: 'reg-phone', k: 'phone', label: 'Phone Number', required: true, children:
                <input {...a('phone', 'reg-phone')} {...text('phone')} type="tel" autoComplete="tel" inputMode="tel" required data-testid="input-phone" /> })}
              {Field({ id: 'reg-company', k: 'company', label: 'Company / Designer', required: true, children:
                <input {...a('company', 'reg-company')} {...text('company')} type="text" autoComplete="organization" required data-testid="input-company" /> })}
              {Field({ id: 'reg-gst', k: 'gst', label: 'GST Number for invoices', full: true, children:
                <input {...a('gst', 'reg-gst')} {...text('gst')} type="text" autoComplete="off" placeholder="22AAAAA0000A1Z5" style={{ textTransform: 'uppercase' }} data-testid="input-gst" /> })}
            </div>
          </fieldset>

          <fieldset className="reg-section">
            <legend>Billing location</legend>
            <div className="reg-grid">
              {Field({ id: 'reg-address', k: 'billingAddress', label: 'Billing Address', full: true, children:
                <textarea {...a('billingAddress', 'reg-address')} {...text('billingAddress')} autoComplete="street-address" rows={3} data-testid="input-billing-address" /> })}
              {Field({ id: 'reg-city', k: 'city', label: 'City', required: true, children:
                <input {...a('city', 'reg-city')} {...text('city')} type="text" autoComplete="address-level2" required data-testid="input-city" /> })}
              {Field({ id: 'reg-state', k: 'state', label: 'State', required: true, children:
                <select {...a('state', 'reg-state')} {...text('state')} autoComplete="address-level1" required data-testid="select-state">
                  <option value="">Select state</option>
                  {INDIAN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
                  <option value={OTHER}>Other (manual type karein)</option>
                </select> })}
              {v.state === OTHER && Field({ id: 'reg-other-state', k: 'otherState', label: 'Your State', required: true, children:
                <input {...a('otherState', 'reg-other-state')} {...text('otherState')} type="text" autoComplete="address-level1" placeholder="Apna State yahan type karein" required data-testid="input-other-state" /> })}
              {Field({ id: 'reg-pin', k: 'pincode', label: 'Pincode', required: true, children:
                <input {...a('pincode', 'reg-pin')} {...text('pincode')} type="text" autoComplete="postal-code" inputMode={v.country === 'India' ? 'numeric' : 'text'} placeholder="400001" required data-testid="input-pincode" /> })}
              {Field({ id: 'reg-country', k: 'country', label: 'Country', required: true, children:
                <select {...a('country', 'reg-country')} {...text('country')} autoComplete="country-name" required data-testid="select-country">
                  {COUNTRIES.map(s => <option key={s} value={s}>{s}</option>)}
                  <option value={OTHER}>Other (manual type karein)</option>
                </select> })}
              {v.country === OTHER && Field({ id: 'reg-other-country', k: 'otherCountry', label: 'Your Country', required: true, children:
                <input {...a('otherCountry', 'reg-other-country')} {...text('otherCountry')} type="text" autoComplete="country-name" placeholder="Apna Country yahan type karein" required data-testid="input-other-country" /> })}
            </div>
          </fieldset>

          <fieldset className="reg-section">
            <legend>Set Password</legend>
            <div className="reg-grid">
              {Field({ id: 'reg-pw', k: 'password', label: 'Password', required: true, hint: 'Use 8+ chars with letters & numbers', children:
                <div className="reg-pw">
                  <input {...a('password', 'reg-pw')} {...text('password')} type={showPw ? 'text' : 'password'} autoComplete="new-password" placeholder="Min 8 chars" minLength={8} required data-testid="input-password" />
                  <button type="button" onClick={() => setShowPw(s => !s)} aria-label={showPw ? 'Hide password' : 'Show password'} aria-pressed={showPw} aria-controls="reg-pw" data-testid="button-toggle-password">
                    {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div> })}
              {Field({ id: 'reg-cpw', k: 'confirmPassword', label: 'Confirm Password', required: true, children:
                <div className="reg-pw">
                  <input {...a('confirmPassword', 'reg-cpw')} {...text('confirmPassword')} type={showCpw ? 'text' : 'password'} autoComplete="new-password" placeholder="Repeat password" required data-testid="input-confirm-password" />
                  <button type="button" onClick={() => setShowCpw(s => !s)} aria-label={showCpw ? 'Hide confirm password' : 'Show confirm password'} aria-pressed={showCpw} aria-controls="reg-cpw" data-testid="button-toggle-confirm-password">
                    {showCpw ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div> })}
            </div>
          </fieldset>

          <div className="reg-field">
            <div className="reg-consent" data-invalid={!!e.consent}>
              <input id="reg-consent" type="checkbox" name="consent" checked={v.consent} disabled={disabled} required
                onChange={ev => c.setField('consent', ev.target.checked)}
                aria-invalid={e.consent ? true : undefined} aria-describedby={e.consent ? 'reg-consent-err' : undefined}
                data-testid="checkbox-consent" />
              <label htmlFor="reg-consent" style={{ fontWeight: 400 }}>
                I have read and agree to the{' '}
                <a href={`${base}/terms`} target="_blank" rel="noopener noreferrer" data-testid="link-consent-terms">Terms &amp; Conditions</a>
                {' '}and{' '}
                <a href={`${base}/privacy`} target="_blank" rel="noopener noreferrer" data-testid="link-consent-privacy">Privacy Policy</a>.
                <span className="req" aria-hidden="true" style={{ color: 'hsl(var(--a-saffron))' }}> *</span>
              </label>
            </div>
            {e.consent && <span id="reg-consent-err" className="reg-err" data-testid="error-consent">{e.consent}</span>}
          </div>

          <div id="clerk-captcha" />

          <div className="reg-actions">
            <button type="submit" className="acct-btn acct-btn-primary" disabled={disabled} data-testid="button-create-account">
              {c.isSubmitting ? 'Creating account…' : 'Create Account'}
            </button>
            <p className="reg-foot">Already have an account? <Link href="/sign-in" className="reg-link" data-testid="link-sign-in">Sign In</Link></p>
          </div>
        </form>
      </div>
    </section>
  );
}

function Verify({ c }: { c: RegistrationController }) {
  const busy = c.isSubmitting;
  return (
    <section className="reg reg-verify reg-anim">
      <div className="acct-card reg-card">
        <div className="reg-head">
          <div><span className="acct-eyebrow">Email verification</span><h1>Verify email</h1></div>
          <Steps on={2} />
        </div>
        <p>Enter the 6-digit code sent to <span className="reg-email" data-testid="text-verification-email">{c.verificationEmail}</span>.</p>
        <Messages c={c} />
        <form className="registration-form" noValidate onSubmit={c.onVerify} aria-busy={busy}>
          <div className="reg-field">
            <label htmlFor="reg-code">Verification code<span className="req" aria-hidden="true">*</span></label>
            <input id="reg-code" name="code" className="reg-code" type="text" inputMode="numeric" autoComplete="one-time-code"
              pattern="\d{6}" maxLength={6} required disabled={busy} value={c.code}
              onChange={ev => c.setCode(ev.target.value.replace(/\D/g, '').slice(0, 6))}
              aria-invalid={c.generalError ? true : undefined} data-testid="input-verification-code" />
          </div>
          <div className="reg-actions">
            <button type="submit" className="acct-btn acct-btn-primary" disabled={busy || c.code.length !== 6} data-testid="button-verify-email">
              {busy ? 'Verifying…' : 'Verify email'}
            </button>
            <div className="reg-row">
              <button type="button" className="acct-btn acct-btn-ghost" onClick={c.onResend} disabled={busy || c.resendAvailableIn > 0} data-testid="button-resend-code">
                {c.resendAvailableIn > 0 ? `Resend code in ${c.resendAvailableIn}s` : 'Resend code'}
              </button>
              <button type="button" className="acct-btn acct-btn-ghost" onClick={c.onRestart} disabled={busy} data-testid="button-change-email">
                Change email
              </button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}

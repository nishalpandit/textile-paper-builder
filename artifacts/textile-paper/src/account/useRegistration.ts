import { useEffect, useState, type FormEvent } from 'react';
import { useAuth, useSignUp } from '@clerk/react';
import {
  initialRegistrationValues, registrationMetadata, validateRegistration, updateRegistrationValue,
  type RegistrationErrors, type RegistrationValues,
} from './registration-model';

export type RegistrationController = {
  values: RegistrationValues; errors: RegistrationErrors; generalError: string; notice: string;
  step: 'details' | 'verify'; isSubmitting: boolean; isLoaded: boolean; verificationEmail: string;
  code: string; setCode: (code: string) => void; resendAvailableIn: number;
  setField: <K extends keyof RegistrationValues>(key: K, value: RegistrationValues[K]) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onVerify: (event: FormEvent<HTMLFormElement>) => void; onResend: () => void; onRestart: () => void;
};

function message(error: unknown): string {
  if (error && typeof error === 'object') {
    const candidate = error as { longMessage?: string; message?: string };
    if (candidate.longMessage || candidate.message) return candidate.longMessage || candidate.message!;
  }
  return 'Unable to complete this request. Check your internet connection and try again.';
}

export function useRegistration(getDestination: () => string): RegistrationController {
  const { signUp, fetchStatus } = useSignUp();
  const { isLoaded } = useAuth();
  const [values, setValues] = useState<RegistrationValues>({ ...initialRegistrationValues });
  const [errors, setErrors] = useState<RegistrationErrors>({});
  const [generalError, setGeneralError] = useState('');
  const [notice, setNotice] = useState('');
  const [step, setStep] = useState<'details' | 'verify'>('details');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [resendAvailableIn, setResendAvailableIn] = useState(0);
  useEffect(() => {
    if (signUp.status === 'missing_requirements' && signUp.unverifiedFields.includes('email_address') && !signUp.missingFields.length) {
      setStep('verify');
    }
  }, [signUp.status, signUp.unverifiedFields, signUp.missingFields]);
  const coolingDown = resendAvailableIn > 0;
  useEffect(() => {
    if (!coolingDown) return;
    const timer = setInterval(() => setResendAvailableIn(value => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, [coolingDown]);

  async function finish() {
    const { error } = await signUp.finalize({
      navigate: ({ session, decorateUrl }) => {
        const destination = session?.currentTask
          ? `${import.meta.env.BASE_URL.replace(/\/$/, '')}/sign-in`
          : getDestination();
        window.location.assign(decorateUrl(destination));
      },
    });
    if (error) throw error;
  }
  function setField<K extends keyof RegistrationValues>(key: K, value: RegistrationValues[K]) {
    setValues(current => updateRegistrationValue(current, key, value));
    setErrors(current => ({
      ...current, [key]: undefined,
      ...(key === 'country' ? { state: undefined, otherState: undefined, pincode: undefined, otherCountry: undefined } : {}),
    }));
  }
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !isLoaded || fetchStatus === 'fetching') return;
    const validation = validateRegistration(values);
    setErrors(validation); setGeneralError(''); setNotice('');
    if (Object.keys(validation).length) {
      setGeneralError('Please check the highlighted fields.');
      requestAnimationFrame(() => document.querySelector<HTMLElement>('.registration-form [aria-invalid="true"]')?.focus());
      return;
    }
    setBusy(true);
    try {
      const { error } = await signUp.password({
        emailAddress: values.email.trim(), password: values.password,
        unsafeMetadata: registrationMetadata(values), legalAccepted: true,
      });
      if (error) throw error;
      setValues(current => ({ ...current, password: '', confirmPassword: '' }));
      if (signUp.status === 'complete') { await finish(); return; }
      if (signUp.missingFields.length) throw new Error('Your account needs additional information. Please contact KING DESIGN STUDIO support.');
      if (!signUp.unverifiedFields.includes('email_address')) throw new Error('Email verification could not be started. Please try again.');
      setStep('verify');
      const sent = await signUp.verifications.sendEmailCode();
      if (sent.error) throw sent.error;
      setResendAvailableIn(60); setNotice('A verification code has been sent to your email.');
    } catch (error) { setGeneralError(message(error)); }
    finally { setBusy(false); }
  }
  async function onVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || fetchStatus === 'fetching') return;
    setGeneralError(''); setNotice('');
    if (!/^\d{6}$/.test(code)) { setGeneralError('Enter the 6-digit verification code from your email.'); return; }
    setBusy(true);
    try {
      if (signUp.status !== 'complete') {
        const result = await signUp.verifications.verifyEmailCode({ code });
        if (result.error) throw result.error;
      }
      if (signUp.status !== 'complete') throw new Error('Your email is not yet verified. Check the code and try again.');
      await finish();
    } catch (error) { setGeneralError(message(error)); }
    finally { setBusy(false); }
  }
  async function onResend() {
    if (busy || fetchStatus === 'fetching' || resendAvailableIn > 0) return;
    setBusy(true); setGeneralError(''); setNotice('');
    try {
      const result = await signUp.verifications.sendEmailCode();
      if (result.error) throw result.error;
      setResendAvailableIn(60); setNotice('A new verification code has been sent.');
    } catch (error) { setGeneralError(message(error)); }
    finally { setBusy(false); }
  }
  async function onRestart() {
    if (busy || fetchStatus === 'fetching') return;
    setBusy(true);
    try {
      const result = await signUp.reset();
      if (result.error) throw result.error;
      setStep('details'); setCode(''); setGeneralError(''); setNotice(''); setResendAvailableIn(0);
    } catch (error) { setGeneralError(message(error)); }
    finally { setBusy(false); }
  }
  return {
    values, errors, generalError, notice, step, isLoaded, isSubmitting: busy || fetchStatus === 'fetching',
    verificationEmail: signUp.emailAddress || values.email, code, setCode, resendAvailableIn,
    setField, onSubmit, onVerify, onResend, onRestart,
  };
}

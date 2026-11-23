import type { FormEvent } from 'react';
import type { RegistrationValues, RegistrationErrors } from './_model';
export type RegistrationController = {
  values: RegistrationValues; errors: RegistrationErrors; generalError: string; notice: string;
  step: 'details' | 'verify'; isSubmitting: boolean; isLoaded: boolean; verificationEmail: string;
  code: string; setCode: (code: string) => void; resendAvailableIn: number;
  setField: <K extends keyof RegistrationValues>(key: K, value: RegistrationValues[K]) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onVerify: (event: FormEvent<HTMLFormElement>) => void; onResend: () => void; onRestart: () => void;
};
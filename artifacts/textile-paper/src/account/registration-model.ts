export const LEGAL_VERSION = '2026-11-23';
export const OTHER = 'Other';
export const INDIAN_STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh',
  'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry',
  'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
] as const;
export const COUNTRIES = [
  'India', 'Australia', 'Bangladesh', 'Canada', 'Nepal', 'Pakistan', 'Singapore', 'Sri Lanka',
  'United Arab Emirates', 'United Kingdom', 'United States',
] as const;

export type RegistrationValues = {
  fullName: string; email: string; phone: string; company: string; gst: string; billingAddress: string;
  city: string; state: string; otherState: string; pincode: string; country: string; otherCountry: string;
  password: string; confirmPassword: string; consent: boolean;
};
export type RegistrationErrors = Partial<Record<keyof RegistrationValues, string>>;
export const initialRegistrationValues: RegistrationValues = {
  fullName: '', email: '', phone: '', company: '', gst: '', billingAddress: '', city: '',
  state: '', otherState: '', pincode: '', country: 'India', otherCountry: '',
  password: '', confirmPassword: '', consent: false,
};
export type BillingProfileValues = Omit<RegistrationValues, 'email' | 'password' | 'confirmPassword' | 'consent'>;
export const registrationState = (values: Pick<BillingProfileValues, 'state' | 'otherState'>) => (values.state === OTHER ? values.otherState : values.state).trim();
export const registrationCountry = (values: Pick<BillingProfileValues, 'country' | 'otherCountry'>) => (values.country === OTHER ? values.otherCountry : values.country).trim();
export function updateRegistrationValue<K extends keyof RegistrationValues>(
  values: RegistrationValues, key: K, value: RegistrationValues[K],
): RegistrationValues {
  return {
    ...values, [key]: value,
    ...(key === 'country' ? { state: value === 'India' ? values.state : OTHER } : {}),
  };
}
export function registrationDisplayName(user: {
  firstName?: string | null; lastName?: string | null; unsafeMetadata?: Record<string, unknown>;
}): string {
  const name = user.unsafeMetadata?.fullName;
  return (typeof name === 'string' ? name.trim().slice(0, 80) : '')
    || [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
}

export function validateBillingProfile(values: BillingProfileValues, requireLocation = true): Partial<Record<keyof BillingProfileValues, string>> {
  const errors: Partial<Record<keyof BillingProfileValues, string>> = {};
  const check = (key: keyof BillingProfileValues, label: string, max: number, required = true) => {
    const value = String(values[key]).trim();
    if (!value && required) errors[key] = `${label} is required.`;
    else if (value.length > max) errors[key] = `${label} must be ${max} characters or fewer.`;
  };
  check('fullName', 'Full name', 80);
  check('company', requireLocation ? 'Company / Designer' : 'Business name', 120);
  check('city', 'City', 80, requireLocation);
  check('phone', 'Phone number', 30);
  const digits = values.phone.replace(/\D/g, '');
  if (!errors.phone && (!/^\+?[\d\s().-]+$/.test(values.phone.trim()) || digits.length < 7 || digits.length > 15)) {
    errors.phone = 'Enter a valid phone number with 7–15 digits.';
  }
  if (values.gst.trim() && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(values.gst.trim().toUpperCase())) {
    errors.gst = 'Enter a valid 15-character GST number or leave it blank.';
  }
  if (values.billingAddress.trim().length > 500) errors.billingAddress = 'Billing address must be 500 characters or fewer.';
  if (((requireLocation || values.state === OTHER) && !registrationState(values)) || registrationState(values).length > 80) {
    errors[values.state === OTHER ? 'otherState' : 'state'] = 'Enter or select your state.';
  }
  if ((requireLocation || values.state) && values.state !== OTHER && !(INDIAN_STATES as readonly string[]).includes(values.state)) {
    errors.state = 'Select a state or choose Other.';
  }
  if (((requireLocation || values.country === OTHER) && !registrationCountry(values)) || registrationCountry(values).length > 80) {
    errors[values.country === OTHER ? 'otherCountry' : 'country'] = 'Enter or select your country.';
  }
  if ((requireLocation || values.country) && values.country !== OTHER && !(COUNTRIES as readonly string[]).includes(values.country)) {
    errors.country = 'Select a country or choose Other.';
  }
  if (requireLocation || values.pincode.trim()) {
    if (registrationCountry(values).toLowerCase() === 'india') {
      if (!/^[1-9]\d{5}$/.test(values.pincode.trim())) errors.pincode = 'Enter a valid 6-digit Indian pincode.';
    } else if (!/^[A-Za-z0-9][A-Za-z0-9 -]{1,15}$/.test(values.pincode.trim())) {
      errors.pincode = 'Enter a valid postal / ZIP code.';
    }
  }
  return errors;
}

export function validateRegistration(values: RegistrationValues): RegistrationErrors {
  const errors: RegistrationErrors = validateBillingProfile(values);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim()) || values.email.trim().length > 254) {
    errors.email = 'Enter a valid email address.';
  }
  if (values.password.length < 8 || values.password.length > 128 || !/\p{L}/u.test(values.password) || !/\d/.test(values.password)) {
    errors.password = 'Use 8–128 characters with letters and numbers.';
  }
  if (!values.confirmPassword || values.confirmPassword !== values.password) errors.confirmPassword = 'Passwords must match.';
  if (values.consent !== true) errors.consent = 'You must agree to the Terms & Conditions and Privacy Policy.';
  return errors;
}

export function billingProfileMetadata(values: BillingProfileValues) {
  return {
    fullName: values.fullName.trim(),
    company: values.company.trim(),
    registrationProfile: {
      phone: values.phone.trim(), gstNumber: values.gst.trim().toUpperCase(),
      billingAddress: values.billingAddress.trim(), city: values.city.trim(),
      state: registrationState(values), pincode: values.pincode.trim(), country: registrationCountry(values),
    },
  };
}

/** Only non-credential account data is sent as profile metadata. */
export function registrationMetadata(values: RegistrationValues) {
  const profile = billingProfileMetadata(values);
  return { ...profile, registrationProfile: {
    ...profile.registrationProfile, termsVersion: LEGAL_VERSION, privacyVersion: LEGAL_VERSION, consent: true,
  } };
}

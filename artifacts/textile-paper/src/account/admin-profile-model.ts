import { billingProfileMetadata, COUNTRIES, INDIAN_STATES, OTHER, registrationDisplayName, validateBillingProfile, type BillingProfileValues } from "./registration-model";

type ProfileSource = Parameters<typeof registrationDisplayName>[0];
export type ProfileDraft = BillingProfileValues & { addressLine2: string };
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
function savedProfile(metadata: Record<string, unknown>) {
  const value = metadata.registrationProfile;
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function selectValue(value: string, options: readonly string[]) {
  const label = options.find(option => option.toLowerCase() === value.toLowerCase());
  return label ? [label, ""] as const : value ? [OTHER, value] as const : ["", ""] as const;
}
export function readAdminProfile(user: ProfileSource): ProfileDraft {
  const metadata = user.unsafeMetadata ?? {};
  const saved = savedProfile(metadata);
  const [country, otherCountry] = selectValue(text(saved.country), COUNTRIES);
  const [state, otherState] = selectValue(text(saved.state), INDIAN_STATES);
  const [billingAddress = "", ...rest] = text(saved.billingAddress).split(/\r?\n/);
  return {
    fullName: registrationDisplayName(user), company: text(metadata.company), phone: text(saved.phone),
    gst: text(saved.gstNumber), billingAddress, addressLine2: rest.join("\n"),
    city: text(saved.city), state, otherState, pincode: text(saved.pincode), country, otherCountry,
  };
}
export function joinedBillingAddress(draft: ProfileDraft) {
  return [draft.billingAddress.trim(), draft.addressLine2.trim()].filter(Boolean).join("\n");
}
export function validateProfileDraft(draft: ProfileDraft) {
  return validateBillingProfile({ ...draft, billingAddress: joinedBillingAddress(draft) }, false);
}
export function updatedAdminProfileMetadata(metadata: Record<string, unknown>, draft: ProfileDraft) {
  const profile = billingProfileMetadata({ ...draft, billingAddress: joinedBillingAddress(draft) });
  return {
    ...metadata, ...profile,
    registrationProfile: { ...savedProfile(metadata), ...profile.registrationProfile },
  };
}

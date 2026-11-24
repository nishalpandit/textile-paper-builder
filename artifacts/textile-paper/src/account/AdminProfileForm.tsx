import { useState, type HTMLInputTypeAttribute } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { LockKeyhole } from "lucide-react";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { validateProfileDraft, type ProfileDraft } from "./admin-profile-model";
import { COUNTRIES, INDIAN_STATES, OTHER } from "./registration-model";

const resolver: Resolver<ProfileDraft> = values => {
  const errors = Object.fromEntries(Object.entries(validateProfileDraft(values)).map(([key, message]) =>
    [key, { type: "validation", message }]));
  return Object.keys(errors).length ? { values: {}, errors } : { values, errors: {} };
};

export default function AdminProfileForm({ initial, email, onSave, onCancel }: {
  initial: ProfileDraft; email: string; onSave: (draft: ProfileDraft) => Promise<void>; onCancel: () => void;
}) {
  const [saveError, setSaveError] = useState("");
  const form = useForm<ProfileDraft>({ defaultValues: initial, resolver });
  const country = form.watch("country");
  const state = form.watch("state");
  const busy = form.formState.isSubmitting;
  const input = (name: keyof ProfileDraft, label: string, settings: {
    type?: HTMLInputTypeAttribute; autoComplete?: string; required?: boolean; optional?: boolean; span?: boolean; multiline?: boolean;
  } = {}) => <FormField control={form.control} name={name} render={({ field }) => <FormItem className={`admin-profile-field${settings.span ? " admin-profile-full" : ""}`}>
    <FormLabel>{label}{settings.required && <span aria-hidden="true" className="admin-profile-required"> *</span>}{settings.optional && <small> (optional)</small>}</FormLabel>
    <FormControl>{settings.multiline
      ? <textarea {...field} rows={2} autoComplete={settings.autoComplete} data-testid={`input-profile-${name}`} />
      : <input {...field} type={settings.type ?? "text"} required={settings.required} autoComplete={settings.autoComplete} data-testid={`input-profile-${name}`} />
    }</FormControl>
    <FormMessage />
  </FormItem>} />;

  const select = (name: "state" | "country", label: string, choices: readonly string[]) =>
    <FormField control={form.control} name={name} render={({ field }) => <FormItem className="admin-profile-field">
      <FormLabel>{label}</FormLabel>
      <FormControl><select {...field} autoComplete={name === "country" ? "country-name" : "address-level1"} data-testid={`select-profile-${name}`}>
        <option value="">Select {label.toLowerCase()}</option>
        {choices.map(choice => <option key={choice}>{choice}</option>)}
        <option value={OTHER}>Other</option>
      </select></FormControl>
      <FormMessage />
    </FormItem>} />;

  return <Form {...form}>
    <form className="admin-profile-card admin-profile-form" data-testid="form-edit-profile" aria-busy={busy} noValidate onSubmit={form.handleSubmit(async draft => {
      setSaveError("");
      try { await onSave(draft); }
      catch { setSaveError("Could not save your profile. Check your connection and try again."); }
    })}>
      <h2>Edit Profile</h2>
      <fieldset disabled={busy} className="admin-profile-form-group">
        {input("fullName", "Full Name", { required: true, autoComplete: "name" })}
        <div className="admin-profile-field">
          <label htmlFor="admin-profile-email">Email Address <span className="admin-profile-locked"><LockKeyhole size={11} aria-hidden="true" /> Locked</span></label>
          <input id="admin-profile-email" type="email" readOnly value={email} aria-describedby="admin-profile-email-hint" data-testid="input-profile-email" />
          <p id="admin-profile-email-hint">This is your sign-in email and cannot be changed here.</p>
        </div>
        {input("phone", "Phone Number", { required: true, type: "tel", autoComplete: "tel" })}
        {input("company", "Business Name", { required: true, autoComplete: "organization" })}
        {input("gst", "GST Number", { optional: true })}
      </fieldset>
      <fieldset disabled={busy} className="admin-profile-form-group admin-profile-address">
        <legend>Billing Address</legend>
        {input("billingAddress", "Address Line 1", { optional: true, autoComplete: "address-line1", span: true })}
        {input("addressLine2", "Address Line 2", { optional: true, autoComplete: "address-line2", span: true, multiline: true })}
        {input("city", "City", { autoComplete: "address-level2" })}
        {select("state", "State", country === "India" || (INDIAN_STATES as readonly string[]).includes(state) ? INDIAN_STATES : [])}
        {state === OTHER && input("otherState", "Enter State / Province", { span: true })}
        {input("pincode", "Pincode / Postal Code", { autoComplete: "postal-code" })}
        {select("country", "Country", COUNTRIES)}
        {country === OTHER && input("otherCountry", "Enter Country", { span: true })}
      </fieldset>
      {saveError && <p role="alert" className="admin-profile-error" data-testid="error-profile-save">{saveError}</p>}
      <div className="admin-profile-actions">
        <button className="admin-profile-primary" type="submit" disabled={busy} data-testid="button-save-admin-profile">{busy ? "Saving…" : "Save Changes"}</button>
        <button className="admin-profile-cancel" type="button" disabled={busy} onClick={onCancel} data-testid="button-cancel-edit-profile">Cancel</button>
      </div>
    </form>
  </Form>;
}

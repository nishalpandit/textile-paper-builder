import { useUser } from "@clerk/react";
import { registrationDisplayName } from "./registration-model";

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

export default function AdminProfilePage() {
  const { user, isLoaded } = useUser();
  if (!isLoaded) return <div className="admin-settings-panel" role="status">Loading your profile…</div>;
  if (!user) return <div className="admin-settings-panel">Sign in to view your profile.</div>;
  const metadata = user.unsafeMetadata;
  const saved = metadata.registrationProfile;
  const profile = saved && typeof saved === "object" ? saved as Record<string, unknown> : {};
  const fields = [
    ["Full name", registrationDisplayName(user)],
    ["Email address", user.primaryEmailAddress?.emailAddress],
    ["Company / Designer", text(metadata.company)],
    ["Phone number", text(profile.phone)],
    ["GST number", text(profile.gstNumber)],
    ["Billing address", text(profile.billingAddress)],
    ["City", text(profile.city)],
    ["State", text(profile.state)],
    ["Pincode", text(profile.pincode)],
    ["Country", text(profile.country)],
  ];
  return <div className="admin-settings-panel" data-testid="text-admin-profile">
    <h2>Registration details</h2>
    <dl className="admin-settings-fields">{fields.map(([label, value]) =>
      <div key={label}><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>)}</dl>
  </div>;
}

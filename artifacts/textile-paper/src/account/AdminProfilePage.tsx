import { useEffect, useRef, useState } from "react";
import { useUser } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetMainAccountQueryKey, getGetTeamIdentityQueryKey, type MainAccount, type TeamIdentity } from "@workspace/api-client-react";
import { PencilLine } from "lucide-react";
import AdminProfileForm from "./AdminProfileForm";
import { setSyncDraftOpen } from "../sync-drafts";
import { joinedBillingAddress, readAdminProfile, updatedAdminProfileMetadata, type ProfileDraft } from "./admin-profile-model";
import { registrationCountry, registrationDisplayName, registrationState } from "./registration-model";
import "./admin-profile.css";

export function AdminProfileCard({ profile, email, joined, onEdit }: {
  profile: ProfileDraft; email: string; joined: Date | null; onEdit: () => void;
}) {
  const account = [
    ["Name", profile.fullName], ["Email", email], ["Phone", profile.phone], ["Business", profile.company],
    ["Joined", joined ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(joined) : ""],
  ];
  const billing = [
    ["GST number", profile.gst], ["Address", joinedBillingAddress(profile)],
    ["City", profile.city], ["State", registrationState(profile)], ["Pincode", profile.pincode], ["Country", registrationCountry(profile)],
  ];
  const details = (rows: string[][]) => <dl className="admin-profile-list">{rows.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>,
  )}</dl>;
  return <div className="admin-profile-card" data-testid="text-admin-profile">
    <div className="admin-profile-heading">
      <span className="admin-profile-avatar" aria-hidden="true">{profile.fullName.trim().slice(0, 1).toUpperCase() || "U"}</span>
      <div><h2>My Profile</h2><p>Your account information</p></div>
    </div>
    {details(account)}
    <h3>Billing Details</h3>
    {details(billing)}
    <button className="admin-profile-primary" type="button" onClick={onEdit} data-testid="button-edit-profile"><PencilLine size={15} aria-hidden="true" /> Edit Profile</button>
  </div>;
}

export default function AdminProfilePage() {
  const { user, isLoaded } = useUser();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [hasSaved, setHasSaved] = useState(false);
  const editSnapshot = useRef("");
  useEffect(() => {
    setSyncDraftOpen("profile", editing);
    return () => setSyncDraftOpen("profile", false);
  }, [editing]);
  useEffect(() => {
    if (!user || editing) return;
    const refresh = () => { if (navigator.onLine) void user.reload().catch(() => undefined); };
    const timer = setInterval(refresh, 15000);
    window.addEventListener("online", refresh);
    return () => { clearInterval(timer); window.removeEventListener("online", refresh); };
  }, [user, editing]);
  if (!isLoaded) return <div className="admin-settings-panel" role="status">Loading your profile…</div>;
  if (!user) return <div className="admin-settings-panel">Sign in to view your profile.</div>;
  const profile = readAdminProfile(user);
  const email = user.primaryEmailAddress?.emailAddress ?? "";
  async function save(draft: ProfileDraft) {
    if (!user) throw new Error("Sign in again to save your profile.");
    const latest = await user.reload();
    if (editSnapshot.current && JSON.stringify(readAdminProfile(latest)) !== editSnapshot.current) {
      throw new Error("Your profile changed on another computer. Your form is still here. Cancel and reopen the latest profile before saving.");
    }
    const updated = await latest.update({ unsafeMetadata: updatedAdminProfileMetadata(latest.unsafeMetadata, draft) });
    const name = registrationDisplayName(updated);
    queryClient.setQueryData<MainAccount>(getGetMainAccountQueryKey(), current =>
      current?.id === updated.id ? { ...current, name } : current);
    queryClient.setQueryData<TeamIdentity>(getGetTeamIdentityQueryKey(), current =>
      current?.role === "admin" && current.id === updated.id ? { ...current, name } : current);
    setHasSaved(true);
    setEditing(false);
  }
  if (editing) return <AdminProfileForm initial={profile} email={email} onSave={save} onCancel={() => setEditing(false)} />;
  return <>
    {hasSaved && <p className="admin-profile-success" role="status" data-testid="status-profile-saved">Profile saved.</p>}
    <AdminProfileCard profile={profile} email={email} joined={user.createdAt} onEdit={() => { editSnapshot.current = JSON.stringify(profile); setHasSaved(false); setEditing(true); }} />
  </>;
}

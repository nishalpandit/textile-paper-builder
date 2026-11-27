import type { ReactNode } from "react";
import { useAuth } from "@clerk/react";
import { Redirect } from "wouter";
import { useGetTeamIdentity } from "@workspace/api-client-react";

// The installed online app starts at /sign-in. A persistent HTTP-only staff
// cookie must be verified there before asking for credentials again. Never
// restore from a stored password or use this path for the owner's Clerk login.
export default function StaffSessionResume({ children, enabled = true }: { children: ReactNode; enabled?: boolean }) {
  const { isLoaded, isSignedIn } = useAuth();
  const checkStaff = enabled && isLoaded && !isSignedIn;
  const account = useGetTeamIdentity({
    request: { cache: "no-store" },
    query: {
      enabled: checkStaff,
      retry: false,
      staleTime: 0,
      refetchOnMount: "always",
    },
  });

  if (!enabled || isSignedIn) return children;
  if (!isLoaded || (checkStaff && (!account.isFetchedAfterMount || account.isFetching))) {
    return <p role="status">Checking your saved staff sign-in…</p>;
  }
  // Only a fresh successful server response may restore access. An expired,
  // revoked or disabled session must show the normal sign-in form.
  if (account.isSuccess && account.data.role !== "admin") return <Redirect to="/workspace" />;
  return children;
}

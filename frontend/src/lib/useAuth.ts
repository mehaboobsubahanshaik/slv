"use client";

import { useSession } from "next-auth/react";

/** Session helper: who is signed in and what they may do. */
export function useAuth() {
  const { data, status } = useSession();
  const role = data?.user?.role ?? "customer";
  const token = data?.backendToken ?? null;
  return {
    status,
    loading: status === "loading",
    signedIn: status === "authenticated" && Boolean(token),
    user: data?.user ?? null,
    token,
    role,
    isAdmin: role === "admin",
    isStaff: role === "admin" || role === "staff",
  };
}

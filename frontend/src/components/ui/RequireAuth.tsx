"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/useAuth";
import { EmptyState, LoadingBlock } from "./States";

/**
 * Gate for pages that need a signed-in customer (or staff/admin). The backend
 * enforces the same rules on every request; this only decides what to show.
 */
export function RequireAuth({ children, role }: { children: ReactNode; role?: "staff" | "admin" }) {
  const { loading, signedIn, isAdmin, isStaff } = useAuth();
  const router = useRouter();
  if (loading) return <LoadingBlock label="Checking your sign-in…" />;
  if (!signedIn) {
    return (
      <EmptyState
        icon={Lock}
        title="Please sign in to continue"
        body="Sign in with your Google account to see this page."
        action={
          <button
            className="btn btn-gold"
            onClick={() => router.push(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`)}
          >
            Sign in
          </button>
        }
      />
    );
  }
  if ((role === "admin" && !isAdmin) || (role === "staff" && !isStaff)) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="You do not have access to this page"
        body="This area is for shop staff. If you think this is a mistake, contact the shop owner."
        action={
          <Link href="/" className="btn btn-outline">
            Back to home
          </Link>
        }
      />
    );
  }
  return <>{children}</>;
}

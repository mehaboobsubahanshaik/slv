"use client";

import { useEffect, type ReactNode } from "react";
import { SessionProvider, useSession } from "next-auth/react";
import { setAuthToken } from "@/lib/api";
import { useCart } from "@/lib/stores/cart";
import { useLists } from "@/lib/stores/lists";
import { Toaster } from "./Toaster";

/**
 * Hands the backend access token from the Auth.js session to the API client.
 * Done during render (not in an effect) so child effects that fetch on mount
 * already see the token.
 */
function AuthBridge({ children }: { children: ReactNode }) {
  const { data, status } = useSession();
  const token = data?.backendToken ?? null;
  setAuthToken(token);

  // Keep the cart and wishlist in step with the session: merge the guest cart
  // at sign-in, fall back to the browser cart at sign-out.
  useEffect(() => {
    useLists.getState().hydrateCompare();
    if (status === "loading") return;
    if (token) {
      void useCart.getState().syncAfterSignIn();
      void useLists.getState().loadWishlist();
    } else {
      useCart.getState().reset();
      useLists.getState().reset();
    }
  }, [status, token]);

  return <>{children}</>;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider refetchOnWindowFocus={false}>
      <AuthBridge>{children}</AuthBridge>
      <Toaster />
    </SessionProvider>
  );
}

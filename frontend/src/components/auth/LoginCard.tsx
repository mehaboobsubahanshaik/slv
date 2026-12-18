"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { LogoMark } from "@/components/brand/Logo";
import { Spinner } from "@/components/ui/States";
import { toast } from "@/lib/stores/toast";
import type { Store } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { useAuth } from "@/lib/useAuth";

const DEV_LOGIN = process.env.NEXT_PUBLIC_ENABLE_DEV_LOGIN === "true" && process.env.NODE_ENV !== "production";

/** Only same-site paths are accepted as a return address. */
function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/account";
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8L20 3.1A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
    </svg>
  );
}

export function LoginCard() {
  const params = useSearchParams();
  const router = useRouter();
  const next = safeNext(params.get("next"));
  const authError = params.get("error");
  const { signedIn, loading } = useAuth();
  const store = useApi<Store>("/api/store", { ttl: 300 });
  const [busy, setBusy] = useState<"google" | "dev" | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");

  useEffect(() => {
    if (signedIn) router.replace(next);
  }, [signedIn, next, router]);

  const googleReady = store.data?.google_login_enabled;
  const devReady = DEV_LOGIN && store.data?.dev_login_enabled;

  const google = async () => {
    setBusy("google");
    await signIn("google", { redirectTo: next });
  };

  const dev = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return toast.error("Enter a valid email address.");
    setBusy("dev");
    const res = await signIn("dev-login", { email: email.trim(), name: name.trim(), redirect: false });
    setBusy(null);
    if (res?.error) toast.error("Developer login failed. Use an ordinary address such as name@example.com, and check the backend is running with ALLOW_DEV_LOGIN=true.");
    else router.replace(next);
  };

  return (
    <div className="card mx-auto max-w-md p-6 text-center sm:p-8">
      <div className="mx-auto w-fit">
        <LogoMark size={64} />
      </div>
      <h1 className="mt-4 font-display text-2xl font-extrabold text-white">Sign in to SLV Mobiles</h1>
      <p className="mt-2 text-sm text-ink-300">Track orders and repairs, save a wishlist and check out faster. We only ask for your mobile number and address when you place an order.</p>

      {authError && (
        <p className="mt-4 rounded-xl border border-red-400/30 bg-red-500/8 p-3 text-sm text-red-200" role="alert">
          Sign-in did not complete. Please try again.
        </p>
      )}

      <div className="mt-6">
        {loading || store.loading ? (
          <div className="flex justify-center py-3">
            <Spinner />
          </div>
        ) : googleReady ? (
          <button onClick={google} disabled={busy !== null} className="btn btn-lg w-full bg-white text-ink-900 hover:bg-ivory">
            {busy === "google" ? <Spinner /> : <GoogleIcon />} Continue with Google
          </button>
        ) : (
          <p className="rounded-xl border border-gold-400/30 bg-gold-400/8 p-3 text-left text-sm text-gold-100/90">
            Google sign-in is not configured on this server yet. The site owner needs to add the Google OAuth client ID and secret (see the README).
          </p>
        )}
      </div>

      {devReady && (
        <form onSubmit={dev} className="mt-6 space-y-3 rounded-2xl border border-dashed border-leaf-400/40 p-4 text-left">
          <p className="text-xs font-bold uppercase tracking-widest text-leaf-300">Developer login — local testing only</p>
          <p className="text-xs text-ink-300">No password. Disabled automatically in production. An address listed in the backend&apos;s ADMIN_EMAILS signs in as admin.</p>
          <input className="field" type="email" placeholder="Email" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          <input className="field" placeholder="Name (optional)" aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          <button className="btn btn-leaf w-full" disabled={busy !== null}>
            {busy === "dev" ? "Signing in…" : "Sign in for testing"}
          </button>
        </form>
      )}

      <p className="mt-6 text-xs text-ink-400">
        By continuing you agree to our{" "}
        <Link href="/terms" className="text-gold-300 hover:text-gold-200">terms</Link> and{" "}
        <Link href="/privacy-policy" className="text-gold-300 hover:text-gold-200">privacy policy</Link>.
      </p>
    </div>
  );
}

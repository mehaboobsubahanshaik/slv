"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="container-page grid min-h-svh place-items-center pt-[var(--header-h)]">
      <div className="card max-w-md px-6 py-12 text-center">
        <h1 className="font-display text-2xl font-bold text-white">Something went wrong</h1>
        <p className="mt-2 text-sm text-ink-300">This page hit an unexpected problem. You can try again or go back to the home page.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <button onClick={reset} className="btn btn-gold">
            Try again
          </button>
          <Link href="/" className="btn btn-outline">
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}

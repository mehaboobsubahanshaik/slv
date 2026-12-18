"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { ApiError, api, buildUrl } from "./api";

type Query = Record<string, string | number | boolean | null | undefined>;

type Options = {
  query?: Query;
  /** wait for the visitor to be signed in before fetching */
  auth?: boolean;
  /** seconds a public response may be reused without refetching */
  ttl?: number;
  /** skip the request entirely */
  skip?: boolean;
};

const cache = new Map<string, { at: number; data: unknown }>();

export function invalidate(prefix?: string) {
  if (!prefix) return cache.clear();
  for (const key of cache.keys()) if (key.includes(prefix)) cache.delete(key);
}

type Result<T> = { key: string; data?: T; error?: ApiError };

/**
 * Small data hook for GET requests: loading / error / data, optional caching
 * for public catalogue data (a cached copy is shown at once and refreshed when
 * it is older than `ttl`), and a `reload` for after mutations.
 */
export function useApi<T>(path: string | null, opts: Options = {}) {
  const { status, data: session } = useSession();
  const token = session?.backendToken ?? null;
  const waitingForAuth = Boolean(opts.auth) && (status === "loading" || !token);
  const key = path && !opts.skip ? buildUrl(path, opts.query) : null;
  const ttl = opts.ttl ?? 0;

  const [result, setResult] = useState<Result<T> | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!key || waitingForAuth) return;
    const hit = ttl ? cache.get(key) : undefined;
    if (hit && Date.now() - hit.at < ttl * 1000) return; // still fresh: render reads it from the cache
    let alive = true;
    const ctrl = new AbortController();
    api<T>(key.replace(/^https?:\/\/[^/]+/, ""), { signal: ctrl.signal })
      .then((data) => {
        if (ttl) cache.set(key, { at: Date.now(), data });
        if (alive) setResult({ key, data });
      })
      .catch((err) => {
        if (!alive || err?.name === "AbortError") return;
        setResult({ key, error: err instanceof ApiError ? err : new ApiError(0, String(err?.message ?? err)) });
      });
    return () => {
      alive = false;
      ctrl.abort();
    };
    // token is included so a sign-in refetches protected data
  }, [key, waitingForAuth, ttl, tick, token]);

  const reload = useCallback(() => {
    if (key) cache.delete(key);
    setResult(null);
    setTick((t) => t + 1);
  }, [key]);

  const mutate = useCallback(
    (data: T) => {
      if (!key) return;
      if (ttl) cache.set(key, { at: Date.now(), data });
      setResult({ key, data });
    },
    [key, ttl],
  );

  const own = result && result.key === key ? result : null;
  const cached = key && ttl ? (cache.get(key)?.data as T | undefined) : undefined;
  const data = own?.data ?? (own?.error ? undefined : cached);
  const error = own?.error;
  const needsAuth = Boolean(opts.auth) && status !== "loading" && !token;
  return {
    data,
    error,
    loading: Boolean(key) && !needsAuth && data === undefined && !error,
    needsAuth,
    reload,
    mutate,
  };
}

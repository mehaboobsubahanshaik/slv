"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Search, ShieldAlert } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, Spinner } from "@/components/ui/States";
import { ApiError } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { toast } from "@/lib/stores/toast";
import { useAuth } from "@/lib/useAuth";

export type Schemas = components["schemas"];

/**
 * Request-body type. The generated types mark fields that have a server-side
 * default as required; when sending, only the keys named in `Req` must be present.
 */
export type Body<K extends keyof Schemas, Req extends keyof Schemas[K] = never> = Partial<Schemas[K]> & Pick<Schemas[K], Req>;

export const errMsg = (err: unknown, fallback = "Something went wrong. Please try again.") =>
  err instanceof ApiError ? err.message : fallback;

/**
 * Runs a mutation with a busy flag and toasts. Resolves to the result, or
 * `undefined` when the request failed (the backend's message is shown).
 */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <T,>(fn: () => Promise<T>, success?: string | ((result: T) => string)): Promise<T | undefined> => {
      setBusy(true);
      try {
        const result = await fn();
        if (success) toast.success(typeof success === "function" ? success(result) : success);
        return result;
      } catch (err) {
        toast.error(errMsg(err));
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [],
  );
  return { busy, run };
}

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel = "Confirm",
  danger = false,
  busy = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="space-y-3 text-sm leading-relaxed text-ink-200">{children}</div>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button className="btn btn-ghost" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button className={`btn ${danger ? "btn-danger" : "btn-gold"}`} onClick={onConfirm} disabled={busy}>
          {busy && <Spinner className="size-4" />}
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

/** Some admin pages are for the shop owner only (the backend enforces this too). */
export function AdminOnly({ children }: { children: ReactNode }) {
  const { isAdmin, loading } = useAuth();
  if (loading) return null;
  if (!isAdmin) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="This page is for the shop admin"
        body="Staff accounts can manage orders, repairs, reviews and enquiries. Ask the shop owner if you need wider access."
      />
    );
  }
  return <>{children}</>;
}

/* ----------------------------------------------------------------- tables */
export function Table({ children, minWidth = 640 }: { children: ReactNode; minWidth?: number }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm" style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}
export function Th({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return (
    <th scope="col" className={`whitespace-nowrap border-b border-white/8 px-3 py-2.5 text-[0.7rem] font-semibold uppercase tracking-wider text-ink-300 ${className}`}>
      {children}
    </th>
  );
}
export function Td({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return <td className={`border-b border-white/5 px-3 py-2.5 align-middle ${className}`}>{children}</td>;
}
export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="card space-y-3 p-4" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex gap-3">
          {Array.from({ length: cols }, (_, c) => (
            <div key={c} className="skeleton h-5 flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- filters */
export function SearchBox({
  value,
  onChange,
  placeholder = "Search…",
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  const [emitted, setEmitted] = useState(value);
  // the filter was changed from outside (e.g. cleared): show that value. Our own debounced
  // echo is ignored so it never overwrites what is still being typed.
  if (seen !== value) {
    setSeen(value);
    if (value !== emitted) setText(value);
  }
  useEffect(() => {
    const next = text.trim();
    if (next === value) return;
    const t = window.setTimeout(() => {
      setEmitted(next);
      onChange(next);
    }, 350);
    return () => window.clearTimeout(t);
  }, [text, value, onChange]);
  return (
    <label className={`relative block ${className}`}>
      <span className="sr-only">{placeholder}</span>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
      <input
        type="search"
        className="field pl-9"
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </label>
  );
}

export function ChipTabs<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={`chip shrink-0 ${o.value === value ? "chip-active" : ""}`}
        >
          {o.label}
          {typeof o.count === "number" && <span className="opacity-70">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className={`flex items-start gap-3 ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className="relative mt-0.5 h-6 w-11 shrink-0 rounded-full border border-white/12 bg-white/8 transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-[1.125rem] after:rounded-full after:bg-ink-200 after:transition-transform peer-checked:border-leaf-400/60 peer-checked:bg-leaf-500/40 peer-checked:after:translate-x-5 peer-checked:after:bg-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold-400"
      />
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-white">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-ink-300">{hint}</span>}
      </span>
    </label>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "bad" | "good"; children: ReactNode }) {
  const cls = {
    info: "border-sky-400/30 bg-sky-500/8 text-sky-100",
    warn: "border-gold-400/40 bg-gold-400/10 text-gold-100",
    bad: "border-red-400/35 bg-red-500/10 text-red-100",
    good: "border-leaf-400/35 bg-leaf-500/10 text-leaf-100",
  }[tone];
  return <div className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${cls}`}>{children}</div>;
}

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.7rem] font-semibold uppercase tracking-wider text-ink-400">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-ivory">{children}</dd>
    </div>
  );
}

/* ---------------------------------------------------------------- helpers */
/** "" → null, otherwise a finite number or NaN (so callers can reject it). */
export function parseNumber(value: string): number | null {
  const v = value.trim();
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** ISO timestamp → value for <input type="datetime-local"> in the viewer's timezone. */
export function toLocalInput(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export const blankToNull = (v: string) => (v.trim() ? v.trim() : null);

/** Render an arbitrary JSON-ish value from the API as readable text. */
export function plain(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(plain).join(", ");
  return Object.entries(value as Record<string, unknown>)
    .map(([k, v]) => `${k}: ${plain(v)}`)
    .join("; ");
}

/** Address snapshot stored with an order or repair (a plain object from the API). */
export function AddressBlock({ address }: { address?: Record<string, unknown> | null }) {
  if (!address) return <span className="text-ink-400">—</span>;
  const s = (k: string) => (typeof address[k] === "string" && address[k] ? (address[k] as string) : null);
  const lines = [
    s("recipient_name"),
    [s("line1"), s("line2")].filter(Boolean).join(", "),
    s("landmark") ? `Landmark: ${s("landmark")}` : null,
    [s("city"), s("state"), s("pincode")].filter(Boolean).join(", "),
  ].filter(Boolean);
  const phone = s("phone");
  return (
    <address className="not-italic text-sm leading-relaxed text-ivory">
      {lines.map((l, i) => (
        <span key={i} className="block">
          {l}
        </span>
      ))}
      {phone && (
        <a href={`tel:${phone}`} className="mt-1 inline-block text-gold-200 hover:underline">
          {phone}
        </a>
      )}
    </address>
  );
}

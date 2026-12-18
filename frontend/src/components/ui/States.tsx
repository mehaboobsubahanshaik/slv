"use client";

import type { ReactNode } from "react";
import { AlertTriangle, Loader2, type LucideIcon } from "lucide-react";

export function Spinner({ className = "size-5" }: { className?: string }) {
  return <Loader2 className={`animate-spin text-gold-300 ${className}`} aria-hidden />;
}

export function LoadingBlock({ label = "Loading…", className = "" }: { label?: string; className?: string }) {
  return (
    <div className={`flex min-h-40 flex-col items-center justify-center gap-3 text-sm text-ink-300 ${className}`} role="status">
      <Spinner className="size-7" />
      {label}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      {Icon && (
        <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-gold-400/10 text-gold-300">
          <Icon className="size-7" strokeWidth={1.5} />
        </span>
      )}
      <p className="font-display text-lg font-bold text-white">{title}</p>
      {body && <p className="mt-2 max-w-md text-sm text-ink-300">{body}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: { message: string; status?: number } | string; retry?: () => void }) {
  const message = typeof error === "string" ? error : error.message;
  const offline = typeof error !== "string" && error.status === 0;
  return (
    <div className="rounded-2xl border border-red-400/30 bg-red-500/8 p-5 text-sm" role="alert">
      <p className="flex items-center gap-2 font-semibold text-red-200">
        <AlertTriangle className="size-4" /> {offline ? "Could not reach the shop server" : "Something went wrong"}
      </p>
      <p className="mt-1.5 text-red-100/80">{offline ? "Please check your connection and try again." : message}</p>
      {retry && (
        <button onClick={retry} className="btn btn-outline btn-sm mt-4">
          Try again
        </button>
      )}
    </div>
  );
}

const TONES: Record<string, string> = {
  good: "border-leaf-400/40 bg-leaf-500/12 text-leaf-200",
  warn: "border-gold-400/45 bg-gold-400/12 text-gold-200",
  bad: "border-red-400/40 bg-red-500/12 text-red-200",
  info: "border-sky-400/35 bg-sky-500/10 text-sky-200",
  idle: "border-white/12 bg-white/5 text-ink-300",
};

const STATUS_TONE: Record<string, keyof typeof TONES> = {
  // orders / payments
  confirmed: "good", paid: "good", delivered: "good", completed: "good", ready_for_pickup: "good", success: "good",
  placed: "info", processing: "info", packed: "info", dispatched: "info", out_for_delivery: "info", shipped: "info",
  pending: "warn", pending_payment: "warn", created: "warn", cod_pending: "warn", awaiting_payment: "warn",
  cancelled: "bad", failed: "bad", refunded: "idle", partially_refunded: "idle", expired: "idle",
  // repairs
  booking_received: "warn", device_received: "info", diagnosis_in_progress: "info", estimate_shared: "warn",
  customer_approval_pending: "warn", repair_in_progress: "info", repair_completed: "good",
  approved: "good", rejected: "bad",
  // catalogue
  discovered: "info", awaiting_verification: "warn", available: "good", out_of_stock: "bad", hidden: "idle",
  discontinued: "idle", draft: "idle", on_hold: "warn", coming_soon: "info",
  // generic
  active: "good", inactive: "idle", open: "warn", closed: "idle", resolved: "good", new: "warn", in_progress: "info",
};

export function StatusBadge({ status, label }: { status?: string | null; label?: string }) {
  const key = (status ?? "").toLowerCase();
  const tone = TONES[STATUS_TONE[key] ?? "idle"];
  const text = label ?? (key ? key.replace(/[_-]+/g, " ") : "—");
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${tone}`}>
      {text}
    </span>
  );
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav className="mt-8 flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
      <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <span className="text-ink-300">
        Page <b className="text-white">{page}</b> of {pages}
      </span>
      <button className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </nav>
  );
}

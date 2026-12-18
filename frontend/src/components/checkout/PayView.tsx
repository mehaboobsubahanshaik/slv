"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { RequireAuth } from "@/components/ui/RequireAuth";
import { EmptyState, ErrorState, LoadingBlock, Spinner, StatusBadge } from "@/components/ui/States";
import { ApiError, api } from "@/lib/api";
import { money } from "@/lib/format";
import { SITE, telHref } from "@/lib/site";
import type { Order, PaymentCreate, Schemas } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayInstance = { open: () => void; on: (event: string, cb: (r: { error?: { description?: string } }) => void) => void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

function loadGateway() {
  return new Promise<boolean>((resolve) => {
    if (window.Razorpay) return resolve(true);
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`);
    const el = existing ?? document.createElement("script");
    el.addEventListener("load", () => resolve(true));
    el.addEventListener("error", () => resolve(false));
    if (!existing) {
      el.src = SCRIPT;
      el.async = true;
      document.body.appendChild(el);
    }
  });
}

function Inner() {
  const params = useSearchParams();
  const router = useRouter();
  const number = params.get("order");
  const order = useApi<Order>(number ? `/api/orders/${encodeURIComponent(number)}` : null, { auth: true });
  const [state, setState] = useState<"idle" | "opening" | "verifying">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const started = useRef(false);

  const pay = useCallback(async () => {
    if (!number) return;
    setState("opening");
    setMessage(null);
    try {
      const p = await api<PaymentCreate>("/api/payments/create", { body: { order_number: number } });
      if (!(await loadGateway()) || !window.Razorpay) {
        setMessage("The payment window could not be loaded. Check your connection and try again.");
        setState("idle");
        return;
      }
      const rz = new window.Razorpay({
        key: p.key_id,
        order_id: p.gateway_order_id,
        amount: p.amount,
        currency: p.currency,
        name: p.name,
        description: p.description,
        prefill: p.prefill,
        theme: { color: "#c99a36" },
        modal: { ondismiss: () => setState("idle") },
        handler: async (r: RazorpayResponse) => {
          setState("verifying");
          try {
            // the shop's server checks the gateway signature; the browser's word alone is never trusted
            await api<Schemas["PaymentVerifyOut"]>("/api/payments/verify", { body: r });
            router.replace(`/order-success?order=${encodeURIComponent(number)}`);
          } catch (err) {
            setMessage(
              err instanceof ApiError
                ? err.message
                : "We could not confirm the payment yet. If money was deducted, it will be matched automatically — please do not pay again.",
            );
            setState("idle");
            order.reload();
          }
        },
      });
      rz.on("payment.failed", (r) => {
        setMessage(r.error?.description ?? "The payment did not go through. You have not been charged for this attempt.");
        setState("idle");
      });
      rz.open();
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Could not start the payment. Please try again.");
      setState("idle");
    }
  }, [number, order, router]);

  const o = order.data;
  const payable = Boolean(o && o.payment_method === "online" && o.payment_status !== "paid" && o.status === "pending_payment");

  // open the payment window once, automatically, when arriving from checkout
  useEffect(() => {
    if (payable && !started.current) {
      started.current = true;
      void pay();
    }
  }, [payable, pay]);

  if (!number) {
    return <EmptyState title="No order selected" body="Open this page from your order to pay for it." action={<Link href="/account/orders" className="btn btn-gold">My orders</Link>} />;
  }
  if (order.loading) return <LoadingBlock label="Loading your order…" />;
  if (order.error || !o) return <ErrorState error={order.error ?? "Order not found"} retry={order.reload} />;

  return (
    <div className="card mx-auto max-w-lg p-6 text-center sm:p-8">
      <ShieldCheck className="mx-auto size-12 text-gold-300" strokeWidth={1.4} />
      <h1 className="mt-4 font-display text-2xl font-extrabold text-white">Pay for order {o.order_number}</h1>
      <p className="mt-2 text-3xl font-bold text-white">{money(o.total)}</p>
      <p className="mt-2 flex items-center justify-center gap-2 text-sm text-ink-300">
        Payment <StatusBadge status={o.payment_status} />
      </p>

      {message && (
        <p className="mt-5 rounded-xl border border-gold-400/35 bg-gold-400/8 p-3 text-left text-sm text-gold-100" role="alert">
          {message}
        </p>
      )}

      {o.payment_status === "paid" ? (
        <Link href={`/order-success?order=${encodeURIComponent(o.order_number)}`} className="btn btn-gold btn-lg mt-6 w-full">
          View confirmation
        </Link>
      ) : payable ? (
        <button onClick={pay} disabled={state !== "idle"} className="btn btn-gold btn-lg mt-6 w-full">
          {state !== "idle" && <Spinner />}
          {state === "verifying" ? "Confirming payment…" : state === "opening" ? "Opening secure payment…" : "Pay now"}
        </button>
      ) : (
        <p className="mt-6 text-sm text-ink-300">
          This order is <b className="text-white">{o.status.replace(/_/g, " ")}</b> and cannot be paid online.
        </p>
      )}

      <p className="mt-4 text-xs text-ink-400">
        Payments are handled by the payment gateway. This site never sees or stores your card or UPI details.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Link href={`/account/orders/${encodeURIComponent(o.order_number)}`} className="btn btn-ghost btn-sm">
          View order
        </Link>
        <a href={telHref(SITE.phones[0])} className="btn btn-ghost btn-sm">
          Call the shop
        </a>
      </div>
    </div>
  );
}

export function PayView() {
  return (
    <RequireAuth>
      <Inner />
    </RequireAuth>
  );
}

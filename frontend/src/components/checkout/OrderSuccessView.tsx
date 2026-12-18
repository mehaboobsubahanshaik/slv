"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Clock } from "lucide-react";
import { RequireAuth } from "@/components/ui/RequireAuth";
import { EmptyState, ErrorState, LoadingBlock, StatusBadge } from "@/components/ui/States";
import { money } from "@/lib/format";
import { SITE, addressLine, telHref } from "@/lib/site";
import type { Order } from "@/lib/types";
import { useApi } from "@/lib/useApi";

function Inner() {
  const number = useSearchParams().get("order");
  const { data: o, error, loading, reload } = useApi<Order>(number ? `/api/orders/${encodeURIComponent(number)}` : null, { auth: true });

  if (!number) return <EmptyState title="No order selected" action={<Link href="/account/orders" className="btn btn-gold">My orders</Link>} />;
  if (loading) return <LoadingBlock label="Loading your order…" />;
  if (error || !o) return <ErrorState error={error ?? "Order not found"} retry={reload} />;

  const paid = o.payment_status === "paid";
  const awaitingOnline = o.payment_method === "online" && !paid;
  const cancelled = o.status === "cancelled";

  return (
    <div className="card mx-auto max-w-xl p-6 text-center sm:p-8">
      {awaitingOnline || cancelled ? (
        <Clock className="mx-auto size-14 text-gold-300" strokeWidth={1.3} />
      ) : (
        <CheckCircle2 className="mx-auto size-14 text-leaf-400" strokeWidth={1.3} />
      )}
      <h1 className="mt-4 font-display text-2xl font-extrabold text-white sm:text-3xl">
        {cancelled ? "This order was cancelled" : awaitingOnline ? "Order created — payment pending" : "Thank you — your order is placed"}
      </h1>
      <p className="mt-2 text-sm text-ink-300">
        Order number <b className="text-white">{o.order_number}</b>
      </p>

      <dl className="mt-6 grid grid-cols-2 gap-3 text-left text-sm">
        <div className="rounded-xl border border-white/8 p-3">
          <dt className="text-xs text-ink-400">Order status</dt>
          <dd className="mt-1"><StatusBadge status={o.status} /></dd>
        </div>
        <div className="rounded-xl border border-white/8 p-3">
          <dt className="text-xs text-ink-400">Payment</dt>
          <dd className="mt-1 flex flex-wrap items-center gap-1.5">
            <StatusBadge status={o.payment_status} />
            <span className="text-xs text-ink-300">{o.payment_method === "online" ? "Online" : o.fulfilment === "delivery" ? "Pay on delivery" : "Pay at store"}</span>
          </dd>
        </div>
        <div className="rounded-xl border border-white/8 p-3">
          <dt className="text-xs text-ink-400">Total</dt>
          <dd className="mt-1 font-display text-lg font-bold text-white">{money(o.total)}</dd>
        </div>
        <div className="rounded-xl border border-white/8 p-3">
          <dt className="text-xs text-ink-400">{o.fulfilment === "delivery" ? "Delivery" : "Pickup"}</dt>
          <dd className="mt-1 text-xs text-ivory">{o.fulfilment === "delivery" ? `Charge ${money(o.delivery_charge)}` : addressLine}</dd>
        </div>
      </dl>

      <p className="mt-5 text-sm text-ink-300">
        {cancelled
          ? "Nothing further is needed. If you paid for this order, contact the shop about the refund."
          : awaitingOnline
            ? "Your items are reserved for a short time. Complete the payment to confirm the order."
            : o.fulfilment === "delivery"
              ? "The shop will confirm your order and contact you about delivery."
              : "The shop will confirm your order and let you know when it is ready to collect."}
      </p>

      <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
        {awaitingOnline && !cancelled ? (
          <Link href={`/checkout/pay?order=${encodeURIComponent(o.order_number)}`} className="btn btn-gold">
            Pay now
          </Link>
        ) : (
          <Link href={`/account/orders/${encodeURIComponent(o.order_number)}`} className="btn btn-gold">
            Track this order
          </Link>
        )}
        <Link href="/products" className="btn btn-outline">
          Continue shopping
        </Link>
      </div>
      <a href={telHref(SITE.phones[0])} className="mt-4 inline-block text-xs font-semibold uppercase tracking-widest text-gold-300 hover:text-gold-200">
        Questions? Call {SITE.phones[0]}
      </a>
    </div>
  );
}

export function OrderSuccessView() {
  return (
    <RequireAuth>
      <Inner />
    </RequireAuth>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CreditCard, MapPin, PackageX, Store as StoreIcon, Truck } from "lucide-react";
import {
  AddressBlock,
  DELIVERY_STATUS_LABEL,
  FULFILMENT_LABEL,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  ProgressSteps,
  StatusPill,
  orderSteps,
  paymentMethodLabel,
} from "@/components/support/status";
import { Modal } from "@/components/ui/Modal";
import { Section } from "@/components/ui/Page";
import { EmptyState, ErrorState, LoadingBlock, Spinner } from "@/components/ui/States";
import { ApiError, api, mediaUrl } from "@/lib/api";
import { dateTime, humanize, money } from "@/lib/format";
import { SITE, addressLine, telHref } from "@/lib/site";
import { toast } from "@/lib/stores/toast";
import type { Order } from "@/lib/types";
import { useApi } from "@/lib/useApi";

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 ${strong ? "border-t border-white/8 pt-3 text-base" : "text-sm"}`}>
      <dt className={strong ? "font-semibold text-white" : "text-ink-300"}>{label}</dt>
      <dd className={strong ? "font-display text-lg font-bold text-white" : "text-ivory"}>{value}</dd>
    </div>
  );
}

export function OrderDetail() {
  const { key } = useParams<{ key: string }>();
  const { data: order, error, loading, reload, mutate } = useApi<Order>(`/api/orders/${encodeURIComponent(key)}`, { auth: true });
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const back = (
    <Link href="/account/orders" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-gold-300 hover:text-gold-200">
      <ArrowLeft className="size-4" /> All orders
    </Link>
  );

  if (loading) return <LoadingBlock label="Loading your order…" />;
  if (error) {
    return (
      <>
        {back}
        {error.status === 404 ? (
          <EmptyState
            icon={PackageX}
            title="Order not found"
            body="This order does not exist, or it belongs to a different account."
            action={
              <Link href="/account/orders" className="btn btn-outline">
                Back to your orders
              </Link>
            }
          />
        ) : (
          <ErrorState error={error} retry={reload} />
        )}
      </>
    );
  }
  if (!order) return null;

  const progress = orderSteps(order.status, order.fulfilment);
  const pickup = order.fulfilment === "store_pickup";
  const canPayNow =
    order.payment_method === "online" &&
    order.status === "pending_payment" &&
    (order.payment_status === "pending" || order.payment_status === "failed");
  const paidOnline = order.payments.some((p) => p.method === "online" && p.status === "paid");

  const cancel = async () => {
    setCancelling(true);
    try {
      const updated = await api<Order>(`/api/orders/${order.order_number}/cancel`, {
        body: { reason: reason.trim() || null },
      });
      mutate(updated);
      setCancelOpen(false);
      setReason("");
      toast.success("Order cancelled");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not cancel this order.");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <>
      {back}
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow">Order</p>
          <h1 className="mt-1 break-all font-display text-2xl font-extrabold text-white sm:text-3xl">{order.order_number}</h1>
          <p className="mt-1.5 text-sm text-ink-300">Placed on {dateTime(order.placed_at ?? order.created_at)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <StatusPill status={order.status} label={ORDER_STATUS_LABEL[order.status]} />
            <StatusPill status={order.payment_status} label={PAYMENT_STATUS_LABEL[order.payment_status]} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canPayNow && (
            <Link href={`/checkout/pay?order=${encodeURIComponent(order.order_number)}`} className="btn btn-gold">
              <CreditCard className="size-4" /> Pay now
            </Link>
          )}
          {order.can_cancel && (
            <button className="btn btn-danger" onClick={() => setCancelOpen(true)}>
              Cancel order
            </button>
          )}
        </div>
      </header>

      {canPayNow && (
        <p className="mb-5 rounded-2xl border border-gold-400/40 bg-gold-400/10 p-4 text-sm text-gold-100" role="status">
          This order is waiting for payment. It is confirmed only after the payment succeeds; unpaid orders are released
          automatically after a while.
        </p>
      )}
      {order.status === "cancelled" && (
        <p className="mb-5 rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-100" role="status">
          This order was cancelled{order.cancelled_at ? ` on ${dateTime(order.cancelled_at)}` : ""}.
          {order.cancel_reason ? ` Reason: ${order.cancel_reason}.` : ""}
          {paidOnline ? " The shop will refund the amount you paid online." : ""}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <Section title={`Items (${order.item_count})`}>
            <ul className="divide-y divide-white/8">
              {order.items.map((it) => {
                const img = mediaUrl(it.image_url);
                const name = (
                  <span className="text-sm font-semibold text-white">
                    {it.product_name}
                    {it.combo_id ? <span className="ml-2 text-xs font-semibold text-leaf-300">Combo</span> : null}
                  </span>
                );
                return (
                  <li key={it.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-ink-850">
                      {img ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={img} alt="" loading="lazy" className="size-full object-contain" />
                      ) : (
                        <span className="text-[0.6rem] uppercase tracking-widest text-ink-400">No photo</span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      {it.product_slug ? (
                        <Link href={`/products/${it.product_slug}`} className="hover:text-gold-200">
                          {name}
                        </Link>
                      ) : (
                        name
                      )}
                      {it.variant_label && <span className="mt-0.5 block text-xs text-ink-300">{it.variant_label}</span>}
                      <span className="mt-0.5 block text-xs text-ink-400">
                        {it.quantity} × {money(it.unit_price)}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-white">{money(it.line_total)}</span>
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section title={pickup ? "Pickup" : "Delivery"}>
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gold-400/10 text-gold-300">
                {pickup ? <StoreIcon className="size-5" /> : <Truck className="size-5" />}
              </span>
              <div className="min-w-0 text-sm">
                <p className="font-semibold text-white">{FULFILMENT_LABEL[order.fulfilment] ?? humanize(order.fulfilment)}</p>
                {pickup ? (
                  <>
                    <p className="mt-1 text-ink-300">
                      {SITE.legalName}, {addressLine}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a href={SITE.mapsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
                        <MapPin className="size-4" /> Open in Google Maps
                      </a>
                      <a href={telHref(SITE.phones[0])} className="btn btn-ghost btn-sm">
                        Call the shop
                      </a>
                    </div>
                  </>
                ) : (
                  <AddressBlock address={order.address} className="mt-1" />
                )}
              </div>
            </div>
            {!pickup && order.delivery && (
              <dl className="mt-4 grid gap-x-6 gap-y-2 border-t border-white/8 pt-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-ink-400">Delivery status</dt>
                  <dd className="text-ivory">{DELIVERY_STATUS_LABEL[order.delivery.status] ?? humanize(order.delivery.status)}</dd>
                </div>
                {order.delivery.distance_km != null && (
                  <div>
                    <dt className="text-ink-400">Road distance from the shop</dt>
                    <dd className="text-ivory">{order.delivery.distance_km.toFixed(1)} km</dd>
                  </div>
                )}
                {order.delivery.assigned_to && (
                  <div>
                    <dt className="text-ink-400">Delivered by</dt>
                    <dd className="text-ivory">
                      {order.delivery.assigned_to}
                      {order.delivery.assigned_phone ? (
                        <>
                          {" · "}
                          <a className="text-gold-300 hover:text-gold-200" href={telHref(order.delivery.assigned_phone)}>
                            {order.delivery.assigned_phone}
                          </a>
                        </>
                      ) : null}
                    </dd>
                  </div>
                )}
                {order.delivery.dispatched_at && (
                  <div>
                    <dt className="text-ink-400">Dispatched</dt>
                    <dd className="text-ivory">{dateTime(order.delivery.dispatched_at)}</dd>
                  </div>
                )}
                {order.delivery.delivered_at && (
                  <div>
                    <dt className="text-ink-400">Delivered</dt>
                    <dd className="text-ivory">{dateTime(order.delivery.delivered_at)}</dd>
                  </div>
                )}
                {order.delivery.tracking_note && (
                  <div className="sm:col-span-2">
                    <dt className="text-ink-400">Note from the shop</dt>
                    <dd className="whitespace-pre-line text-ivory">{order.delivery.tracking_note}</dd>
                  </div>
                )}
              </dl>
            )}
          </Section>

          <Section title="Payment">
            <p className="text-sm text-ivory">
              {order.payment_method === "online" ? "Online payment" : paymentMethodLabel(order.payment_method, order.fulfilment)}
              {" — "}
              <span className="text-ink-300">{PAYMENT_STATUS_LABEL[order.payment_status] ?? humanize(order.payment_status)}</span>
            </p>
            {order.payments.length > 0 && (
              <ul className="mt-3 space-y-2">
                {order.payments.map((p) => (
                  <li key={p.id} className="rounded-xl border border-white/8 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-white">{money(p.amount)}</span>
                      <StatusPill status={p.status} label={PAYMENT_STATUS_LABEL[p.status]} />
                    </div>
                    <p className="mt-1 text-xs text-ink-300">
                      {p.method === "online" ? "Online" : "Cash / pay in person"}
                      {p.gateway_method ? ` · ${humanize(p.gateway_method)}` : ""}
                      {p.paid_at ? ` · paid ${dateTime(p.paid_at)}` : ` · started ${dateTime(p.created_at)}`}
                    </p>
                    {p.gateway_payment_id && <p className="mt-0.5 break-all text-xs text-ink-400">Payment reference: {p.gateway_payment_id}</p>}
                    {p.status === "failed" && p.failure_reason && <p className="mt-0.5 text-xs text-red-300">{p.failure_reason}</p>}
                  </li>
                ))}
              </ul>
            )}
            {order.refunds.length > 0 && (
              <div className="mt-4">
                <p className="label">Refunds</p>
                <ul className="space-y-2">
                  {order.refunds.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/8 p-3 text-sm">
                      <span>
                        <span className="font-semibold text-white">{money(r.amount)}</span>
                        <span className="ml-2 text-xs text-ink-300">{dateTime(r.created_at)}</span>
                        {r.reason && <span className="block text-xs text-ink-400">{r.reason}</span>}
                      </span>
                      <StatusPill status={r.status} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Section>

          {order.notes && (
            <Section title="Your note to the shop">
              <p className="whitespace-pre-line text-sm text-ink-300">{order.notes}</p>
            </Section>
          )}
        </div>

        <div className="space-y-6">
          <Section title="Status">
            <ProgressSteps steps={progress.steps} current={progress.current} stopped={progress.stopped} />
          </Section>
          <Section title="Summary">
            <dl className="space-y-2.5">
              <Row label="Items" value={money(order.subtotal)} />
              {order.combo_discount > 0 && <Row label="Combo savings" value={`− ${money(order.combo_discount)}`} />}
              {order.coupon_discount > 0 && (
                <Row label={order.coupon_code ? `Coupon ${order.coupon_code}` : "Coupon"} value={`− ${money(order.coupon_discount)}`} />
              )}
              {!pickup && (
                <Row
                  label={order.delivery_distance_km != null ? `Delivery (${order.delivery_distance_km.toFixed(1)} km)` : "Delivery"}
                  value={order.delivery_charge > 0 ? money(order.delivery_charge) : "Free"}
                />
              )}
              <Row label="Total" value={money(order.total)} strong />
            </dl>
          </Section>
          <p className="text-xs text-ink-400">
            Need help with this order? Call the shop on{" "}
            <a className="text-gold-300 hover:text-gold-200" href={telHref(SITE.phones[0])}>
              {SITE.phones[0]}
            </a>{" "}
            and quote the order number.
          </p>
        </div>
      </div>

      <Modal open={cancelOpen} onClose={() => !cancelling && setCancelOpen(false)} title="Cancel this order?">
        <p className="text-sm text-ink-300">
          Order <b className="text-white">{order.order_number}</b> will be cancelled and its items released back to stock.
          {paidOnline ? " You paid online — the shop will arrange the refund." : ""} This cannot be undone.
        </p>
        <label className="label mt-4" htmlFor="cancel-reason">
          Reason (optional)
        </label>
        <textarea
          id="cancel-reason"
          className="field min-h-24"
          maxLength={300}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Tell the shop why you are cancelling"
        />
        <div className="mt-5 flex flex-wrap gap-2">
          <button className="btn btn-danger" onClick={cancel} disabled={cancelling}>
            {cancelling && <Spinner className="size-4" />} Cancel order
          </button>
          <button className="btn btn-ghost" onClick={() => setCancelOpen(false)} disabled={cancelling}>
            Keep order
          </button>
        </div>
      </Modal>
    </>
  );
}

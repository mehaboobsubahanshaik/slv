"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CircleCheck, Truck } from "lucide-react";
import { ProductImage } from "@/components/shop/ProductImage";
import { Field } from "@/components/ui/Field";
import { Section } from "@/components/ui/Page";
import { ErrorState, LoadingBlock, StatusBadge } from "@/components/ui/States";
import { api } from "@/lib/api";
import { dateTime, humanize, money } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { AdminHeader } from "../AdminShell";
import { AddressBlock, ConfirmDialog, KeyValue, Notice, Toggle, blankToNull, parseNumber, useAction, type Schemas } from "../shared";
import { DELIVERY_STATUSES, ORDER_LABELS, fulfilmentLabel, nextStatuses, paymentMethodLabel } from "./constants";

type Order = Schemas["OrderOut"];

/* ------------------------------------------------------------ status update */
function StatusForm({ order, onSaved }: { order: Order; onSaved: (o: Order) => void }) {
  const options = nextStatuses(order);
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const { busy, run } = useAction();

  const save = async () => {
    const updated = await run(
      () => api<Order>(`/api/admin/orders/${order.order_number}/status`, { method: "PUT", body: { status, note: blankToNull(note) } }),
      (o) => `Order is now “${ORDER_LABELS[o.status] ?? o.status}”`,
    );
    setConfirmCancel(false);
    if (updated) {
      setStatus("");
      setNote("");
      onSaved(updated);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!status) return;
    if (status === "cancelled") setConfirmCancel(true);
    else void save();
  };

  if (options.length === 0) {
    return <p className="text-sm text-ink-300">This order is {ORDER_LABELS[order.status]?.toLowerCase() ?? order.status} and can no longer be updated.</p>;
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      {order.status === "pending_payment" && (
        <Notice tone="warn">
          The customer has not completed the online payment. Mark it as placed only if you have confirmed the payment yourself; otherwise it
          expires automatically.
        </Notice>
      )}
      <Field label="Move order to" htmlFor="order-status" required>
        <select id="order-status" className="field" value={status} onChange={(e) => setStatus(e.target.value)} required>
          <option value="">Choose a status…</option>
          {options.map((s) => (
            <option key={s} value={s}>
              {ORDER_LABELS[s] ?? s}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Note for the customer" htmlFor="order-note" hint="Optional. Included in the customer’s notification (and used as the reason when cancelling).">
        <textarea id="order-note" className="field min-h-20" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </Field>
      <button className={`btn ${status === "cancelled" ? "btn-danger" : "btn-gold"}`} disabled={!status || busy}>
        Update status
      </button>
      <ConfirmDialog
        open={confirmCancel}
        title={`Cancel order ${order.order_number}?`}
        confirmLabel="Yes, cancel the order"
        danger
        busy={busy}
        onConfirm={save}
        onClose={() => setConfirmCancel(false)}
      >
        <p>The order will be cancelled, its items go back into stock and the customer is notified.</p>
        {order.payment_status === "paid" && (
          <p className="font-semibold text-gold-200">This order is already paid — cancelling does not send the money back. Use “Refund” afterwards.</p>
        )}
        <p>A cancelled order cannot be reopened.</p>
      </ConfirmDialog>
    </form>
  );
}

/* ---------------------------------------------------------------- delivery */
function DeliveryForm({ order, onSaved }: { order: Order; onSaved: (o: Order) => void }) {
  const d = order.delivery;
  const [assignedTo, setAssignedTo] = useState(d?.assigned_to ?? "");
  const [phone, setPhone] = useState(d?.assigned_phone ?? "");
  const [status, setStatus] = useState("");
  const [note, setNote] = useState(d?.tracking_note ?? "");
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();
  const locked = ["cancelled", "refunded", "pending_payment"].includes(order.status);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const digits = phone.replace(/\D/g, "");
    if (phone.trim() && digits.length < 10) return setError("Enter a valid contact number for the delivery person.");
    setError(null);
    const updated = await run(
      () =>
        api<Order>(`/api/admin/orders/${order.order_number}/delivery`, {
          method: "PUT",
          body: {
            assigned_to: blankToNull(assignedTo),
            assigned_phone: blankToNull(phone),
            tracking_note: blankToNull(note),
            ...(status ? { status } : {}),
          },
        }),
      "Delivery details saved",
    );
    if (updated) {
      setStatus("");
      onSaved(updated);
    }
  };

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KeyValue label="Delivery status">{d ? <StatusBadge status={d.status} /> : "Not started"}</KeyValue>
        <KeyValue label="Road distance">{order.delivery_distance_km != null ? `${order.delivery_distance_km} km` : "—"}</KeyValue>
        <KeyValue label="Delivery charge">{money(order.delivery_charge)}</KeyValue>
        <KeyValue label="Distance source">{d?.provider ? humanize(d.provider) : "—"}</KeyValue>
        {d?.dispatched_at && <KeyValue label="Dispatched">{dateTime(d.dispatched_at)}</KeyValue>}
        {d?.delivered_at && <KeyValue label="Delivered">{dateTime(d.delivered_at)}</KeyValue>}
      </dl>
      {locked ? (
        <p className="text-sm text-ink-300">Delivery cannot be assigned while the order is {ORDER_LABELS[order.status]?.toLowerCase()}.</p>
      ) : (
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <Field label="Delivery person" htmlFor="dl-name">
            <input id="dl-name" className="field" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} maxLength={120} />
          </Field>
          <Field label="Their contact number" htmlFor="dl-phone" error={error}>
            <input id="dl-phone" className="field" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={15} />
          </Field>
          <Field label="Delivery progress" htmlFor="dl-status" hint="Leave as is unless you need to correct it.">
            <select id="dl-status" className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Keep current{d ? ` (${humanize(d.status)})` : ""}</option>
              {DELIVERY_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tracking note" htmlFor="dl-note" hint="Shown to the customer.">
            <input id="dl-note" className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          </Field>
          <div className="sm:col-span-2">
            <button className="btn btn-outline" disabled={busy}>
              <Truck className="size-4" /> Save delivery details
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- payments */
function PaymentPanel({ order, onSaved }: { order: Order; onSaved: (o: Order) => void }) {
  const [confirm, setConfirm] = useState(false);
  const { busy, run } = useAction();
  const payments = order.payments ?? [];
  const cod = payments.find((p) => p.method === "cod");
  const canConfirm = order.payment_method === "cod" && order.status !== "cancelled" && cod && cod.status !== "paid";

  const confirmPayment = async () => {
    const updated = await run(() => api<Order>(`/api/admin/orders/${order.order_number}/confirm-payment`, { method: "POST" }), "Payment recorded");
    setConfirm(false);
    if (updated) onSaved(updated);
  };

  return (
    <div className="space-y-4">
      {payments.length === 0 ? (
        <p className="text-sm text-ink-300">No payment record yet.</p>
      ) : (
        <ul className="space-y-3">
          {payments.map((p) => (
            <li key={p.id} className="rounded-xl border border-white/8 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-white">
                  {money(p.amount)} · {paymentMethodLabel(p.method)}
                </p>
                <StatusBadge status={p.status} />
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                {p.gateway && <KeyValue label="Gateway">{humanize(p.gateway)}</KeyValue>}
                {p.gateway_method && <KeyValue label="Paid with">{humanize(p.gateway_method)}</KeyValue>}
                {p.gateway_payment_id && <KeyValue label="Gateway payment ID">{p.gateway_payment_id}</KeyValue>}
                {p.gateway_order_id && <KeyValue label="Gateway order ID">{p.gateway_order_id}</KeyValue>}
                <KeyValue label="Created">{dateTime(p.created_at)}</KeyValue>
                {p.paid_at && <KeyValue label="Paid">{dateTime(p.paid_at)}</KeyValue>}
                {p.failure_reason && <KeyValue label="Failure reason">{p.failure_reason}</KeyValue>}
              </dl>
            </li>
          ))}
        </ul>
      )}
      {order.payment_method === "online" && order.payment_status !== "paid" && order.payment_status !== "refunded" && (
        <p className="text-xs text-ink-400">Online payments are confirmed only by the payment gateway — they cannot be marked as paid by hand.</p>
      )}
      {canConfirm && cod && (
        <>
          <button className="btn btn-leaf" onClick={() => setConfirm(true)}>
            <CircleCheck className="size-4" /> Record payment received
          </button>
          <ConfirmDialog
            open={confirm}
            title="Record this payment as received?"
            confirmLabel={`Yes, ${money(cod.amount)} received`}
            busy={busy}
            onConfirm={confirmPayment}
            onClose={() => setConfirm(false)}
          >
            <p>
              Confirm that <b className="text-white">{money(cod.amount)}</b> was collected from {order.customer_name} for order {order.order_number}{" "}
              (cash or UPI at the shop / on delivery).
            </p>
            <p>The order will show as paid and this is recorded in the audit log under your name.</p>
          </ConfirmDialog>
        </>
      )}
    </div>
  );
}

function RefundPanel({ order, onSaved }: { order: Order; onSaved: (o: Order) => void }) {
  const paid = (order.payments ?? []).find((p) => p.status === "paid");
  const refunds = order.refunds ?? [];
  const already = refunds.filter((r) => r.status !== "failed").reduce((sum, r) => sum + r.amount, 0);
  const remaining = paid ? Math.round((paid.amount - already) * 100) / 100 : 0;
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [restore, setRestore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const { busy, run } = useAction();

  const parsed = parseNumber(amount);
  const value = parsed === null ? remaining : parsed;

  const review = (e: FormEvent) => {
    e.preventDefault();
    if (Number.isNaN(value) || value <= 0) return setError("Enter a refund amount greater than zero.");
    if (value > remaining) return setError(`The most that can be refunded is ${money(remaining)}.`);
    if (!reason.trim()) return setError("Add a short reason for the refund.");
    setError(null);
    setConfirm(true);
  };
  const refund = async () => {
    const updated = await run(
      () =>
        api<Order>(`/api/admin/orders/${order.order_number}/refund`, {
          body: { amount: value, reason: reason.trim(), restore_stock: restore },
        }),
      `Refund of ${money(value)} recorded`,
    );
    setConfirm(false);
    if (updated) {
      setAmount("");
      setReason("");
      setRestore(false);
      onSaved(updated);
    }
  };

  return (
    <div className="space-y-4">
      {refunds.length > 0 && (
        <ul className="space-y-2">
          {refunds.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/8 px-3 py-2 text-sm">
              <span>
                <b className="text-white">{money(r.amount)}</b>
                <span className="ml-2 text-ink-300">{r.reason || "No reason given"}</span>
                <span className="block text-xs text-ink-400">
                  {dateTime(r.created_at)}
                  {r.gateway_refund_id ? ` · ${r.gateway_refund_id}` : ""}
                </span>
              </span>
              <StatusBadge status={r.status} />
            </li>
          ))}
        </ul>
      )}
      {!paid ? (
        <p className="text-sm text-ink-300">
          {refunds.length ? "This order has been refunded in full." : "There is no completed payment on this order, so there is nothing to refund."}
        </p>
      ) : remaining <= 0 ? (
        <p className="text-sm text-ink-300">The full amount has already been refunded.</p>
      ) : (
        <form onSubmit={review} className="space-y-3">
          <p className="text-sm text-ink-300">
            Refundable: <b className="text-white">{money(remaining)}</b>
            {paid.method === "online" ? " — sent back through the payment gateway to the customer’s original payment method." : " — hand the cash back at the shop; this only records it."}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Amount (₹)" htmlFor="rf-amount" hint={`Leave empty to refund the full ${money(remaining)}.`}>
              <input id="rf-amount" className="field" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={String(remaining)} />
            </Field>
            <Field label="Reason" htmlFor="rf-reason" required>
              <input id="rf-reason" className="field" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
            </Field>
          </div>
          {order.status !== "cancelled" && (
            <Toggle
              checked={restore}
              onChange={setRestore}
              label="Put the items back into stock"
              hint="Returns every item on this order to stock. Tick it only when the goods are back at the shop in saleable condition."
            />
          )}
          {error && <p className="text-sm text-red-300">{error}</p>}
          <button className="btn btn-danger" disabled={busy}>
            Refund…
          </button>
          <ConfirmDialog
            open={confirm}
            title="Send this refund?"
            confirmLabel={`Refund ${money(Number.isNaN(value) ? 0 : value)}`}
            danger
            busy={busy}
            onConfirm={refund}
            onClose={() => setConfirm(false)}
          >
            <p>
              Refund <b className="text-white">{money(Number.isNaN(value) ? 0 : value)}</b> to {order.customer_name} for order {order.order_number}.
            </p>
            <p>Reason: {reason}</p>
            <p>{restore ? "All items on this order will be added back to stock." : "Stock will not be changed."}</p>
            <p className="font-semibold text-red-200">
              {paid.method === "online" ? "The money is sent through the payment gateway and cannot be recalled." : "This is recorded permanently against the order."}
            </p>
          </ConfirmDialog>
        </form>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------- page */
function Timeline({ order }: { order: Order }) {
  const steps = [
    { label: "Order created", at: order.created_at },
    { label: "Order placed", at: order.placed_at },
    { label: "Dispatched", at: order.delivery?.dispatched_at },
    { label: "Delivered", at: order.delivery?.delivered_at },
    { label: order.cancel_reason ? `Cancelled — ${order.cancel_reason}` : "Cancelled", at: order.cancelled_at },
    ...(order.payments ?? []).filter((p) => p.paid_at).map((p) => ({ label: `Payment of ${money(p.amount)} received`, at: p.paid_at })),
    ...(order.refunds ?? []).map((r) => ({ label: `Refund of ${money(r.amount)} ${r.status}`, at: r.created_at })),
  ]
    .filter((s): s is { label: string; at: string } => Boolean(s.at))
    .sort((a, b) => a.at.localeCompare(b.at));
  return (
    <ol className="space-y-3">
      {steps.map((s, i) => (
        <li key={i} className="flex gap-3 text-sm">
          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-gold-400" />
          <span>
            <span className="block text-ivory">{s.label}</span>
            <span className="text-xs text-ink-400">{dateTime(s.at)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function OrderDetail() {
  const { key } = useParams<{ key: string }>();
  const { data: order, error, loading, reload, mutate } = useApi<Order>(`/api/admin/orders/${key}`, { auth: true });

  if (error) return <ErrorState error={error} retry={reload} />;
  if (loading || !order) return <LoadingBlock label="Loading order…" />;

  return (
    <>
      <AdminHeader
        back={{ href: "/admin/orders", label: "All orders" }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            Order {order.order_number}
            <StatusBadge status={order.status} label={ORDER_LABELS[order.status]} />
          </span>
        }
        description={`${fulfilmentLabel(order.fulfilment)} · ${paymentMethodLabel(order.payment_method)} · created ${dateTime(order.created_at)}`}
      />
      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          <Section title={`Items (${order.item_count ?? order.items?.length ?? 0})`}>
            <ul className="divide-y divide-white/6">
              {(order.items ?? []).map((it) => (
                <li key={it.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="block size-14 shrink-0 overflow-hidden rounded-xl bg-ink-850">
                    <ProductImage src={it.image_url} alt={it.product_name} />
                  </span>
                  <div className="min-w-0 flex-1">
                    {it.product_id ? (
                      <Link href={`/admin/products/${it.product_id}`} className="block truncate text-sm font-semibold text-white hover:text-gold-200">
                        {it.product_name}
                      </Link>
                    ) : (
                      <p className="truncate text-sm font-semibold text-white">{it.product_name}</p>
                    )}
                    <p className="truncate text-xs text-ink-400">
                      {[it.variant_label, it.sku, it.combo_id ? "Part of a combo" : null].filter(Boolean).join(" · ") || "—"}
                    </p>
                  </div>
                  <p className="shrink-0 text-right text-sm">
                    <span className="text-ink-300">
                      {it.quantity} × {money(it.unit_price)}
                    </span>
                    <b className="block text-white">{money(it.line_total)}</b>
                  </p>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-1.5 border-t border-white/8 pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-300">Subtotal</dt>
                <dd>{money(order.subtotal)}</dd>
              </div>
              {order.combo_discount > 0 && (
                <div className="flex justify-between">
                  <dt className="text-ink-300">Combo discount</dt>
                  <dd className="text-leaf-300">−{money(order.combo_discount)}</dd>
                </div>
              )}
              {order.coupon_discount > 0 && (
                <div className="flex justify-between">
                  <dt className="text-ink-300">Coupon{order.coupon_code ? ` (${order.coupon_code})` : ""}</dt>
                  <dd className="text-leaf-300">−{money(order.coupon_discount)}</dd>
                </div>
              )}
              {order.fulfilment === "delivery" && (
                <div className="flex justify-between">
                  <dt className="text-ink-300">Delivery</dt>
                  <dd>{money(order.delivery_charge)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-white/8 pt-2 text-base font-bold text-white">
                <dt>Total</dt>
                <dd>{money(order.total)}</dd>
              </div>
            </dl>
          </Section>

          <Section title="Update status">
            <StatusForm key={order.status} order={order} onSaved={mutate} />
          </Section>

          {order.fulfilment === "delivery" && (
            <Section title="Delivery">
              <DeliveryForm key={`${order.delivery?.status}-${order.delivery?.assigned_to}`} order={order} onSaved={mutate} />
            </Section>
          )}

          <Section title="Payment">
            <PaymentPanel order={order} onSaved={mutate} />
          </Section>

          <Section title="Refunds">
            <RefundPanel order={order} onSaved={mutate} />
          </Section>
        </div>

        <div className="space-y-5">
          <Section title="Customer">
            <dl className="space-y-3">
              <KeyValue label="Name">{order.customer_name}</KeyValue>
              <KeyValue label="Mobile">
                <a href={`tel:${order.customer_phone}`} className="text-gold-200 hover:underline">
                  {order.customer_phone}
                </a>
              </KeyValue>
              {order.customer_email && <KeyValue label="Email">{order.customer_email}</KeyValue>}
              <KeyValue label={order.fulfilment === "delivery" ? "Delivery address" : "Collection"}>
                {order.fulfilment === "delivery" ? <AddressBlock address={order.address} /> : "Customer collects from the shop"}
              </KeyValue>
              {order.notes && <KeyValue label="Customer note">{order.notes}</KeyValue>}
            </dl>
          </Section>
          <Section title="Timeline">
            <Timeline order={order} />
          </Section>
        </div>
      </div>
    </>
  );
}

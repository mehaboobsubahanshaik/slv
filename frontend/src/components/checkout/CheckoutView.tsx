"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, MapPin, Plus, ShoppingBag, Store as StoreIcon, Truck } from "lucide-react";
import { AddressForm } from "@/components/account/AddressForm";
import { ProfileForm } from "@/components/account/ProfileForm";
import { Modal } from "@/components/ui/Modal";
import { RequireAuth } from "@/components/ui/RequireAuth";
import { EmptyState, ErrorState, LoadingBlock, Spinner } from "@/components/ui/States";
import { ApiError, api } from "@/lib/api";
import { money } from "@/lib/format";
import { SITE, addressLine } from "@/lib/site";
import { useCart } from "@/lib/stores/cart";
import { toast } from "@/lib/stores/toast";
import type { Address, Me, Order, OrderPreview } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Fulfilment = "delivery" | "store_pickup";
type Method = "online" | "cod";

function Step({ n, title, done, children }: { n: number; title: string; done?: boolean; children: React.ReactNode }) {
  return (
    <section className="card p-4 sm:p-6">
      <h2 className="mb-4 flex items-center gap-3 font-display text-lg font-bold text-white">
        <span className={`grid size-7 place-items-center rounded-full text-sm ${done ? "bg-leaf-500 text-black" : "bg-gold-400/15 text-gold-200"}`}>
          {done ? <CheckCircle2 className="size-4" /> : n}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Choice({
  active,
  onClick,
  icon,
  title,
  body,
  disabled,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  body: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      disabled={disabled}
      onClick={onClick}
      className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        active ? "border-gold-400 bg-gold-400/10" : "border-white/10 hover:border-white/25"
      }`}
    >
      <span className={`mt-0.5 ${active ? "text-gold-300" : "text-ink-300"}`}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-white">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-ink-300">{body}</span>
      </span>
    </button>
  );
}

function Inner() {
  const router = useRouter();
  const me = useApi<Me>("/api/auth/me", { auth: true });
  const addresses = useApi<Address[]>("/api/customers/addresses", { auth: true });
  const loadCart = useCart((s) => s.load);

  const [fulfilment, setFulfilment] = useState<Fulfilment>("store_pickup");
  const [pickedAddressId, setAddressId] = useState<number | null>(null);
  const [pickedMethod, setMethod] = useState<Method | null>(null);
  const [notes, setNotes] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [settled, setSettled] = useState<{ key: string; error?: ApiError } | null>(null);
  const [nonce, setNonce] = useState(0);
  const [placing, setPlacing] = useState(false);
  // one key per checkout attempt, so a double tap or a retry cannot create two orders
  const idempotencyKey = useRef<string | null>(null);

  const profileComplete = Boolean(me.data?.profile_complete);
  const ready = Boolean(me.data);

  // the default address is used until the customer picks another one
  const saved = addresses.data ?? [];
  const addressId = pickedAddressId ?? (saved.find((a) => a.is_default) ?? saved[0])?.id ?? null;

  // The server works out prices, stock and the delivery charge; ask again whenever a choice changes.
  const previewKey = `${fulfilment}|${fulfilment === "delivery" ? (addressId ?? "") : ""}|${profileComplete}|${nonce}`;
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    api<OrderPreview>("/api/orders/preview", { body: { fulfilment, address_id: fulfilment === "delivery" ? addressId : null } })
      .then((data) => {
        if (!alive) return;
        setPreview(data);
        setSettled({ key: previewKey });
      })
      .catch((err) => {
        if (!alive) return;
        setSettled({ key: previewKey, error: err instanceof ApiError ? err : new ApiError(0, "Could not reach the shop server") });
      });
    return () => {
      alive = false;
    };
  }, [ready, previewKey, fulfilment, addressId]);

  const runPreview = useCallback(() => setNonce((n) => n + 1), []);
  const previewing = settled?.key !== previewKey;
  const previewError = !previewing ? (settled?.error ?? null) : null;

  const methods = (preview?.payment_methods ?? {}) as { online?: boolean; cod?: boolean };
  const method: Method | null = pickedMethod && methods[pickedMethod] ? pickedMethod : methods.online ? "online" : methods.cod ? "cod" : null;

  if (me.loading || addresses.loading) return <LoadingBlock label="Preparing checkout…" />;
  if (me.error) return <ErrorState error={me.error} retry={me.reload} />;

  const cart = preview?.cart;
  if (preview && !(cart?.items ?? []).length) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="Your cart is empty"
        body="Add something to your cart before checking out."
        action={
          <Link href="/products" className="btn btn-gold">
            Browse the shop
          </Link>
        }
      />
    );
  }

  const delivery = preview?.delivery;
  const blockers = preview?.blockers ?? [];
  const canPlace = Boolean(preview?.can_place && method && !previewing && profileComplete);

  const place = async () => {
    if (!canPlace || !method) return;
    setPlacing(true);
    idempotencyKey.current ??= crypto.randomUUID();
    try {
      const order = await api<Order>("/api/orders", {
        body: {
          fulfilment,
          address_id: fulfilment === "delivery" ? addressId : null,
          payment_method: method,
          notes: notes.trim() || null,
          idempotency_key: idempotencyKey.current,
        },
      });
      void loadCart();
      if (method === "online") router.replace(`/checkout/pay?order=${encodeURIComponent(order.order_number)}`);
      else router.replace(`/order-success?order=${encodeURIComponent(order.order_number)}`);
    } catch (err) {
      idempotencyKey.current = null;
      toast.error(err instanceof ApiError ? err.message : "Could not place the order. Please try again.");
      runPreview();
      setPlacing(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start">
      <div className="space-y-5">
        <Step n={1} title="Your contact details" done={profileComplete}>
          {me.data && profileComplete ? (
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <p className="text-ivory">
                {me.data.user.name} · <span className="text-ink-300">{me.data.user.phone ?? me.data.profile?.phone}</span>
              </p>
              <Link href="/account" className="text-xs font-semibold uppercase tracking-widest text-gold-300 hover:text-gold-200">
                Edit
              </Link>
            </div>
          ) : me.data ? (
            <>
              <p className="mb-4 text-sm text-ink-300">We need a mobile number to contact you about this order.</p>
              <ProfileForm
                compact
                me={me.data}
                onSaved={(next) => me.mutate(next)}
              />
            </>
          ) : null}
        </Step>

        <Step n={2} title="How would you like to get it?">
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Fulfilment">
            <Choice
              active={fulfilment === "store_pickup"}
              onClick={() => setFulfilment("store_pickup")}
              icon={<StoreIcon className="size-5" />}
              title="Pick up from the store"
              body={<>No delivery charge. {addressLine}.</>}
            />
            <Choice
              active={fulfilment === "delivery"}
              onClick={() => setFulfilment("delivery")}
              icon={<Truck className="size-5" />}
              title="Deliver to my address"
              body="The charge is calculated from the road distance between the shop and your address."
            />
          </div>

          {fulfilment === "delivery" && (
            <div className="mt-5">
              <p className="label">Delivery address</p>
              {addresses.error ? (
                <ErrorState error={addresses.error} retry={addresses.reload} />
              ) : (
                <div className="space-y-2.5" role="radiogroup" aria-label="Delivery address">
                  {(addresses.data ?? []).map((a) => (
                    <Choice
                      key={a.id}
                      active={addressId === a.id}
                      onClick={() => setAddressId(a.id)}
                      icon={<MapPin className="size-5" />}
                      title={`${a.label} — ${a.recipient_name}`}
                      body={
                        <>
                          {[a.line1, a.line2, a.landmark, a.city, a.state, a.pincode].filter(Boolean).join(", ")} · {a.phone}
                        </>
                      }
                    />
                  ))}
                  <button className="btn btn-ghost btn-sm" onClick={() => setAddOpen(true)}>
                    <Plus className="size-4" /> Add a new address
                  </button>
                </div>
              )}

              {delivery && (
                <div
                  className={`mt-4 rounded-2xl border p-4 text-sm ${
                    delivery.available ? "border-leaf-400/30 bg-leaf-500/8 text-leaf-100" : "border-gold-400/35 bg-gold-400/8 text-gold-100"
                  }`}
                  aria-live="polite"
                >
                  {delivery.available && delivery.distance_km != null && (
                    <p className="font-semibold">
                      About {delivery.distance_km.toFixed(1)} km by road · delivery charge {money(delivery.charge ?? 0)}
                    </p>
                  )}
                  <p className={delivery.available ? "mt-1 text-leaf-100/80" : ""}>{delivery.message}</p>
                  {delivery.origin_verified === false && delivery.available && (
                    <p className="mt-1.5 text-xs opacity-80">The shop&apos;s exact map position has not been confirmed yet, so this distance is approximate.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </Step>

        <Step n={3} title="Payment">
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
            <Choice
              active={method === "online"}
              disabled={!methods.online}
              onClick={() => setMethod("online")}
              icon={<span className="text-sm font-bold">₹</span>}
              title="Pay online"
              body={methods.online ? "UPI (PhonePe, Google Pay, Paytm), cards and net banking through a secure payment gateway." : "Online payment is not available right now."}
            />
            <Choice
              active={method === "cod"}
              disabled={!methods.cod}
              onClick={() => setMethod("cod")}
              icon={<StoreIcon className="size-5" />}
              title={fulfilment === "delivery" ? "Pay on delivery" : "Pay at the store"}
              body={methods.cod ? "Pay when you receive or collect your order." : "This option is not available right now."}
            />
          </div>
          <label className="label mt-5" htmlFor="order-notes">
            Note for the shop (optional)
          </label>
          <textarea id="order-notes" className="field min-h-20" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything we should know about this order?" />
        </Step>
      </div>

      <aside className="card space-y-4 p-5 lg:sticky lg:top-[calc(var(--header-h)+1rem)]">
        <h2 className="font-display text-lg font-bold text-white">Order summary</h2>
        {previewError ? (
          <ErrorState error={previewError} retry={runPreview} />
        ) : !preview || !cart ? (
          <LoadingBlock />
        ) : (
          <>
            <ul className="space-y-2.5 text-sm">
              {(cart.items ?? []).map((i) => (
                <li key={i.id} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 text-ivory">
                    <span className="line-clamp-1">{i.product_name}</span>
                    <span className="block text-xs text-ink-400">
                      {i.variant_label ? `${i.variant_label} · ` : ""}Qty {i.quantity}
                    </span>
                  </span>
                  <span className="shrink-0 text-ivory">{money(i.line_total)}</span>
                </li>
              ))}
            </ul>
            <div className="hairline" />
            <div className={`space-y-2 text-sm transition-opacity ${previewing ? "opacity-50" : ""}`}>
              <div className="flex justify-between text-ink-300">
                <span>Subtotal</span>
                <span className="text-ivory">{money(cart.subtotal)}</span>
              </div>
              {(cart.combo_discount ?? 0) > 0 && (
                <div className="flex justify-between text-ink-300">
                  <span>Combo discount</span>
                  <span className="text-leaf-400">− {money(cart.combo_discount)}</span>
                </div>
              )}
              {(cart.coupon_discount ?? 0) > 0 && (
                <div className="flex justify-between text-ink-300">
                  <span>Coupon {cart.coupon?.code}</span>
                  <span className="text-leaf-400">− {money(cart.coupon_discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-ink-300">
                <span>{fulfilment === "delivery" ? "Delivery" : "Store pickup"}</span>
                <span className="text-ivory">
                  {fulfilment === "store_pickup" ? "Free" : delivery?.available ? money(preview.delivery_charge) : "—"}
                </span>
              </div>
              <div className="flex justify-between pt-1 text-base font-bold text-white">
                <span>Total</span>
                <span>{money(preview.total)}</span>
              </div>
            </div>
            {blockers.length > 0 && (
              <ul className="space-y-1 rounded-xl border border-gold-400/35 bg-gold-400/8 p-3 text-xs text-gold-100" aria-live="polite">
                {blockers.map((b) => (
                  <li key={b}>• {b}</li>
                ))}
              </ul>
            )}
            <button className="btn btn-gold btn-lg w-full" disabled={!canPlace || placing} onClick={place}>
              {placing ? <Spinner /> : null}
              {method === "online" ? "Place order & pay" : "Place order"}
            </button>
            <p className="text-center text-xs text-ink-400">
              Prices, stock and delivery are checked again by the shop&apos;s server when you place the order. Need help? Call {SITE.phones[0]}.
            </p>
          </>
        )}
      </aside>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add a delivery address">
        <AddressForm
          onCancel={() => setAddOpen(false)}
          onSaved={(a) => {
            setAddOpen(false);
            addresses.reload();
            setAddressId(a.id);
          }}
        />
      </Modal>
    </div>
  );
}

export function CheckoutView() {
  return (
    <RequireAuth>
      <Inner />
    </RequireAuth>
  );
}

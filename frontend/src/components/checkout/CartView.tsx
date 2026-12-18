"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Tag, Trash2 } from "lucide-react";
import { DemoBadge } from "@/components/shop/Price";
import { ProductImage } from "@/components/shop/ProductImage";
import { EmptyState, LoadingBlock } from "@/components/ui/States";
import { money } from "@/lib/format";
import { useCart } from "@/lib/stores/cart";
import { useAuth } from "@/lib/useAuth";
import { useHydrated } from "@/lib/useHydrated";

type Line = {
  key: number;
  slug: string;
  name: string;
  label: string;
  image: string | null;
  unit: number;
  mrp?: number;
  qty: number;
  max: number;
  total: number;
  demo: boolean;
  issue?: string | null;
};

function QtyStepper({ line, disabled, onChange }: { line: Line; disabled: boolean; onChange: (q: number) => void }) {
  return (
    <div className="flex items-center rounded-full border border-white/12">
      <button className="grid size-9 place-items-center disabled:opacity-40" disabled={disabled || line.qty <= 1} onClick={() => onChange(line.qty - 1)} aria-label={`Decrease quantity of ${line.name}`}>
        <Minus className="size-3.5" />
      </button>
      <span className="w-7 text-center text-sm font-semibold">{line.qty}</span>
      <button className="grid size-9 place-items-center disabled:opacity-40" disabled={disabled || line.qty >= line.max} onClick={() => onChange(line.qty + 1)} aria-label={`Increase quantity of ${line.name}`}>
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: string }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${strong ? "text-base font-bold text-white" : "text-sm text-ink-300"}`}>
      <span>{label}</span>
      <span className={tone ?? (strong ? "" : "text-ivory")}>{value}</span>
    </div>
  );
}

export function CartView() {
  const { signedIn, loading: authLoading } = useAuth();
  const cart = useCart((s) => s.cart);
  const guest = useCart((s) => s.guest);
  const loading = useCart((s) => s.loading);
  const busy = useCart((s) => s.busy);
  const { setQuantity, remove, applyCoupon, removeCoupon, hydrateGuest } = useCart.getState();
  const [code, setCode] = useState("");
  const mounted = useHydrated();

  useEffect(() => {
    hydrateGuest();
  }, [hydrateGuest]);

  if (!mounted || authLoading || (signedIn && !cart && loading)) return <LoadingBlock label="Loading your cart…" />;

  const lines: Line[] = signedIn
    ? (cart?.items ?? []).map((i) => ({
        key: i.id,
        slug: i.product_slug,
        name: i.product_name,
        label: i.variant_label,
        image: i.image_url ?? null,
        unit: i.unit_price,
        mrp: i.mrp,
        qty: i.quantity,
        max: Math.max(1, Math.min(i.stock, 10)),
        total: i.line_total,
        demo: Boolean(i.is_demo),
        issue: i.issue,
      }))
    : guest.map((g) => ({
        key: g.variant_id,
        slug: g.product_slug,
        name: g.product_name,
        label: g.variant_label,
        image: g.image_url,
        unit: g.unit_price,
        qty: g.quantity,
        max: 10,
        total: g.unit_price * g.quantity,
        demo: g.is_demo,
      }));

  if (!lines.length) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="Your cart is empty"
        body="Add something from the shop or walk through the 3D showroom."
        action={
          <>
            <Link href="/products" className="btn btn-gold">
              Browse the shop
            </Link>
            <Link href="/showroom" className="btn btn-outline">
              Enter 3D showroom
            </Link>
          </>
        }
      />
    );
  }

  const submitCoupon = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    if (await applyCoupon(code.trim().toUpperCase())) setCode("");
  };
  const guestSubtotal = lines.reduce((n, l) => n + l.total, 0);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
      <ul className="card divide-y divide-white/8">
        {lines.map((l) => (
          <li key={l.key} className="flex gap-3 p-3.5 sm:gap-4 sm:p-5">
            <Link href={`/products/${l.slug}`} className="block size-20 shrink-0 overflow-hidden rounded-xl bg-ink-850 sm:size-24">
              <ProductImage src={l.image} alt={l.name} />
            </Link>
            <div className="min-w-0 flex-1">
              <div className="flex items-start gap-2">
                <Link href={`/products/${l.slug}`} className="line-clamp-2 text-sm font-semibold text-white hover:text-gold-200 sm:text-base">
                  {l.name}
                </Link>
                {l.demo && <DemoBadge />}
              </div>
              {l.label && <p className="mt-0.5 text-xs text-ink-400">{l.label}</p>}
              <p className="mt-1 text-sm text-ivory">
                {money(l.unit)} {l.mrp && l.mrp > l.unit ? <s className="ml-1 text-xs text-ink-400">{money(l.mrp)}</s> : null}
              </p>
              {l.issue && <p className="mt-1 text-xs font-semibold text-red-300">{l.issue}</p>}
              <div className="mt-2.5 flex flex-wrap items-center gap-3">
                <QtyStepper line={l} disabled={busy} onChange={(q) => setQuantity(l.key, q)} />
                <button className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-300 hover:text-red-300" disabled={busy} onClick={() => remove(l.key)}>
                  <Trash2 className="size-4" /> Remove
                </button>
                <span className="ml-auto font-display text-base font-bold text-white">{money(l.total)}</span>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <aside className="card space-y-4 p-5 lg:sticky lg:top-[calc(var(--header-h)+1rem)]">
        <h2 className="font-display text-lg font-bold text-white">Summary</h2>
        {signedIn && cart ? (
          <>
            <div className="space-y-2">
              <Row label={`Items (${cart.item_count ?? 0})`} value={money(cart.subtotal)} />
              {(cart.savings ?? 0) > 0 && <Row label="Savings on MRP" value={`− ${money(cart.savings)}`} tone="text-leaf-400" />}
              {(cart.combos ?? []).map((c) => (
                <Row key={c.combo_id} label={`Combo: ${c.name}${c.sets > 1 ? ` × ${c.sets}` : ""}`} value={`− ${money(c.discount)}`} tone="text-leaf-400" />
              ))}
              {cart.coupon?.valid && <Row label={`Coupon ${cart.coupon.code}`} value={`− ${money(cart.coupon_discount)}`} tone="text-leaf-400" />}
            </div>
            <div className="hairline" />
            <Row label="Total before delivery" value={money(cart.total_before_delivery)} strong />
            <p className="text-xs text-ink-400">Delivery charge, if any, is calculated at checkout from the road distance to your address. Store pickup is free.</p>

            {cart.coupon ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 px-3 py-2 text-sm">
                <span className="flex items-center gap-2">
                  <Tag className="size-4 text-gold-300" />
                  <b>{cart.coupon.code}</b>
                  {!cart.coupon.valid && <span className="text-xs text-red-300">{cart.coupon.message}</span>}
                </span>
                <button className="text-xs font-semibold text-ink-300 hover:text-white" onClick={removeCoupon} disabled={busy}>
                  Remove
                </button>
              </div>
            ) : (
              <form onSubmit={submitCoupon} className="flex gap-2">
                <input className="field uppercase" placeholder="Coupon code" aria-label="Coupon code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={40} />
                <button className="btn btn-outline shrink-0" disabled={busy || !code.trim()}>
                  Apply
                </button>
              </form>
            )}

            {cart.has_issues && <p className="rounded-xl border border-red-400/30 bg-red-500/8 p-3 text-xs text-red-200">Some items need attention before you can check out.</p>}
            <Link href="/checkout" aria-disabled={cart.has_issues} className={`btn btn-gold btn-lg w-full ${cart.has_issues ? "pointer-events-none opacity-50" : ""}`}>
              Proceed to checkout
            </Link>
          </>
        ) : (
          <>
            <Row label="Estimated total" value={money(guestSubtotal)} strong />
            <p className="text-xs text-ink-400">Prices, stock, offers and delivery are confirmed after you sign in. Your cart is kept on this device until then.</p>
            <Link href="/login?next=/checkout" className="btn btn-gold btn-lg w-full">
              Sign in to check out
            </Link>
          </>
        )}
        <Link href="/products" className="btn btn-ghost btn-sm w-full">
          Continue shopping
        </Link>
      </aside>
    </div>
  );
}

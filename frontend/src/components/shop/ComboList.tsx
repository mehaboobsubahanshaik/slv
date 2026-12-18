"use client";

import Link from "next/link";
import { PackagePlus } from "lucide-react";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { money } from "@/lib/format";
import { useCart } from "@/lib/stores/cart";
import type { Combo } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { useAuth } from "@/lib/useAuth";
import { DemoBadge } from "./Price";
import { ProductImage } from "./ProductImage";

export function ComboList({ limit }: { limit?: number }) {
  const { data, error, loading, reload } = useApi<Combo[]>("/api/combos", { ttl: 45 });
  const addCombo = useCart((s) => s.addCombo);
  const busy = useCart((s) => s.busy);
  const { signedIn } = useAuth();

  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        <div className="skeleton h-56" />
        <div className="skeleton h-56" />
      </div>
    );
  }
  if (error) return <ErrorState error={error} retry={reload} />;
  const combos = limit ? (data ?? []).slice(0, limit) : data ?? [];
  if (!combos.length) {
    return <EmptyState icon={PackagePlus} title="No combo offers right now" body="When the shop puts a bundle together it will appear here." />;
  }
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {combos.map((c) => (
        <article key={c.id} className="card flex flex-col p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-display text-lg font-bold leading-snug text-white">{c.name}</h2>
            {c.is_demo && <DemoBadge />}
          </div>
          {c.description && <p className="mt-1.5 text-sm text-ink-300">{c.description}</p>}
          <ul className="mt-4 space-y-2.5">
            {(c.items ?? []).map((it) => (
              <li key={it.variant_id} className="flex items-center gap-3">
                <span className="block size-12 shrink-0 overflow-hidden rounded-lg bg-ink-850">
                  <ProductImage src={it.image_url} alt={it.product_name} />
                </span>
                <span className="min-w-0 flex-1">
                  <Link href={`/products/${it.product_slug}`} className="block truncate text-sm font-semibold text-white hover:text-gold-200">
                    {it.quantity > 1 ? `${it.quantity} × ` : ""}
                    {it.product_name}
                  </Link>
                  <span className="block truncate text-xs text-ink-400">
                    {it.variant_label} · {money(it.unit_price)}
                    {!it.in_stock && <span className="text-red-300"> · out of stock</span>}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-auto pt-5">
            <div className="flex flex-wrap items-baseline gap-x-2.5">
              <span className="font-display text-2xl font-bold text-white">{money(c.combo_price)}</span>
              <s className="text-sm text-ink-400">{money(c.original_total)}</s>
              <span className="text-sm font-bold text-leaf-400">You save {money(c.savings)}</span>
            </div>
            {signedIn ? (
              <button className="btn btn-gold mt-4 w-full" disabled={busy || !c.available} onClick={() => addCombo(c.id)}>
                {c.available ? "Add combo to cart" : "Currently unavailable"}
              </button>
            ) : (
              <Link href="/login?next=/combos" className="btn btn-outline mt-4 w-full">
                Sign in to add this combo
              </Link>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

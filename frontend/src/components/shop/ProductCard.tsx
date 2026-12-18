"use client";

import Link from "next/link";
import { GitCompareArrows, Heart, ShoppingBag } from "lucide-react";
import { useCart } from "@/lib/stores/cart";
import { useLists } from "@/lib/stores/lists";
import type { ProductListItem } from "@/lib/types";
import { DemoBadge, Price } from "./Price";
import { ProductImage } from "./ProductImage";

export function stockLabel(p: Pick<ProductListItem, "status" | "in_stock" | "purchasable">) {
  if (p.status === "approved") return { text: "Catalogue only — ask in store", tone: "text-gold-300" };
  if (!p.in_stock) return { text: "Out of stock", tone: "text-red-300" };
  return { text: "In stock", tone: "text-leaf-400" };
}

export function ProductCard({ product }: { product: ProductListItem }) {
  const add = useCart((s) => s.add);
  const busy = useCart((s) => s.busy);
  const wished = useLists((s) => s.wishlistIds.includes(product.id));
  const compared = useLists((s) => s.compareIds.includes(product.id));
  const toggleWishlist = useLists((s) => s.toggleWishlist);
  const toggleCompare = useLists((s) => s.toggleCompare);
  const stock = stockLabel(product);
  const single = (product.variant_count ?? 1) <= 1 && product.default_variant_id;

  return (
    <article className="card group relative flex flex-col overflow-hidden transition-[border-color,transform] duration-300 hover:-translate-y-0.5 hover:border-gold-400/40">
      <Link href={`/products/${product.slug}`} className="relative block aspect-square overflow-hidden bg-ink-850">
        <ProductImage
          src={product.image_url}
          alt={product.name}
          department={product.department}
          brand={product.brand?.name}
          className="transition-transform duration-500 group-hover:scale-105"
        />
        <span className="absolute left-2 top-2 flex flex-wrap gap-1">
          {product.is_demo && <DemoBadge />}
          {(product.discount_percent ?? 0) > 0 && (
            <span className="rounded-md bg-leaf-500 px-1.5 py-0.5 text-[0.65rem] font-bold text-black">
              −{product.discount_percent}%
            </span>
          )}
          {product.is_new_arrival && (
            <span className="rounded-md bg-white/90 px-1.5 py-0.5 text-[0.65rem] font-bold text-black">New</span>
          )}
        </span>
      </Link>
      <div className="absolute right-2 top-2 flex flex-col gap-1.5">
        <button
          onClick={() => toggleWishlist(product.id)}
          className={`grid size-9 place-items-center rounded-full border backdrop-blur ${
            wished ? "border-red-400/60 bg-red-500/20 text-red-300" : "border-white/10 bg-black/50 text-ivory/80 hover:text-white"
          }`}
          aria-label={wished ? "Remove from wishlist" : "Save to wishlist"}
          aria-pressed={wished}
        >
          <Heart className="size-4" fill={wished ? "currentColor" : "none"} />
        </button>
        <button
          onClick={() => toggleCompare(product.id)}
          className={`grid size-9 place-items-center rounded-full border backdrop-blur ${
            compared ? "border-gold-400/70 bg-gold-400/20 text-gold-200" : "border-white/10 bg-black/50 text-ivory/80 hover:text-white"
          }`}
          aria-label={compared ? "Remove from compare" : "Add to compare"}
          aria-pressed={compared}
        >
          <GitCompareArrows className="size-4" />
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        {product.brand && (
          <span className="text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-gold-400">{product.brand.name}</span>
        )}
        <Link href={`/products/${product.slug}`} className="line-clamp-2 text-sm font-semibold leading-snug text-white hover:text-gold-200">
          {product.name}
        </Link>
        <Price price={product.price} mrp={product.mrp} size="sm" />
        <span className={`text-xs font-medium ${stock.tone}`}>{stock.text}</span>
        <div className="mt-auto pt-2">
          {product.purchasable && single ? (
            <button
              disabled={busy}
              onClick={() =>
                add(product, { id: product.default_variant_id!, label: "", price: product.price ?? 0 })
              }
              className="btn btn-outline btn-sm w-full"
            >
              <ShoppingBag className="size-4" /> Add to cart
            </button>
          ) : (
            <Link href={`/products/${product.slug}`} className="btn btn-ghost btn-sm w-full">
              {product.purchasable ? "Choose options" : "View details"}
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card overflow-hidden">
          <div className="skeleton aspect-square rounded-none" />
          <div className="space-y-2 p-3.5">
            <div className="skeleton h-3 w-1/3" />
            <div className="skeleton h-4 w-4/5" />
            <div className="skeleton h-5 w-1/2" />
            <div className="skeleton h-9 w-full" />
          </div>
        </div>
      ))}
    </>
  );
}

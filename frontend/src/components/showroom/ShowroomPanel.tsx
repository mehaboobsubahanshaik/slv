"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, GitCompareArrows, Heart, MessageCircle, Phone, ShoppingBag, Wrench, X } from "lucide-react";
import { DemoBadge, Price } from "@/components/shop/Price";
import { stockLabel } from "@/components/shop/ProductCard";
import { ProductImage } from "@/components/shop/ProductImage";
import { sectionHref, type Department, type Section } from "@/lib/departments";
import { money } from "@/lib/format";
import { SITE, telHref, whatsappHref } from "@/lib/site";
import { useCart } from "@/lib/stores/cart";
import { useLists } from "@/lib/stores/lists";
import { useShowroom } from "@/lib/stores/showroom";
import type { Combo, ProductDetail, ProductListItem, ProductPage, ServiceCategory, Variant } from "@/lib/types";
import { useApi } from "@/lib/useApi";

function queryFor(dept: Department, section: Section) {
  if (section.kind === "brand") return { department: "mobiles", brand: section.id, page_size: 24 };
  if (section.kind === "category") return { department: dept.id, category: section.id, page_size: 24 };
  if (section.id === "new-arrivals") return { new_arrivals: true, sort: "latest", page_size: 24 };
  if (section.id === "best-sellers") return { sort: "popular", page_size: 12 };
  return { offers: true, page_size: 24 };
}

function Rows({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex gap-3">
          <div className="skeleton size-20 shrink-0" />
          <div className="flex-1 space-y-2 py-1">
            <div className="skeleton h-4 w-4/5" />
            <div className="skeleton h-4 w-1/3" />
            <div className="skeleton h-3 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ErrorNote({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="rounded-xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-200">
      {message}
      <button onClick={retry} className="mt-3 block text-xs font-semibold uppercase tracking-widest text-gold-300 hover:text-gold-200">
        Try again
      </button>
    </div>
  );
}

function EmptyShelf({ label }: { label: string }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/3 p-5 text-center">
      <p className="text-sm font-semibold text-white">Nothing listed under {label} yet</p>
      <p className="mt-1.5 text-sm text-ink-300">
        The shop adds stock here as it arrives. Ask us about availability and price.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <a href={telHref(SITE.phones[0])} className="btn btn-outline btn-sm">
          <Phone className="size-4" /> Call
        </a>
        <a
          href={whatsappHref(`Hi SLV Mobiles, is ${label} available?`)}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-leaf btn-sm"
        >
          <MessageCircle className="size-4" /> WhatsApp
        </a>
      </div>
    </div>
  );
}

/** Product detail inside the panel: pick a variant, add to cart, save or compare. */
function QuickView({ slug, onBack }: { slug: string; onBack: () => void }) {
  const { data, error, loading, reload } = useApi<ProductDetail>(`/api/products/${slug}`, { ttl: 30 });
  const [variantId, setVariantId] = useState<number | null>(null);
  const add = useCart((s) => s.add);
  const busy = useCart((s) => s.busy);
  const wished = useLists((s) => (data ? s.wishlistIds.includes(data.id) : false));
  const compared = useLists((s) => (data ? s.compareIds.includes(data.id) : false));

  const variants = (data?.variants ?? []) as Variant[];
  const variant = variants.find((v) => v.id === variantId) ?? variants.find((v) => v.is_default) ?? variants[0];
  const specs = Object.entries((data?.specs ?? {}) as Record<string, unknown>).slice(0, 6);

  return (
    <div>
      <button onClick={onBack} className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-gold-300 hover:text-gold-200">
        <ArrowLeft className="size-4" /> Back to shelf
      </button>
      {loading && <Rows count={3} />}
      {error && <ErrorNote message={error.message} retry={reload} />}
      {data && (
        <div>
          <div className="relative mx-auto aspect-[4/3] w-full overflow-hidden rounded-2xl bg-ink-850">
            <ProductImage src={data.image_url} alt={data.name} department={data.department} brand={data.brand?.name} />
            {data.is_demo && <DemoBadge className="absolute left-2 top-2" />}
          </div>
          {data.brand && <p className="eyebrow mt-4">{data.brand.name}</p>}
          <h3 className="mt-1 font-display text-lg font-bold leading-snug text-white">{data.name}</h3>
          <div className="mt-2">
            <Price price={variant?.price ?? data.price} mrp={variant?.mrp ?? data.mrp} discount={variant?.discount_percent} />
          </div>
          <p className={`mt-1 text-xs font-medium ${stockLabel({ status: data.status, in_stock: variant ? variant.in_stock : data.in_stock, purchasable: data.purchasable }).tone}`}>
            {data.status === "approved"
              ? "Catalogue only — ask in store"
              : variant
                ? variant.in_stock
                  ? variant.stock <= 3
                    ? `Only ${variant.stock} left`
                    : "In stock"
                  : "Out of stock"
                : "Unavailable"}
          </p>

          {variants.length > 1 && (
            <div className="mt-4">
              <p className="label">Choose a variant</p>
              <div className="flex flex-wrap gap-2">
                {variants.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => setVariantId(v.id)}
                    className={`chip ${variant?.id === v.id ? "chip-active" : ""} ${v.in_stock ? "" : "opacity-50"}`}
                    aria-pressed={variant?.id === v.id}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {specs.length > 0 && (
            <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl border border-white/8 p-3 text-xs">
              {specs.map(([k, v]) => (
                <div key={k}>
                  <dt className="uppercase tracking-wider text-ink-400">{k.replace(/_/g, " ")}</dt>
                  <dd className="text-ivory">{String(v)}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className="mt-4 grid grid-cols-[1fr_auto_auto] gap-2">
            <button
              className="btn btn-gold"
              disabled={busy || !variant || !variant.in_stock || !data.purchasable}
              onClick={() => variant && add(data, variant)}
            >
              <ShoppingBag className="size-4" /> Add to cart
            </button>
            <button
              className={`btn btn-ghost px-3 ${wished ? "text-red-300" : ""}`}
              onClick={() => useLists.getState().toggleWishlist(data.id)}
              aria-label="Wishlist"
              aria-pressed={wished}
            >
              <Heart className="size-4" fill={wished ? "currentColor" : "none"} />
            </button>
            <button
              className={`btn btn-ghost px-3 ${compared ? "text-gold-200" : ""}`}
              onClick={() => useLists.getState().toggleCompare(data.id)}
              aria-label="Compare"
              aria-pressed={compared}
            >
              <GitCompareArrows className="size-4" />
            </button>
          </div>
          <Link href={`/products/${data.slug}`} className="btn btn-outline btn-sm mt-2 w-full">
            View full details <ArrowUpRight className="size-4" />
          </Link>
        </div>
      )}
    </div>
  );
}

function ProductRow({ p, onOpen }: { p: ProductListItem; onOpen: () => void }) {
  const stock = stockLabel(p);
  return (
    <button
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-2xl border border-white/8 bg-white/3 p-2.5 text-left transition-colors hover:border-gold-400/45 hover:bg-white/6"
    >
      <span className="relative block size-20 shrink-0 overflow-hidden rounded-xl bg-ink-850">
        <ProductImage src={p.image_url} alt={p.name} department={p.department} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold text-white">{p.name}</span>
          {p.is_demo && <DemoBadge />}
        </span>
        <span className="mt-1 block">
          <Price price={p.price} mrp={p.mrp} discount={p.discount_percent} size="sm" />
        </span>
        <span className={`mt-0.5 block text-xs ${stock.tone}`}>{stock.text}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-ink-400" />
    </button>
  );
}

function ProductShelf({ dept, section }: { dept: Department; section: Section }) {
  const [open, setOpen] = useState<string | null>(null);
  const { data, error, loading, reload } = useApi<ProductPage>("/api/products", { query: queryFor(dept, section), ttl: 45 });

  if (open) return <QuickView slug={open} onBack={() => setOpen(null)} />;
  if (loading) return <Rows />;
  if (error) return <ErrorNote message={error.message} retry={reload} />;
  const items = data?.items ?? [];
  if (!items.length) return <EmptyShelf label={section.label} />;
  return (
    <div className="space-y-2.5">
      {items.map((p) => (
        <ProductRow key={p.id} p={p} onOpen={() => setOpen(p.slug)} />
      ))}
      {data && data.total > items.length && (
        <Link href={sectionHref(dept, section)} className="btn btn-ghost btn-sm w-full">
          See all {data.total}
        </Link>
      )}
    </div>
  );
}

function ComboShelf() {
  const { data, error, loading, reload } = useApi<Combo[]>("/api/combos", { ttl: 45 });
  const addCombo = useCart((s) => s.addCombo);
  const busy = useCart((s) => s.busy);
  if (loading) return <Rows count={2} />;
  if (error) return <ErrorNote message={error.message} retry={reload} />;
  if (!data?.length) return <EmptyShelf label="Combo offers" />;
  return (
    <div className="space-y-3">
      {data.map((c) => (
        <div key={c.id} className="rounded-2xl border border-white/8 bg-white/3 p-4">
          <div className="flex items-center gap-2">
            <h3 className="font-display text-base font-bold text-white">{c.name}</h3>
            {c.is_demo && <DemoBadge />}
          </div>
          <ul className="mt-2 space-y-1 text-sm text-ink-300">
            {(c.items ?? []).map((it) => (
              <li key={it.variant_id}>
                {it.quantity} × {it.product_name}
                {it.variant_label ? ` (${it.variant_label})` : ""}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-lg font-bold text-white">{money(c.combo_price)}</span>
            <s className="text-sm text-ink-400">{money(c.original_total)}</s>
            <span className="text-xs font-bold text-leaf-400">Save {money(c.savings)}</span>
          </div>
          <button className="btn btn-gold btn-sm mt-3 w-full" disabled={busy || !c.available} onClick={() => addCombo(c.id)}>
            {c.available ? "Add combo to cart" : "Currently unavailable"}
          </button>
        </div>
      ))}
    </div>
  );
}

function ServiceInfo({ section }: { section: Section }) {
  const { data } = useApi<ServiceCategory[]>("/api/service-categories", { ttl: 300 });
  const svc = data?.find((s) => s.slug === section.id);
  return (
    <div>
      <div className="grid size-14 place-items-center rounded-2xl bg-leaf-500/15 text-leaf-300">
        <Wrench className="size-7" />
      </div>
      <h3 className="mt-4 font-display text-xl font-bold text-white">{svc?.name ?? section.label}</h3>
      {svc?.description && <p className="mt-2 text-sm leading-relaxed text-ink-300">{svc.description}</p>}
      <ol className="mt-4 space-y-2.5 text-sm text-ivory/90">
        {[
          "Book a slot and tell us the model and the problem.",
          "We examine the device and share an estimate.",
          "Work starts only after you approve the estimate.",
          "Track every status update from your account.",
        ].map((step, i) => (
          <li key={i} className="flex gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-gold-400/15 text-xs font-bold text-gold-200">{i + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      <p className="mt-4 rounded-xl border border-white/8 p-3 text-xs text-ink-300">
        Charges depend on the model and the fault, so they are quoted after diagnosis — an estimate is only an estimate until
        the shop confirms it.
      </p>
      <Link href={`/repairs/book?service=${section.id}`} className="btn btn-gold mt-4 w-full">
        Book this repair
      </Link>
      <Link href="/track" className="btn btn-ghost btn-sm mt-2 w-full">
        Track an existing repair
      </Link>
    </div>
  );
}

export function ShowroomPanel({ dept, section }: { dept: Department; section: Section }) {
  const step = useShowroom((s) => s.step);
  const back = useShowroom((s) => s.back);
  return (
    <div className="flex h-full flex-col">
      <header className="flex items-start gap-3 border-b border-white/8 px-4 pb-3 pt-4">
        <div className="min-w-0 flex-1">
          <p className="eyebrow truncate">{dept.name}</p>
          <h2 className="mt-1 truncate font-display text-xl font-bold text-white">{section.label}</h2>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button onClick={() => step(-1)} className="grid size-9 place-items-center rounded-full hover:bg-white/8" aria-label="Previous section">
            <ChevronLeft className="size-5" />
          </button>
          <button onClick={() => step(1)} className="grid size-9 place-items-center rounded-full hover:bg-white/8" aria-label="Next section">
            <ChevronRight className="size-5" />
          </button>
          <button onClick={back} className="grid size-9 place-items-center rounded-full hover:bg-white/8" aria-label="Close panel">
            <X className="size-5" />
          </button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        {section.kind === "service" ? (
          <ServiceInfo section={section} />
        ) : section.id === "combos" ? (
          <ComboShelf />
        ) : (
          <ProductShelf key={section.id} dept={dept} section={section} />
        )}
      </div>
      {section.kind !== "service" && (
        <footer className="border-t border-white/8 px-4 py-3">
          <Link href={sectionHref(dept, section)} className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-gold-300 hover:text-gold-200">
            Open full page <ArrowUpRight className="size-4" />
          </Link>
        </footer>
      )}
    </div>
  );
}

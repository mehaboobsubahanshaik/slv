"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Box, GitCompareArrows, Heart, MapPin, Minus, Plus, ShieldCheck, ShoppingBag, Star, Store as StoreIcon, Truck } from "lucide-react";
import { PageShell } from "@/components/ui/Page";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { ApiError, api, mediaUrl } from "@/lib/api";
import { dateOnly, money } from "@/lib/format";
import { SITE, telHref, whatsappHref } from "@/lib/site";
import { useCart } from "@/lib/stores/cart";
import { useLists } from "@/lib/stores/lists";
import { toast } from "@/lib/stores/toast";
import type { ProductDetail, ProductListItem, Review, Store, Variant } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { useAuth } from "@/lib/useAuth";
import { ProductCard } from "./ProductCard";
import { DemoBadge, Price } from "./Price";
import { ProductImage } from "./ProductImage";
import { ProductViewer } from "./ProductViewer";

type Image = { id: number; url: string; alt?: string | null };

function Gallery({ product }: { product: ProductDetail }) {
  const images = (product.images ?? []) as Image[];
  const has3d = product.department === "mobiles" || product.department === "gadgets";
  const [view, setView] = useState<number | "3d">(images.length ? 0 : "3d");
  const current = typeof view === "number" ? images[view] : null;
  return (
    <div>
      <div className="card relative aspect-square overflow-hidden bg-ink-850">
        {current ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaUrl(current.url) ?? ""} alt={current.alt ?? product.name} className="size-full object-contain" />
        ) : has3d ? (
          <ProductViewer name={product.name} department={product.department} brandSlug={product.brand?.slug} categorySlug={product.category?.slug} />
        ) : (
          <ProductImage alt={product.name} department={product.department} brand={product.brand?.name} />
        )}
        {product.is_demo && <DemoBadge className="absolute left-3 top-3" />}
      </div>
      {(images.length > 1 || (images.length > 0 && has3d)) && (
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
          {images.map((img, i) => (
            <button
              key={img.id}
              onClick={() => setView(i)}
              className={`size-16 shrink-0 overflow-hidden rounded-xl border bg-ink-850 ${view === i ? "border-gold-400" : "border-white/10"}`}
              aria-label={`Photo ${i + 1}`}
              aria-pressed={view === i}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaUrl(img.url) ?? ""} alt="" className="size-full object-contain" loading="lazy" />
            </button>
          ))}
          {has3d && (
            <button
              onClick={() => setView("3d")}
              className={`grid size-16 shrink-0 place-items-center rounded-xl border bg-ink-850 text-xs font-bold text-gold-200 ${view === "3d" ? "border-gold-400" : "border-white/10"}`}
              aria-pressed={view === "3d"}
            >
              <Box className="size-5" />
              3D
            </button>
          )}
        </div>
      )}
      {images.length === 0 && (
        <p className="mt-2 text-center text-xs text-ink-400">The shop has not added photos of this product yet.</p>
      )}
    </div>
  );
}

function Stars({ value, size = "size-4" }: { value: number; size?: string }) {
  return (
    <span className="inline-flex" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`${size} ${n <= Math.round(value) ? "fill-gold-400 text-gold-400" : "text-ink-500"}`} />
      ))}
    </span>
  );
}

function Reviews({ product }: { product: ProductDetail }) {
  const { signedIn } = useAuth();
  const { data, error, loading, reload } = useApi<Review[]>(`/api/products/${product.slug}/reviews`);
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rating) return toast.error("Please choose a star rating.");
    setBusy(true);
    try {
      await api(`/api/products/${product.slug}/reviews`, { body: { rating, title: title.trim() || null, body: body.trim() || null } });
      toast.success("Thank you — your review was submitted.");
      setOpen(false);
      reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not submit your review.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card p-5 sm:p-6" id="reviews">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold text-white">Customer reviews</h2>
        {signedIn ? (
          <button className="btn btn-outline btn-sm" onClick={() => setOpen((v) => !v)}>
            {open ? "Close" : "Write a review"}
          </button>
        ) : (
          <Link href={`/login?next=/products/${product.slug}`} className="btn btn-ghost btn-sm">
            Sign in to review
          </Link>
        )}
      </div>
      {open && (
        <form onSubmit={submit} className="mt-4 space-y-3 rounded-2xl border border-white/8 p-4">
          <p className="text-xs text-ink-300">Reviews can be posted for products that were delivered to you.</p>
          <div className="flex gap-1" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setRating(n)}>
                <Star className={`size-7 ${n <= rating ? "fill-gold-400 text-gold-400" : "text-ink-500"}`} />
              </button>
            ))}
          </div>
          <input className="field" placeholder="Title (optional)" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea className="field min-h-24" placeholder="Share your experience (optional)" maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />
          <button className="btn btn-gold btn-sm" disabled={busy}>
            {busy ? "Submitting…" : "Submit review"}
          </button>
        </form>
      )}
      <div className="mt-4">
        {loading ? (
          <div className="skeleton h-16" />
        ) : error ? (
          <ErrorState error={error} retry={reload} />
        ) : !data?.length ? (
          <p className="text-sm text-ink-300">No reviews yet.</p>
        ) : (
          <ul className="divide-y divide-white/8">
            {data.map((r) => (
              <li key={r.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Stars value={r.rating} />
                  <span className="text-sm font-semibold text-white">{r.author_name}</span>
                  <span className="text-xs text-ink-400">{dateOnly(r.created_at)}</span>
                </div>
                {r.title && <p className="mt-1.5 text-sm font-semibold text-ivory">{r.title}</p>}
                {r.body && <p className="mt-1 whitespace-pre-line text-sm text-ink-300">{r.body}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export function ProductDetailView({ slug }: { slug: string }) {
  const router = useRouter();
  const { signedIn } = useAuth();
  const { data: p, error, loading, reload } = useApi<ProductDetail>(`/api/products/${slug}`, { ttl: 30 });
  const store = useApi<Store>("/api/store", { ttl: 300 }).data;
  const [variantId, setVariantId] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const add = useCart((s) => s.add);
  const busy = useCart((s) => s.busy);
  const wished = useLists((s) => (p ? s.wishlistIds.includes(p.id) : false));
  const compared = useLists((s) => (p ? s.compareIds.includes(p.id) : false));

  useEffect(() => {
    if (p?.name) document.title = `${p.name} · ${SITE.shortName}`;
  }, [p?.name]);

  if (loading) {
    return (
      <PageShell>
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="skeleton aspect-square" />
          <div className="space-y-4">
            <div className="skeleton h-4 w-24" />
            <div className="skeleton h-9 w-4/5" />
            <div className="skeleton h-8 w-40" />
            <div className="skeleton h-24" />
            <div className="skeleton h-12" />
          </div>
        </div>
      </PageShell>
    );
  }
  if (error || !p) {
    return (
      <PageShell>
        {error?.status === 404 ? (
          <EmptyState
            title="This product is not available"
            body="It may have been removed or the link is incorrect."
            action={
              <Link href="/products" className="btn btn-gold">
                Browse the shop
              </Link>
            }
          />
        ) : (
          <ErrorState error={error ?? "Could not load this product."} retry={reload} />
        )}
      </PageShell>
    );
  }

  const variants = ((p.variants ?? []) as Variant[]).filter((v) => v.is_active !== false);
  const variant = variants.find((v) => v.id === variantId) ?? variants.find((v) => v.is_default) ?? variants[0];
  const maxQty = variant ? Math.max(1, Math.min(variant.stock, 10)) : 1;
  const canBuy = Boolean(p.purchasable && variant?.in_stock);
  const specs = Object.entries((p.specs ?? {}) as Record<string, unknown>).filter(([, v]) => v !== null && v !== "");
  const related = (p.related ?? []) as ProductListItem[];
  const rating = p.rating;

  const addToCart = async (thenCheckout: boolean) => {
    if (!variant) return;
    const ok = await add(p, variant, Math.min(qty, maxQty));
    if (ok && thenCheckout) router.push(signedIn ? "/checkout" : "/login?next=/checkout");
  };

  return (
    <PageShell>
      <nav className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-ink-400" aria-label="Breadcrumb">
        <Link href="/products" className="hover:text-white">Shop</Link>
        <span>/</span>
        <Link href={`/${p.department}`} className="capitalize hover:text-white">{p.department}</Link>
        {p.brand && (
          <>
            <span>/</span>
            <Link href={`/brands/${p.brand.slug}`} className="hover:text-white">{p.brand.name}</Link>
          </>
        )}
      </nav>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-12">
        <Gallery key={p.id} product={p} />

        <div>
          {p.brand && <p className="eyebrow">{p.brand.name}</p>}
          <h1 className="mt-1.5 font-display text-2xl font-extrabold leading-tight text-white sm:text-3xl">{p.name}</h1>
          {p.model && <p className="mt-1 text-sm text-ink-300">Model: {p.model}</p>}
          {rating && (rating.count ?? 0) > 0 && rating.average ? (
            <a href="#reviews" className="mt-2 inline-flex items-center gap-2 text-sm text-ink-300 hover:text-white">
              <Stars value={rating.average} /> {rating.average.toFixed(1)} · {rating.count} review{rating.count === 1 ? "" : "s"}
            </a>
          ) : null}

          <div className="mt-4">
            <Price price={variant?.price ?? p.price} mrp={variant?.mrp ?? p.mrp} discount={variant?.discount_percent ?? p.discount_percent} size="lg" />
            <p className="mt-1 text-xs text-ink-400">Inclusive of all taxes.</p>
          </div>

          <p className={`mt-3 text-sm font-semibold ${p.status === "approved" ? "text-gold-300" : variant?.in_stock ? "text-leaf-400" : "text-red-300"}`}>
            {p.status === "approved"
              ? "Listed in our catalogue — please ask the shop about availability and price."
              : !variant
                ? "Currently unavailable"
                : !variant.in_stock
                  ? "Out of stock"
                  : variant.stock <= 3
                    ? `Only ${variant.stock} left in stock`
                    : "In stock"}
          </p>

          {variants.length > 1 && (
            <div className="mt-5">
              <p className="label">Variant</p>
              <div className="flex flex-wrap gap-2">
                {variants.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => {
                      setVariantId(v.id);
                      setQty(1);
                    }}
                    className={`rounded-xl border px-3.5 py-2 text-left text-sm transition-colors ${
                      variant?.id === v.id ? "border-gold-400 bg-gold-400/12 text-white" : "border-white/12 text-ivory/90 hover:border-white/30"
                    } ${v.in_stock ? "" : "opacity-55"}`}
                    aria-pressed={variant?.id === v.id}
                  >
                    <span className="block font-semibold">{v.label}</span>
                    <span className="block text-xs text-ink-300">{v.in_stock ? money(v.price) : "Out of stock"}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {canBuy && (
            <div className="mt-5 flex items-center gap-3">
              <span className="label !mb-0">Quantity</span>
              <div className="flex items-center rounded-full border border-white/12">
                <button className="grid size-10 place-items-center disabled:opacity-40" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Decrease quantity">
                  <Minus className="size-4" />
                </button>
                <span className="w-8 text-center text-sm font-semibold" aria-live="polite">{Math.min(qty, maxQty)}</span>
                <button className="grid size-10 place-items-center disabled:opacity-40" onClick={() => setQty((q) => Math.min(maxQty, q + 1))} disabled={qty >= maxQty} aria-label="Increase quantity">
                  <Plus className="size-4" />
                </button>
              </div>
            </div>
          )}

          <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
            {canBuy ? (
              <>
                <button className="btn btn-gold btn-lg" disabled={busy} onClick={() => addToCart(false)}>
                  <ShoppingBag className="size-5" /> Add to cart
                </button>
                <button className="btn btn-outline btn-lg" disabled={busy} onClick={() => addToCart(true)}>
                  Buy now
                </button>
              </>
            ) : (
              <>
                <a href={telHref(SITE.phones[0])} className="btn btn-outline btn-lg">Call the shop</a>
                <a href={whatsappHref(`Hi SLV Mobiles, is "${p.name}" available?`)} target="_blank" rel="noopener noreferrer" className="btn btn-leaf btn-lg">
                  Ask on WhatsApp
                </a>
              </>
            )}
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            <button className={`btn btn-ghost ${wished ? "text-red-300" : ""}`} onClick={() => useLists.getState().toggleWishlist(p.id)} aria-pressed={wished}>
              <Heart className="size-4" fill={wished ? "currentColor" : "none"} /> {wished ? "Saved" : "Wishlist"}
            </button>
            <button className={`btn btn-ghost ${compared ? "text-gold-200" : ""}`} onClick={() => useLists.getState().toggleCompare(p.id)} aria-pressed={compared}>
              <GitCompareArrows className="size-4" /> {compared ? "In compare" : "Compare"}
            </button>
          </div>
          {compared && (
            <Link href="/compare" className="mt-2 inline-block text-xs font-semibold uppercase tracking-widest text-gold-300 hover:text-gold-200">
              Open comparison →
            </Link>
          )}

          <ul className="mt-6 space-y-2.5 rounded-2xl border border-white/8 p-4 text-sm text-ivory/90">
            <li className="flex gap-3">
              <StoreIcon className="mt-0.5 size-4 shrink-0 text-gold-300" /> Pick up from the store in Boduppal at no delivery charge.
            </li>
            {store?.delivery?.enabled && (
              <li className="flex gap-3">
                <Truck className="mt-0.5 size-4 shrink-0 text-gold-300" /> Local delivery available — the charge is calculated from the road distance to your address at checkout.
              </li>
            )}
            {p.warranty && (
              <li className="flex gap-3">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-gold-300" /> {p.warranty}
              </li>
            )}
            <li className="flex gap-3">
              <MapPin className="mt-0.5 size-4 shrink-0 text-gold-300" />
              <a href={SITE.mapsUrl} target="_blank" rel="noopener noreferrer" className="hover:text-gold-200">See the shop on Google Maps</a>
            </li>
          </ul>
        </div>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        {p.description && (
          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold text-white">About this product</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-300">{p.description}</p>
          </section>
        )}
        {specs.length > 0 && (
          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold text-white">Specifications</h2>
            <dl className="mt-3 divide-y divide-white/8 text-sm">
              {specs.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[40%_1fr] gap-3 py-2.5">
                  <dt className="text-ink-400">{k.replace(/_/g, " ")}</dt>
                  <dd className="text-ivory">{typeof v === "object" ? JSON.stringify(v) : String(v)}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>

      <div className="mt-6">
        <Reviews product={p} />
      </div>

      {related.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 font-display text-xl font-bold text-white">You may also like</h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
            {related.slice(0, 4).map((r) => (
              <ProductCard key={r.id} product={r} />
            ))}
          </div>
        </section>
      )}
    </PageShell>
  );
}

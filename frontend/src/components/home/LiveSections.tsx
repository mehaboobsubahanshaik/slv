"use client";

import Link from "next/link";
import { ArrowUpRight, Wrench } from "lucide-react";
import { DemoNotice } from "@/components/shop/Catalogue";
import { ProductCard, ProductGridSkeleton } from "@/components/shop/ProductCard";
import type { ProductPage, ServiceCategory } from "@/lib/types";
import { useApi } from "@/lib/useApi";

/** Featured products from the shop's catalogue; hidden entirely when there is nothing to show. */
export function FeaturedProducts() {
  const featured = useApi<ProductPage>("/api/products", { query: { featured: true, page_size: 8 }, ttl: 60 });
  const none = featured.data && featured.data.items.length === 0;
  const latest = useApi<ProductPage>(none ? "/api/products" : null, { query: { sort: "latest", page_size: 8 }, ttl: 60 });
  const source = none ? latest : featured;
  const items = source.data?.items ?? [];

  if (source.error) return null;
  if (!source.loading && items.length === 0) return null;

  return (
    <section className="container-page pb-16 sm:pb-24" aria-labelledby="home-products">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{none ? "Just in" : "Featured"}</p>
          <h2 id="home-products" className="mt-2 font-display text-2xl font-extrabold text-white sm:text-3xl lg:text-4xl">
            {none ? "Latest in the shop" : "Picked by the shop"}
          </h2>
        </div>
        <Link href="/products" className="btn btn-outline btn-sm">
          Shop all <ArrowUpRight className="size-4" />
        </Link>
      </div>
      <DemoNotice />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
        {source.loading ? <ProductGridSkeleton count={4} /> : items.map((p) => <ProductCard key={p.id} product={p} />)}
      </div>
    </section>
  );
}

export function ServiceStrip() {
  const { data, loading } = useApi<ServiceCategory[]>("/api/service-categories", { ttl: 300 });
  if (loading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skeleton h-20" />
        ))}
      </div>
    );
  }
  if (!data?.length) return null;
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {data.map((s) => (
        <li key={s.id}>
          <Link
            href={`/repairs/book?service=${s.slug}`}
            className="flex h-full items-center gap-3.5 rounded-2xl border border-white/8 bg-black/30 p-4 transition-colors hover:border-leaf-400/50"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-leaf-500/15 text-leaf-300">
              <Wrench className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-white">{s.name}</span>
              {s.description && <span className="mt-0.5 line-clamp-2 block text-xs text-ink-300">{s.description}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

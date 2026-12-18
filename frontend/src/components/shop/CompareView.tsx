"use client";

import Link from "next/link";
import { GitCompareArrows, X } from "lucide-react";
import { EmptyState, ErrorState, LoadingBlock } from "@/components/ui/States";
import { COMPARE_MAX, useLists } from "@/lib/stores/lists";
import type { ProductCompare, ProductDetail } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { DemoBadge, Price } from "./Price";
import { stockLabel } from "./ProductCard";
import { ProductImage } from "./ProductImage";

export function CompareView() {
  const ids = useLists((s) => s.compareIds);
  const toggle = useLists((s) => s.toggleCompare);
  const clear = useLists((s) => s.clearCompare);
  const { data, error, loading, reload } = useApi<ProductCompare>(ids.length ? "/api/products/compare" : null, {
    query: { ids: ids.join(",") },
  });

  if (!ids.length) {
    return (
      <EmptyState
        icon={GitCompareArrows}
        title="Nothing to compare yet"
        body={`Tap the compare button on up to ${COMPARE_MAX} products, then come back here.`}
        action={
          <Link href="/mobiles" className="btn btn-gold">
            Browse mobiles
          </Link>
        }
      />
    );
  }
  if (loading) return <LoadingBlock label="Loading comparison…" />;
  if (error) return <ErrorState error={error} retry={reload} />;

  const products = (data?.products ?? []) as ProductDetail[];
  const keys = data?.spec_keys ?? [];
  const specOf = (p: ProductDetail, k: string) => {
    const v = (p.specs as Record<string, unknown> | undefined)?.[k];
    return v === undefined || v === null || v === "" ? "—" : String(v);
  };
  const rows: { label: string; values: string[] }[] = [
    { label: "Brand", values: products.map((p) => p.brand?.name ?? "—") },
    { label: "Availability", values: products.map((p) => stockLabel(p).text) },
    { label: "Variants", values: products.map((p) => ((p.variants ?? []) as { label: string }[]).map((v) => v.label).join(", ") || "—") },
    ...keys.map((k) => ({ label: k.replace(/_/g, " "), values: products.map((p) => specOf(p, k)) })),
    { label: "Warranty", values: products.map((p) => p.warranty ?? "—") },
  ];

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm text-ink-300">
          {products.length} of {COMPARE_MAX} slots used. Rows that differ are highlighted.
        </p>
        <button onClick={clear} className="btn btn-ghost btn-sm">
          Clear all
        </button>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 w-32 bg-ink-900 p-3 text-left text-xs font-semibold uppercase tracking-wider text-ink-400 sm:w-40">Product</th>
              {products.map((p) => (
                <th key={p.id} className="min-w-44 border-l border-white/8 p-3 text-left align-top font-normal">
                  <div className="relative">
                    <button
                      onClick={() => toggle(p.id)}
                      className="absolute right-0 top-0 grid size-7 place-items-center rounded-full bg-white/8 hover:bg-white/15"
                      aria-label={`Remove ${p.name} from comparison`}
                    >
                      <X className="size-4" />
                    </button>
                    <div className="size-24 overflow-hidden rounded-xl bg-ink-850">
                      <ProductImage src={p.image_url} alt={p.name} department={p.department} />
                    </div>
                    <Link href={`/products/${p.slug}`} className="mt-2 block font-semibold leading-snug text-white hover:text-gold-200">
                      {p.name}
                    </Link>
                    {p.is_demo && <DemoBadge className="mt-1 inline-block" />}
                    <div className="mt-1.5">
                      <Price price={p.price} mrp={p.mrp} size="sm" />
                    </div>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const differs = new Set(r.values).size > 1;
              return (
                <tr key={r.label} className="border-t border-white/8">
                  <th scope="row" className="sticky left-0 z-10 bg-ink-900 p-3 text-left text-xs font-semibold capitalize text-ink-300">
                    {r.label}
                  </th>
                  {r.values.map((v, i) => (
                    <td key={i} className={`border-l border-white/8 p-3 align-top ${differs ? "bg-gold-400/6 text-white" : "text-ivory/85"}`}>
                      {v}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

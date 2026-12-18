"use client";

import Link from "next/link";
import { BRANDS } from "@/lib/brands";
import type { Brand } from "@/lib/types";
import { useApi } from "@/lib/useApi";

/** Brand tiles in the same typographic style as the hero plaques (no third-party logo files are used). */
export function BrandGrid({ limit }: { limit?: number }) {
  const { data } = useApi<Brand[]>("/api/brands", { ttl: 300 });
  const counts = new Map((data ?? []).map((b) => [b.slug, b.product_count ?? 0]));
  const brands = limit ? BRANDS.slice(0, limit) : BRANDS;
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7">
      {brands.map((b) => {
        const n = counts.get(b.slug);
        return (
          <li key={b.slug}>
            <Link
              href={`/brands/${b.slug}`}
              className="group flex aspect-[4/3] flex-col items-center justify-center rounded-2xl border border-white/10 p-3 text-center transition-[transform,border-color] duration-300 hover:-translate-y-1 hover:border-gold-400/60"
              style={{ background: b.plaque, color: b.plaqueText }}
            >
              <span className="font-display text-lg font-extrabold leading-tight tracking-tight">{b.label}</span>
              {data && (
                <span className="mt-1 text-[0.68rem] font-semibold opacity-75">
                  {n ? `${n} listed` : "Ask in store"}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

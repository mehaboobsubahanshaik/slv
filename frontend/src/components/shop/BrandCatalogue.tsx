"use client";

import { useEffect } from "react";
import Link from "next/link";
import { brandBySlug } from "@/lib/brands";
import { SITE } from "@/lib/site";
import type { Brand } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { Catalogue } from "./Catalogue";

export function BrandCatalogue({ slug }: { slug: string }) {
  const { data } = useApi<Brand>(`/api/brands/${slug}`, { ttl: 300 });
  const name = data?.name ?? brandBySlug(slug)?.label ?? slug.replace(/-/g, " ");
  useEffect(() => {
    document.title = `${name} · ${SITE.shortName}`;
  }, [name]);
  return (
    <Catalogue fixed={{ brand: slug }} eyebrow="Brand" title={<span className="capitalize">{name}</span>} description={`${name} products available through SLV Mobiles.`}>
      <p className="-mt-3 mb-5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {brandBySlug(slug) && (
          <Link href={`/showroom?dept=mobiles&section=${slug}`} className="font-semibold text-gold-300 hover:text-gold-200">
            See the {name} kiosk in 3D →
          </Link>
        )}
        <Link href="/brands" className="font-semibold text-gold-300 hover:text-gold-200">All brands →</Link>
      </p>
    </Catalogue>
  );
}

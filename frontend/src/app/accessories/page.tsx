import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Catalogue, CatalogueFallback } from "@/components/shop/Catalogue";

export const metadata: Metadata = { title: "Accessories", description: "Covers, screen protectors, chargers, cables, power banks and more." };

export default function AccessoriesPage() {
  return (
    <Suspense fallback={<CatalogueFallback />}>
      <Catalogue fixed={{ department: "accessories" }} eyebrow="Accessories World" title="Mobile accessories" description="Covers, protectors, chargers, cables, power banks and more.">
        <p className="-mt-3 mb-5 text-sm">
          <Link href="/showroom?dept=accessories" className="font-semibold text-gold-300 hover:text-gold-200">See the accessories wall in 3D →</Link>
        </p>
      </Catalogue>
    </Suspense>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Catalogue, CatalogueFallback } from "@/components/shop/Catalogue";

export const metadata: Metadata = { title: "Mobiles", description: "Smartphones from the brands SLV Mobiles deals in." };

export default function MobilesPage() {
  return (
    <Suspense fallback={<CatalogueFallback />}>
      <Catalogue fixed={{ department: "mobiles" }} eyebrow="Mobile World" title="Mobiles" description="Phones across the brands we deal in. Pick a brand or filter by price.">
        <p className="-mt-3 mb-5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <Link href="/showroom?dept=mobiles" className="font-semibold text-gold-300 hover:text-gold-200">Walk through Mobile World in 3D →</Link>
          <Link href="/brands" className="font-semibold text-gold-300 hover:text-gold-200">All brands →</Link>
          <Link href="/compare" className="font-semibold text-gold-300 hover:text-gold-200">Compare phones →</Link>
        </p>
      </Catalogue>
    </Suspense>
  );
}

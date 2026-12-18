import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Catalogue, CatalogueFallback } from "@/components/shop/Catalogue";

export const metadata: Metadata = { title: "Offer zone", description: "Products currently on offer at SLV Mobiles." };

export default function OffersPage() {
  return (
    <Suspense fallback={<CatalogueFallback />}>
      <Catalogue fixed={{ offers: true }} departmentTabs eyebrow="Offers" title="Offer zone" description="Products currently priced below their MRP.">
        <p className="-mt-3 mb-5 text-sm">
          <Link href="/combos" className="font-semibold text-gold-300 hover:text-gold-200">See combo offers →</Link>
        </p>
      </Catalogue>
    </Suspense>
  );
}

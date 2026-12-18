import { Suspense } from "react";
import type { Metadata } from "next";
import { Catalogue, CatalogueFallback } from "@/components/shop/Catalogue";

export const metadata: Metadata = { title: "Best sellers", description: "The most popular products at SLV Mobiles." };

export default function BestSellersPage() {
  return (
    <Suspense fallback={<CatalogueFallback />}>
      <Catalogue fixed={{ sort: "popular" }} departmentTabs eyebrow="Popular" title="Best sellers" description="Sorted by what customers order most on this site." />
    </Suspense>
  );
}

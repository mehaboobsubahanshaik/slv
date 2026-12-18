import { Suspense } from "react";
import type { Metadata } from "next";
import { Catalogue, CatalogueFallback } from "@/components/shop/Catalogue";

export const metadata: Metadata = { title: "Shop all products", description: "Mobiles, accessories and gadgets at SLV Mobiles, Boduppal." };

export default function ProductsPage() {
  return (
    <Suspense fallback={<CatalogueFallback />}>
      <Catalogue departmentTabs eyebrow="Shop" title="All products" description="Browse mobiles, accessories and gadgets. Filter by brand, category, price and availability." />
    </Suspense>
  );
}

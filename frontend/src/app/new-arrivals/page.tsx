import { Suspense } from "react";
import type { Metadata } from "next";
import { Catalogue, CatalogueFallback } from "@/components/shop/Catalogue";

export const metadata: Metadata = { title: "New arrivals", description: "The latest additions to the SLV Mobiles shelves." };

export default function NewArrivalsPage() {
  return (
    <Suspense fallback={<CatalogueFallback />}>
      <Catalogue fixed={{ new_arrivals: true }} departmentTabs eyebrow="Just in" title="New arrivals" description="The latest additions to our shelves." />
    </Suspense>
  );
}

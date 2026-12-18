import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Catalogue, CatalogueFallback } from "@/components/shop/Catalogue";

export const metadata: Metadata = { title: "Gadgets", description: "Smartwatches, earbuds, headphones, speakers and other gadgets." };

export default function GadgetsPage() {
  return (
    <Suspense fallback={<CatalogueFallback />}>
      <Catalogue fixed={{ department: "gadgets" }} eyebrow="Gadget World" title="Gadgets" description="Smartwatches, earbuds, headphones, speakers, tripods and more.">
        <p className="-mt-3 mb-5 text-sm">
          <Link href="/showroom?dept=gadgets" className="font-semibold text-gold-300 hover:text-gold-200">Explore Gadget World in 3D →</Link>
        </p>
      </Catalogue>
    </Suspense>
  );
}

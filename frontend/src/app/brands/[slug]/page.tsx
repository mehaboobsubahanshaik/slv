import { Suspense } from "react";
import type { Metadata } from "next";
import { BrandCatalogue } from "@/components/shop/BrandCatalogue";
import { CatalogueFallback } from "@/components/shop/Catalogue";

export const metadata: Metadata = { title: "Brand" };

async function Brand({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <BrandCatalogue slug={slug} />;
}

export default function BrandPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<CatalogueFallback />}>
      <Brand params={params} />
    </Suspense>
  );
}

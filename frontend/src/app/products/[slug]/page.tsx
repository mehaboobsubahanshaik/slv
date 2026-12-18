import { Suspense } from "react";
import type { Metadata } from "next";
import { ProductDetailView } from "@/components/shop/ProductDetailView";
import { PageShell } from "@/components/ui/Page";

export const metadata: Metadata = { title: "Product" };

async function Product({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ProductDetailView slug={slug} />;
}

export default function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense
      fallback={
        <PageShell>
          <div className="skeleton aspect-[2/1]" />
        </PageShell>
      }
    >
      <Product params={params} />
    </Suspense>
  );
}

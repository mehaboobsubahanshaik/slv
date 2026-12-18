import type { Metadata } from "next";
import { BrandGrid } from "@/components/shop/BrandGrid";
import { PageHeader, PageShell } from "@/components/ui/Page";

export const metadata: Metadata = { title: "Mobile brands", description: "The mobile brands SLV Mobiles deals in." };

export default function BrandsPage() {
  return (
    <PageShell>
      <PageHeader eyebrow="Mobile World" title="Mobile brands" description="Choose a brand to see what is listed in the shop." />
      <BrandGrid />
    </PageShell>
  );
}

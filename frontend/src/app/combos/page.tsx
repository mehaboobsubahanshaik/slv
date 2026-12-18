import type { Metadata } from "next";
import { ComboList } from "@/components/shop/ComboList";
import { DemoNotice } from "@/components/shop/Catalogue";
import { PageHeader, PageShell } from "@/components/ui/Page";

export const metadata: Metadata = { title: "Combo offers", description: "Bundles that cost less together." };

export default function CombosPage() {
  return (
    <PageShell>
      <PageHeader eyebrow="Offers" title="Combo offers" description="Bundles that cost less when bought together. The combo price is applied automatically in your cart." />
      <DemoNotice />
      <ComboList />
    </PageShell>
  );
}

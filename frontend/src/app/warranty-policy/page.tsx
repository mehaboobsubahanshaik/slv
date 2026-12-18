import type { Metadata } from "next";
import { PolicyView } from "@/components/support/ShopInfo";
import { PageHeader, PageShell } from "@/components/ui/Page";

export const metadata: Metadata = { title: "Warranty policy" };

export default function WarrantyPolicyPage() {
  return (
    <PageShell narrow>
      <PageHeader eyebrow="Policies" title="Warranty policy" description="Warranty on products sold and on repairs carried out by the shop." />
      <PolicyView parts={[{ key: "warranty", title: "Warranty policy" }]} />
    </PageShell>
  );
}

import type { Metadata } from "next";
import { PolicyView } from "@/components/support/ShopInfo";
import { PageHeader, PageShell } from "@/components/ui/Page";

export const metadata: Metadata = { title: "Terms & conditions" };

export default function TermsPage() {
  return (
    <PageShell narrow>
      <PageHeader eyebrow="Policies" title="Terms & conditions" description="The terms for buying from and booking services with the shop." />
      <PolicyView parts={[{ key: "terms", title: "Terms and conditions" }]} />
    </PageShell>
  );
}

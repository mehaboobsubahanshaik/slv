import type { Metadata } from "next";
import { CompareView } from "@/components/shop/CompareView";
import { PageHeader, PageShell } from "@/components/ui/Page";

export const metadata: Metadata = { title: "Compare products", description: "Compare up to four products side by side." };

export default function ComparePage() {
  return (
    <PageShell>
      <PageHeader eyebrow="Compare" title="Compare products" description="Put up to four products side by side. Add products with the compare button on any product." />
      <CompareView />
    </PageShell>
  );
}

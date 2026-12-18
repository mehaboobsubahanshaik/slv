import type { Metadata } from "next";
import { CartView } from "@/components/checkout/CartView";
import { PageHeader, PageShell } from "@/components/ui/Page";

export const metadata: Metadata = { title: "Your cart" };

export default function CartPage() {
  return (
    <PageShell>
      <PageHeader eyebrow="Cart" title="Your cart" />
      <CartView />
    </PageShell>
  );
}

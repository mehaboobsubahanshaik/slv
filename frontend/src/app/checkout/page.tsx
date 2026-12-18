import type { Metadata } from "next";
import { CheckoutView } from "@/components/checkout/CheckoutView";
import { PageHeader, PageShell } from "@/components/ui/Page";

// Signed-in page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export const metadata: Metadata = { title: "Checkout" };

export default function CheckoutPage() {
  return (
    <PageShell>
      <PageHeader eyebrow="Checkout" title="Complete your order" />
      <CheckoutView />
    </PageShell>
  );
}

import type { Metadata } from "next";
import { DeliveryCharges, PolicyView } from "@/components/support/ShopInfo";
import { PageHeader, PageShell } from "@/components/ui/Page";

export const metadata: Metadata = { title: "Shipping, cancellation & refunds" };

export default function ShippingRefundPolicyPage() {
  return (
    <PageShell narrow>
      <PageHeader
        eyebrow="Policies"
        title="Shipping, cancellation & refunds"
        description="Delivery, cancelling an order, and returns and refunds."
      />
      <PolicyView
        parts={[
          { key: "shipping", title: "Shipping and delivery policy" },
          { key: "cancellation", title: "Cancellation policy" },
          { key: "returns_refunds", title: "Returns and refunds policy" },
        ]}
        extra={<DeliveryCharges />}
      />
    </PageShell>
  );
}

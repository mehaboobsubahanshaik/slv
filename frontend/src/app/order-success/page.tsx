import { Suspense } from "react";
import type { Metadata } from "next";
import { OrderSuccessView } from "@/components/checkout/OrderSuccessView";
import { PageShell } from "@/components/ui/Page";

// Signed-in page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export const metadata: Metadata = { title: "Order placed" };

export default function OrderSuccessPage() {
  return (
    <PageShell narrow>
      <Suspense fallback={<div className="skeleton mx-auto h-80 max-w-xl" />}>
        <OrderSuccessView />
      </Suspense>
    </PageShell>
  );
}

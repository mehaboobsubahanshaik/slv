import { Suspense } from "react";
import type { Metadata } from "next";
import { OrderDetail } from "@/components/account/OrderDetail";
import { LoadingBlock } from "@/components/ui/States";

// Signed-in page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export const metadata: Metadata = { title: "Order details" };

export default function OrderPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading your order…" />}>
      <OrderDetail />
    </Suspense>
  );
}

import { Suspense } from "react";
import { OrderDetail } from "@/components/admin/orders/OrderDetail";
import { LoadingBlock } from "@/components/ui/States";

// Staff-only page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export default function AdminOrderPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading order…" />}>
      <OrderDetail />
    </Suspense>
  );
}

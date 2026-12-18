import { Suspense } from "react";
import { OrdersList } from "@/components/admin/orders/OrdersList";
import { LoadingBlock } from "@/components/ui/States";

// Staff-only page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <OrdersList />
    </Suspense>
  );
}

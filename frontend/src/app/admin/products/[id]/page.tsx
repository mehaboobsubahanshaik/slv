import { Suspense } from "react";
import { ProductEdit } from "@/components/admin/products/ProductEdit";
import { LoadingBlock } from "@/components/ui/States";

// Staff-only page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export default function AdminProductPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading product…" />}>
      <ProductEdit />
    </Suspense>
  );
}

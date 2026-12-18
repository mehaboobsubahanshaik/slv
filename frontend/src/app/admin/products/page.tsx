import { ProductsList } from "@/components/admin/products/ProductsList";

// Staff-only page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export default function AdminProductsPage() {
  return <ProductsList />;
}

import { OffersPage } from "@/components/admin/offers/OffersPage";

// Staff-only page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export default function AdminOffersPage() {
  return <OffersPage />;
}

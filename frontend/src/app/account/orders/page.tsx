import type { Metadata } from "next";
import { Orders } from "@/components/account/Orders";

// Signed-in page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export const metadata: Metadata = { title: "Your orders" };

export default function OrdersPage() {
  return <Orders />;
}

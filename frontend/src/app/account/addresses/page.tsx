import type { Metadata } from "next";
import { Addresses } from "@/components/account/Addresses";

// Signed-in page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export const metadata: Metadata = { title: "Saved addresses" };

export default function AddressesPage() {
  return <Addresses />;
}

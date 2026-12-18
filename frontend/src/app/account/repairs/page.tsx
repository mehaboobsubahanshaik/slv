import type { Metadata } from "next";
import { Repairs } from "@/components/account/Repairs";

// Signed-in page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export const metadata: Metadata = { title: "Your repairs" };

export default function RepairsPage() {
  return <Repairs />;
}

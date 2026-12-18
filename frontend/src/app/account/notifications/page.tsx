import type { Metadata } from "next";
import { Notifications } from "@/components/account/Notifications";

// Signed-in page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return <Notifications />;
}

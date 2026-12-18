import { Suspense } from "react";
import type { Metadata } from "next";
import { RepairDetail } from "@/components/account/RepairDetail";
import { LoadingBlock } from "@/components/ui/States";

// Signed-in page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export const metadata: Metadata = { title: "Repair details" };

export default function RepairPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading your repair…" />}>
      <RepairDetail />
    </Suspense>
  );
}

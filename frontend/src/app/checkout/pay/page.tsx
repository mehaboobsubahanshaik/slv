import { Suspense } from "react";
import type { Metadata } from "next";
import { PayView } from "@/components/checkout/PayView";
import { PageShell } from "@/components/ui/Page";

// Signed-in page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export const metadata: Metadata = { title: "Payment" };

export default function PayPage() {
  return (
    <PageShell narrow>
      <Suspense fallback={<div className="skeleton mx-auto h-72 max-w-lg" />}>
        <PayView />
      </Suspense>
    </PageShell>
  );
}

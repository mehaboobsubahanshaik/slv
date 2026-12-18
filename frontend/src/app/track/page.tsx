import { Suspense } from "react";
import type { Metadata } from "next";
import { Tracker } from "@/components/support/Tracker";
import { PageHeader, PageShell } from "@/components/ui/Page";
import { LoadingBlock } from "@/components/ui/States";

export const metadata: Metadata = {
  title: "Track an order or repair",
  description: "Check the status of your SLV order or repair with its number and the mobile number used for the booking.",
};

export default function TrackPage() {
  return (
    <PageShell>
      <div className="mx-auto max-w-3xl">
        <PageHeader
          eyebrow="Tracking"
          title="Track an order or repair"
          description="Enter the order or ticket number together with the mobile number used when it was booked."
        />
      </div>
      <Suspense fallback={<LoadingBlock label="Loading the tracker…" />}>
        <Tracker />
      </Suspense>
    </PageShell>
  );
}

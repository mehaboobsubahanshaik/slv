import { Suspense } from "react";
import type { Metadata } from "next";
import { BookingForm } from "@/components/repairs/BookingForm";
import { PageHeader, PageShell } from "@/components/ui/Page";
import { LoadingBlock } from "@/components/ui/States";

export const metadata: Metadata = {
  title: "Book a repair",
  description: "Book a mobile repair with Sri Lakshmi Venkateshwara Mobile Services Centre and follow every status update online.",
};

export default function BookRepairPage() {
  return (
    <PageShell>
      <PageHeader
        eyebrow="Repair & Services Centre"
        title="Book a repair"
        description="Tell us about the device and the problem. The shop checks it, shares an estimate, and starts work only after you approve."
      />
      <Suspense fallback={<LoadingBlock label="Loading the booking form…" />}>
        <BookingForm />
      </Suspense>
    </PageShell>
  );
}

import type { Metadata } from "next";
import { FeedbackForm } from "@/components/support/forms";
import { PageHeader, PageShell, Section } from "@/components/ui/Page";

export const metadata: Metadata = {
  title: "Feedback",
  description: "Tell SLV Mobiles how your purchase or repair went.",
};

export default function FeedbackPage() {
  return (
    <PageShell narrow>
      <PageHeader
        eyebrow="Feedback"
        title="Tell us how it went"
        description="Your feedback goes straight to the shop. It is read by the shop and is not published on this website."
      />
      <Section>
        <FeedbackForm />
      </Section>
    </PageShell>
  );
}

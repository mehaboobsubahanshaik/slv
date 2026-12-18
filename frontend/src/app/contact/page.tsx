import type { Metadata } from "next";
import { ContactForm } from "@/components/support/forms";
import { ContactCard, StoreHours } from "@/components/support/ShopInfo";
import { PageHeader, PageShell, Section } from "@/components/ui/Page";

export const metadata: Metadata = {
  title: "Contact us",
  description: "Call, message or write to Sri Lakshmi Venkateshwara Mobile Services Centre, R.N.S. Colony, Boduppal, Hyderabad.",
};

export default function ContactPage() {
  return (
    <PageShell>
      <PageHeader
        eyebrow="Contact"
        title="Talk to the shop"
        description="Ask about a product, a repair or an order. Write here, or call and message the shop directly."
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Section title="Send a message">
          <ContactForm />
        </Section>
        <div className="space-y-6">
          <ContactCard />
          <StoreHours />
        </div>
      </div>
    </PageShell>
  );
}

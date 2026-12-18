import type { Metadata } from "next";
import Image from "next/image";
import { ContactCard, StoreHours } from "@/components/support/ShopInfo";
import { PageHeader, PageShell } from "@/components/ui/Page";
import { SITE, addressLine } from "@/lib/site";

export const metadata: Metadata = {
  title: "Store location",
  description: `Find ${SITE.legalName}: ${addressLine}.`,
};

export default function StoreLocationPage() {
  return (
    <PageShell>
      <PageHeader
        eyebrow="Visit us"
        title="Store location"
        description={`${SITE.legalName} — ${addressLine}.`}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <figure className="card overflow-hidden">
          <Image
            src="/images/shop-shelves.webp"
            alt="Inside the shop: mobile covers on the wall and shelves of chargers, cables and earphones beside the counter"
            width={1599}
            height={899}
            sizes="(min-width: 1024px) 60vw, 100vw"
            className="h-auto w-full"
            priority
          />
          <figcaption className="px-5 py-3 text-xs text-ink-400">Inside the shop at R.N.S. Colony, Boduppal.</figcaption>
        </figure>
        <div className="space-y-6">
          <ContactCard heading="Address and directions" />
          <StoreHours />
          <p className="text-xs text-ink-400">
            &ldquo;Open in Google Maps&rdquo; opens the shop&apos;s own map link in a new tab for directions from where you are.
          </p>
        </div>
      </div>
    </PageShell>
  );
}

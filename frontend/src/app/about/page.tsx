import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Box, Cable, Smartphone, Signal, Wrench } from "lucide-react";
import { ContactCard, StoreHours } from "@/components/support/ShopInfo";
import { PageShell } from "@/components/ui/Page";
import { SITE, addressLine } from "@/lib/site";

export const metadata: Metadata = {
  title: "About SLV",
  description: `${SITE.legalName} — mobile sales and services at ${addressLine}.`,
};

/* Everything on this page is taken from the shop's own board, visiting card and
   photos. Nothing about history, awards or customer numbers is claimed. */
const OFFERINGS = [
  {
    icon: Smartphone,
    title: "Mobile sales",
    body: "Smartphones across the brands on the shop's board — iPhone, Samsung, Vivo, Oppo, Redmi, Pixel, realme, Motorola, iQOO, OnePlus, Infinix and Lenovo.",
    href: "/mobiles",
    cta: "Browse mobiles",
  },
  {
    icon: Cable,
    title: "Accessories",
    body: "Mobile covers, chargers, cables, earphones, and UV, front and back skins for edge mobiles and tabs.",
    href: "/accessories",
    cta: "Browse accessories",
  },
  {
    icon: Wrench,
    title: "Mobile services",
    body: "Repairs and servicing at the shop's counter. Book online and follow the repair from your account.",
    href: "/repairs",
    cta: "Repair services",
  },
  {
    icon: Signal,
    title: "Recharges",
    body: "Mobile recharges are done at the shop. You can send a recharge request from this website.",
    href: "/recharge",
    cta: "Recharge enquiry",
  },
] as const;

export default function AboutPage() {
  return (
    <PageShell>
      <header className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <p className="eyebrow">About</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold leading-tight text-white sm:text-4xl lg:text-5xl">
            {SITE.legalName}
          </h1>
          <p className="mt-2 font-display text-lg font-semibold text-gold-200">{SITE.brand}</p>
          <p className="mt-4 max-w-xl text-ink-300 sm:text-lg">
            A mobile sales and services shop at {addressLine}. Phones, accessories and gadgets are sold over the counter, and
            mobiles are repaired and serviced in the shop.
          </p>
          <p className="mt-3 max-w-xl text-ink-300">
            This website is the shop&apos;s online counter: browse what is in stock, walk through the 3D showroom, order for
            delivery or pickup, and book and track repairs.
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link href="/showroom" className="btn btn-gold">
              <Box className="size-4" /> Enter the 3D showroom
            </Link>
            <Link href="/contact" className="btn btn-outline">
              Contact the shop
            </Link>
          </div>
        </div>
        <figure className="card overflow-hidden">
          <Image
            src="/images/shop-shelves.webp"
            alt="Inside the shop: mobile covers hanging on the wall and shelves of chargers, cables and earphones next to the counter"
            width={1599}
            height={899}
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="h-auto w-full"
            priority
          />
        </figure>
      </header>

      <section className="mt-14" aria-labelledby="offer-title">
        <p className="eyebrow">Sales &amp; services</p>
        <h2 id="offer-title" className="mt-1 font-display text-2xl font-bold text-white">
          What the shop does
        </h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {OFFERINGS.map((o) => (
            <li key={o.title} className="card flex gap-4 p-5">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-gold-400/10 text-gold-300">
                <o.icon className="size-6" strokeWidth={1.6} />
              </span>
              <div>
                <h3 className="font-display text-lg font-bold text-white">{o.title}</h3>
                <p className="mt-1 text-sm text-ink-300">{o.body}</p>
                <Link href={o.href} className="mt-2 inline-block text-xs font-semibold uppercase tracking-widest text-gold-300 hover:text-gold-200">
                  {o.cta}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-14" aria-labelledby="photos-title">
        <p className="eyebrow">The shop</p>
        <h2 id="photos-title" className="mt-1 font-display text-2xl font-bold text-white">
          Photos from the counter
        </h2>
        <div className="mt-5 grid gap-4 md:grid-cols-[minmax(0,0.62fr)_minmax(0,1fr)]">
          <figure className="card overflow-hidden">
            <Image
              src="/images/shop-counter.webp"
              alt="The shop counter with the SLV board listing sales and services, accessories and the phone brands stocked"
              width={899}
              height={1599}
              sizes="(min-width: 768px) 38vw, 100vw"
              className="h-auto w-full"
            />
            <figcaption className="px-4 py-3 text-xs text-ink-400">The counter and the shop&apos;s board.</figcaption>
          </figure>
          <div className="grid content-start gap-4">
            <figure className="card overflow-hidden">
              <Image
                src="/images/shop-card.webp"
                alt="The shop's visiting card: Sri Lakshmi Venkateshwara Mobile Services Centre, Sales and Services, R.N.S. Colony, Near Bus Stop, Boduppal, Hyderabad"
                width={1400}
                height={752}
                sizes="(min-width: 768px) 60vw, 100vw"
                className="h-auto w-full"
              />
              <figcaption className="px-4 py-3 text-xs text-ink-400">The shop&apos;s visiting card.</figcaption>
            </figure>
            <ContactCard />
            <StoreHours />
          </div>
        </div>
      </section>
    </PageShell>
  );
}

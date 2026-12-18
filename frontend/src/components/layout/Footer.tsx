import Link from "next/link";
import { MapPin, MessageCircle, Phone } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { SITE, addressLine, telHref, whatsappHref } from "@/lib/site";

const COLUMNS = [
  {
    title: "Shop",
    links: [
      ["/showroom", "3D Showroom"],
      ["/mobiles", "Mobiles"],
      ["/accessories", "Accessories"],
      ["/gadgets", "Gadgets"],
      ["/new-arrivals", "New arrivals"],
      ["/best-sellers", "Best sellers"],
      ["/offers", "Offer zone"],
      ["/combos", "Combo offers"],
    ],
  },
  {
    title: "Services",
    links: [
      ["/repairs", "Repair services"],
      ["/repairs/book", "Book a repair"],
      ["/track", "Track order or repair"],
      ["/compare", "Compare phones"],
      ["/brands", "Mobile brands"],
      ["/recharge", "Recharge enquiry"],
    ],
  },
  {
    title: "SLV",
    links: [
      ["/about", "About SLV"],
      ["/contact", "Contact us"],
      ["/store-location", "Store location"],
      ["/faqs", "FAQs"],
      ["/privacy-policy", "Privacy policy"],
      ["/terms", "Terms & conditions"],
      ["/shipping-refund-policy", "Shipping & refunds"],
      ["/warranty-policy", "Warranty policy"],
    ],
  },
] as const;

export function Footer() {
  return (
    <footer className="relative mt-24 border-t border-white/8 bg-ink-900">
      <div className="pointer-events-none absolute inset-x-0 -top-px h-px bg-gradient-to-r from-transparent via-gold-400/60 to-transparent" />
      <div className="container-page grid gap-10 py-14 md:grid-cols-[1.3fr_repeat(3,1fr)]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-ink-300">{SITE.legalName}. Sales &amp; services.</p>
          <ul className="mt-5 space-y-3 text-sm text-ivory/90">
            <li className="flex gap-3">
              <MapPin className="mt-0.5 size-4 shrink-0 text-gold-400" />
              <a href={SITE.mapsUrl} target="_blank" rel="noopener noreferrer" className="hover:text-gold-200">
                {addressLine}, {SITE.address.country}
              </a>
            </li>
            {SITE.phones.map((p) => (
              <li key={p} className="flex gap-3">
                <Phone className="mt-0.5 size-4 shrink-0 text-gold-400" />
                <a href={telHref(p)} className="hover:text-gold-200">
                  +91 {p}
                </a>
              </li>
            ))}
            <li className="flex gap-3">
              <MessageCircle className="mt-0.5 size-4 shrink-0 text-leaf-400" />
              <a href={whatsappHref("Hi SLV Mobiles, I have an enquiry.")} target="_blank" rel="noopener noreferrer" className="hover:text-leaf-300">
                WhatsApp enquiry
              </a>
            </li>
          </ul>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="eyebrow mb-4">{col.title}</h2>
            <ul className="space-y-2.5 text-sm">
              {col.links.map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="text-ink-300 transition-colors hover:text-white">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-white/6">
        <div className="container-page flex flex-col items-center justify-between gap-2 py-5 text-xs text-ink-400 sm:flex-row">
          <p>
            © <span suppressHydrationWarning>2026</span> {SITE.legalName}. All rights reserved.
          </p>
          <p className="tracking-[0.2em] text-gold-500/80">SLV AND PRO BY RAMANA</p>
        </div>
      </div>
    </footer>
  );
}

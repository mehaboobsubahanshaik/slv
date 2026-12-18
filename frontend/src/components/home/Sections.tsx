import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight,
  BadgePercent,
  Box,
  Cable,
  DoorOpen,
  LayoutDashboard,
  MapPin,
  MessageCircle,
  MousePointerClick,
  Phone,
  ShoppingBag,
  Smartphone,
  Store,
  Watch,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { BrandGrid } from "@/components/shop/BrandGrid";
import { DEPARTMENTS, type DepartmentId } from "@/lib/departments";
import { SITE, addressLine, telHref, whatsappHref } from "@/lib/site";
import { FeaturedProducts, ServiceStrip } from "./LiveSections";
import { Reveal } from "./Reveal";

const DEPT_ICONS: Record<DepartmentId, LucideIcon> = {
  repairs: Wrench,
  accessories: Cable,
  mobiles: Smartphone,
  gadgets: Watch,
  offers: BadgePercent,
};

function Heading({ eyebrow, title, body, action }: { eyebrow: string; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="mt-2 font-display text-2xl font-extrabold leading-tight text-white sm:text-3xl lg:text-4xl">{title}</h2>
        {body && <p className="mt-3 text-ink-300">{body}</p>}
      </div>
      {action}
    </div>
  );
}

const JOURNEY: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: DoorOpen, title: "Welcome entrance", body: "The SLV logo opens the doors and our ambassador presents every brand we deal in." },
  { icon: Store, title: "Main showroom", body: "Step into the hall and look around the five departments from the central hub." },
  { icon: Box, title: "Explore departments", body: "Glide to Mobile World, Accessories, Gadgets, the Repair Centre or Offers." },
  { icon: MousePointerClick, title: "Interact with products", body: "Tap a kiosk or shelf to see what is listed, with price, variants and stock." },
  { icon: ShoppingBag, title: "Purchase or book a service", body: "Add to cart and check out, or book a repair slot for your phone." },
  { icon: LayoutDashboard, title: "Your dashboard", body: "Follow orders and repair status, manage addresses and your wishlist." },
];

export function HomeSections() {
  return (
    <div className="relative z-10 bg-ink-950">
      {/* departments */}
      <section className="container-page py-16 sm:py-24" aria-labelledby="home-departments">
        <Reveal>
          <Heading
            eyebrow="Inside the showroom"
            title="Five departments, one roof"
            body="Walk through them in 3D or open any department as a regular page."
            action={
              <Link href="/showroom" className="btn btn-gold">
                <Box className="size-4" /> Enter 3D showroom
              </Link>
            }
          />
        </Reveal>
        <ul id="home-departments" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {DEPARTMENTS.map((d, i) => {
            const Icon = DEPT_ICONS[d.id];
            return (
              <Reveal as="li" key={d.id} delay={i * 0.06}>
                <article className="card group relative flex h-full flex-col overflow-hidden p-5 transition-[transform,border-color] duration-300 hover:-translate-y-1 hover:border-gold-400/45">
                  <span
                    className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-50"
                    style={{ background: d.accent }}
                  />
                  <span className="grid size-12 place-items-center rounded-2xl bg-white/5 text-gold-300">
                    <Icon className="size-6" strokeWidth={1.6} />
                  </span>
                  <h3 className="mt-4 font-display text-lg font-bold text-white">{d.name}</h3>
                  <p className="mt-1.5 flex-1 text-sm text-ink-300">{d.blurb}</p>
                  <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold uppercase tracking-widest">
                    <Link href={`/showroom?dept=${d.id}`} className="text-gold-300 hover:text-gold-200">
                      View in 3D
                    </Link>
                    <Link href={d.href} className="text-ivory/80 hover:text-white">
                      Open page
                    </Link>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </ul>
      </section>

      {/* journey */}
      <section className="border-y border-white/6 bg-ink-900/60 py-16 sm:py-24">
        <div className="container-page">
          <Reveal>
            <Heading eyebrow="How it works" title="From the entrance to your doorstep" />
          </Reveal>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {JOURNEY.map((s, i) => (
              <Reveal as="li" key={s.title} delay={i * 0.05}>
                <div className="flex h-full gap-4 rounded-2xl border border-white/8 p-5">
                  <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl bg-gold-400/10 text-gold-300">
                    <s.icon className="size-6" strokeWidth={1.6} />
                    <span className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-gold-400 text-[0.65rem] font-bold text-black">{i + 1}</span>
                  </span>
                  <div>
                    <h3 className="font-display text-base font-bold text-white">{s.title}</h3>
                    <p className="mt-1 text-sm text-ink-300">{s.body}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* brands */}
      <section className="container-page py-16 sm:py-24">
        <Reveal>
          <Heading
            eyebrow="Mobile World"
            title="Every brand on one wall"
            action={
              <Link href="/brands" className="btn btn-outline btn-sm">
                All brands <ArrowUpRight className="size-4" />
              </Link>
            }
          />
        </Reveal>
        <Reveal>
          <BrandGrid />
        </Reveal>
      </section>

      {/* live products */}
      <FeaturedProducts />

      {/* repairs */}
      <section className="border-y border-white/6 bg-[radial-gradient(80%_120%_at_0%_0%,rgba(31,165,106,0.14),transparent_60%)] py-16 sm:py-24">
        <div className="container-page">
          <Reveal>
            <Heading
              eyebrow="Repair & Services Centre"
              title="Phone trouble? Book a repair"
              body="Tell us the model and the problem, get an estimate after diagnosis, and follow every status update online."
              action={
                <div className="flex flex-wrap gap-2">
                  <Link href="/repairs/book" className="btn btn-gold">
                    Book a repair
                  </Link>
                  <Link href="/track" className="btn btn-outline">
                    Track a repair
                  </Link>
                </div>
              }
            />
          </Reveal>
          <ServiceStrip />
        </div>
      </section>

      {/* about + visit */}
      <section className="container-page py-16 sm:py-24">
        <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <Reveal>
            <div className="grid grid-cols-[1.55fr_1fr] gap-3">
              <div className="relative aspect-[16/11] overflow-hidden rounded-3xl border border-white/8">
                <Image src="/images/shop-shelves.webp" alt="Accessory shelves inside the SLV Mobiles shop" fill sizes="(min-width:1024px) 34vw, 60vw" className="object-cover" />
              </div>
              <div className="relative overflow-hidden rounded-3xl border border-white/8">
                <Image src="/images/shop-counter.webp" alt="The counter inside the SLV Mobiles shop" fill sizes="(min-width:1024px) 22vw, 38vw" className="object-cover" />
              </div>
            </div>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="eyebrow">Visit us</p>
            <h2 className="mt-2 font-display text-2xl font-extrabold leading-tight text-white sm:text-3xl lg:text-4xl">{SITE.legalName}</h2>
            <p className="mt-3 text-ink-300">Mobile sales, accessories, gadgets and repair services in Boduppal, Hyderabad.</p>
            <ul className="mt-6 space-y-3.5 text-sm">
              <li className="flex gap-3">
                <MapPin className="mt-0.5 size-5 shrink-0 text-gold-300" />
                <span className="text-ivory">{addressLine}</span>
              </li>
              <li className="flex gap-3">
                <Phone className="mt-0.5 size-5 shrink-0 text-gold-300" />
                <span className="flex flex-wrap gap-x-4">
                  {SITE.phones.map((p) => (
                    <a key={p} href={telHref(p)} className="text-ivory hover:text-gold-200">
                      {p}
                    </a>
                  ))}
                </span>
              </li>
            </ul>
            <div className="mt-7 flex flex-wrap gap-2.5">
              <a href={SITE.mapsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-gold">
                <MapPin className="size-4" /> Open in Google Maps
              </a>
              <a href={whatsappHref("Hi SLV Mobiles, I have an enquiry.")} target="_blank" rel="noopener noreferrer" className="btn btn-leaf">
                <MessageCircle className="size-4" /> WhatsApp
              </a>
              <Link href="/about" className="btn btn-ghost">
                About SLV
              </Link>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}

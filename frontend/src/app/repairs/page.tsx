import type { Metadata } from "next";
import Link from "next/link";
import { Box, ClipboardList, MessageCircle, Phone, Search, Wrench } from "lucide-react";
import { ServiceGrid } from "@/components/repairs/ServiceGrid";
import { PageShell } from "@/components/ui/Page";
import { SITE, addressLine, telHref, whatsappHref } from "@/lib/site";

export const metadata: Metadata = {
  title: "Mobile repair services",
  description:
    "Screen, battery, charging port, speaker, camera and software repairs at Sri Lakshmi Venkateshwara Mobile Services Centre, Boduppal. Book online and track your repair.",
};

const STEPS = [
  {
    title: "Book",
    body: "Choose the service, tell us the model and describe the problem. Photos are welcome.",
  },
  {
    title: "Diagnosis",
    body: "The technician examines the device and finds out what is actually wrong.",
  },
  {
    title: "Estimate",
    body: "You receive the estimate in your account. Work starts only after you approve it.",
  },
  {
    title: "Repair and pickup",
    body: "Follow each status update online and collect the device when it is marked ready.",
  },
];

export default function RepairsPage() {
  return (
    <PageShell>
      <header className="relative overflow-hidden rounded-3xl border border-white/8 bg-[radial-gradient(120%_120%_at_0%_0%,rgba(31,165,106,0.22),transparent_55%),radial-gradient(90%_120%_at_100%_100%,rgba(226,184,87,0.14),transparent_60%)] p-6 sm:p-10">
        <p className="eyebrow">Repair &amp; Services Centre</p>
        <h1 className="mt-2 max-w-2xl font-display text-3xl font-extrabold leading-tight text-white sm:text-4xl lg:text-5xl">
          Mobile repairs you can follow step by step
        </h1>
        <p className="mt-3 max-w-2xl text-ink-300 sm:text-lg">
          Book a repair with {SITE.legalName}, approve the estimate before any work starts, and track the device until it is
          ready.
        </p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link href="/repairs/book" className="btn btn-gold btn-lg">
            <Wrench className="size-5" /> Book a repair
          </Link>
          <Link href="/track" className="btn btn-outline btn-lg">
            <Search className="size-5" /> Track a repair
          </Link>
          <Link href="/showroom?dept=repairs" className="btn btn-ghost btn-lg">
            <Box className="size-5" /> See it in the 3D showroom
          </Link>
        </div>
      </header>

      <section className="mt-12" aria-labelledby="services-title">
        <div className="mb-5">
          <p className="eyebrow">Services</p>
          <h2 id="services-title" className="mt-1 font-display text-2xl font-bold text-white">
            What we repair
          </h2>
        </div>
        <ServiceGrid />
      </section>

      <section className="mt-14" aria-labelledby="how-title">
        <div className="mb-5">
          <p className="eyebrow">How it works</p>
          <h2 id="how-title" className="mt-1 font-display text-2xl font-bold text-white">
            From booking to pickup
          </h2>
        </div>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card p-5">
              <span className="grid size-9 place-items-center rounded-full bg-gold-400/15 font-display text-sm font-bold text-gold-200">
                {i + 1}
              </span>
              <h3 className="mt-3 font-display text-lg font-bold text-white">{s.title}</h3>
              <p className="mt-1.5 text-sm text-ink-300">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-14 grid gap-4 lg:grid-cols-2">
        <div className="card p-6">
          <ClipboardList className="size-7 text-gold-300" strokeWidth={1.5} />
          <h2 className="mt-3 font-display text-xl font-bold text-white">About charges and timing</h2>
          <ul className="mt-3 space-y-2.5 text-sm text-ink-300">
            <li>
              Repair charges depend on the model and the fault, so no fixed price list is shown here. The shop quotes after
              checking the device.
            </li>
            <li>The estimate is shared in your account. Nothing is repaired without your approval.</li>
            <li>How long a repair takes depends on the fault and on parts — the shop tells you the expected date once it knows.</li>
            <li>If you decline the estimate, the device is returned to you unrepaired.</li>
          </ul>
        </div>
        <div className="card p-6">
          <Phone className="size-7 text-leaf-300" strokeWidth={1.5} />
          <h2 className="mt-3 font-display text-xl font-bold text-white">Prefer to talk first?</h2>
          <p className="mt-3 text-sm text-ink-300">
            Call or message the shop, or walk in: {addressLine}.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {SITE.phones.map((p) => (
              <a key={p} href={telHref(p)} className="btn btn-outline">
                <Phone className="size-4" /> {p}
              </a>
            ))}
            <a
              href={whatsappHref("Hi SLV Mobiles, I need help with a mobile repair.")}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-leaf"
            >
              <MessageCircle className="size-4" /> WhatsApp
            </a>
          </div>
        </div>
      </section>
    </PageShell>
  );
}

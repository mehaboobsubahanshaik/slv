"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Clock, FileText, HelpCircle, MapPin, MessageCircle, Phone } from "lucide-react";
import { ErrorState, LoadingBlock } from "@/components/ui/States";
import { money } from "@/lib/format";
import { SITE, addressLine, telHref, whatsappHref } from "@/lib/site";
import type { Store } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const useStore = () => useApi<Store>("/api/store", { ttl: 120 });

/* --------------------------------------------------------------------------
   Contact card — address and numbers come from the shop's signage; the live
   values from the admin settings replace them once loaded.
   -------------------------------------------------------------------------- */
export function ContactCard({ heading = "Visit or call the shop" }: { heading?: string }) {
  const { data } = useStore();
  const phones = data?.phones?.length ? data.phones : [...SITE.phones];
  const address = data?.address || `${addressLine}, ${SITE.address.country}`;
  const mapsUrl = data?.maps_url || SITE.mapsUrl;
  const hello = "Hi SLV Mobiles, I have an enquiry.";
  // the admin can set a dedicated WhatsApp number; otherwise the site-wide one is used
  const whatsapp = data?.whatsapp ? `https://wa.me/91${data.whatsapp}?text=${encodeURIComponent(hello)}` : whatsappHref(hello);
  return (
    <div className="card p-5 sm:p-6">
      <h2 className="font-display text-lg font-bold text-white">{heading}</h2>
      <p className="mt-1 text-sm font-semibold text-gold-200">{data?.business_name || SITE.legalName}</p>
      <ul className="mt-4 space-y-3 text-sm text-ink-300">
        <li className="flex gap-3">
          <MapPin className="mt-0.5 size-4 shrink-0 text-gold-400" />
          <span>{address}</span>
        </li>
        {phones.map((p) => (
          <li key={p} className="flex gap-3">
            <Phone className="mt-0.5 size-4 shrink-0 text-gold-400" />
            <a href={telHref(p)} className="hover:text-white">
              +91 {p}
            </a>
          </li>
        ))}
        {data?.email && (
          <li className="flex gap-3">
            <FileText className="mt-0.5 size-4 shrink-0 text-gold-400" />
            <a href={`mailto:${data.email}`} className="break-all hover:text-white">
              {data.email}
            </a>
          </li>
        )}
      </ul>
      <div className="mt-5 flex flex-wrap gap-2">
        <a href={telHref(phones[0])} className="btn btn-outline btn-sm">
          <Phone className="size-4" /> Call
        </a>
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-leaf btn-sm"
        >
          <MessageCircle className="size-4" /> WhatsApp
        </a>
        <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
          <MapPin className="size-4" /> Open in Google Maps
        </a>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------------------
   Opening hours — shown only when the shop has entered them.
   -------------------------------------------------------------------------- */
type HoursRow = { label: string | null; value: string };

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null);

function hoursRows(hours: unknown): HoursRow[] {
  if (hours == null) return [];
  const plain = text(hours);
  if (plain) return plain.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((value) => ({ label: null, value }));
  const rowFrom = (entry: unknown, fallbackLabel: string | null): HoursRow | null => {
    const direct = text(entry);
    if (direct) return { label: fallbackLabel, value: direct };
    if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      const o = entry as Record<string, unknown>;
      if (o.closed === true) return { label: text(o.day) ?? text(o.days) ?? text(o.label) ?? fallbackLabel, value: "Closed" };
      const label = text(o.day) ?? text(o.days) ?? text(o.label) ?? fallbackLabel;
      const span = text(o.hours) ?? text(o.time) ?? text(o.value);
      const open = text(o.open) ?? text(o.opens) ?? text(o.from);
      const close = text(o.close) ?? text(o.closes) ?? text(o.to);
      const value = span ?? (open && close ? `${open} – ${close}` : null);
      return value ? { label, value } : null;
    }
    return null;
  };
  if (Array.isArray(hours)) return hours.map((h) => rowFrom(h, null)).filter((r): r is HoursRow => r !== null);
  if (typeof hours === "object") {
    return Object.entries(hours as Record<string, unknown>)
      .map(([k, v]) => rowFrom(v, k.replace(/[_-]+/g, " ")))
      .filter((r): r is HoursRow => r !== null);
  }
  return [];
}

export function StoreHours() {
  const { data, loading } = useStore();
  if (loading) return <div className="card skeleton h-28" aria-hidden />;
  const rows = hoursRows(data?.hours);
  return (
    <div className="card p-5 sm:p-6">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
        <Clock className="size-5 text-gold-300" /> Opening hours
      </h2>
      {rows.length ? (
        <dl className="mt-3 space-y-1.5 text-sm">
          {rows.map((r, i) => (
            <div key={i} className="flex justify-between gap-4">
              {r.label && <dt className="capitalize text-ink-300">{r.label}</dt>}
              <dd className={r.label ? "text-right text-ivory" : "text-ivory"}>{r.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-3 text-sm text-ink-300">
          The shop has not published its opening hours here yet. Please call before you visit:{" "}
          <a href={telHref(SITE.phones[0])} className="font-semibold text-gold-300 hover:text-gold-200">
            +91 {SITE.phones[0]}
          </a>
          .
        </p>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------------
   FAQs — written by the shop in the admin settings.
   -------------------------------------------------------------------------- */
export function FaqList() {
  const { data, error, loading, reload } = useStore();
  if (loading) return <LoadingBlock label="Loading questions…" />;
  if (error) return <ErrorState error={error} retry={reload} />;
  const faqs = (data?.faqs ?? [])
    .map((f) => ({
      q: text(f.question) ?? text(f.q) ?? text(f.title),
      a: text(f.answer) ?? text(f.a) ?? text(f.body),
    }))
    .filter((f): f is { q: string; a: string } => Boolean(f.q && f.a));

  if (!faqs.length) {
    return (
      <div className="card flex flex-col items-center px-6 py-12 text-center">
        <HelpCircle className="size-10 text-gold-300" strokeWidth={1.5} />
        <p className="mt-3 font-display text-lg font-bold text-white">No questions have been published yet</p>
        <p className="mt-2 max-w-md text-sm text-ink-300">
          The shop has not added answers here so far. Ask your question directly and the shop will get back to you.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/contact" className="btn btn-gold">
            Ask a question
          </Link>
          <a href={telHref(SITE.phones[0])} className="btn btn-outline">
            <Phone className="size-4" /> Call the shop
          </a>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-2.5">
      {faqs.map((f, i) => (
        <details key={i} className="card group p-0 open:border-gold-400/35">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold text-white [&::-webkit-details-marker]:hidden">
            {f.q}
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white/8 text-gold-300 transition-transform group-open:rotate-45" aria-hidden>
              +
            </span>
          </summary>
          <p className="whitespace-pre-line px-5 pb-5 text-sm leading-relaxed text-ink-300">{f.a}</p>
        </details>
      ))}
    </div>
  );
}

/* --------------------------------------------------------------------------
   Policies — the shop's own wording from the admin settings. Nothing is
   written on the shop's behalf: an unpublished policy says so.
   -------------------------------------------------------------------------- */
export type PolicyPart = { key: string; title: string };

function PolicyText({ body }: { body: string }) {
  const blocks = body.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return (
    <>
      {blocks.map((b, i) => {
        const lines = b.split("\n").map((l) => l.trim());
        if (lines.length > 1 && lines.every((l) => /^[-*•]\s+/.test(l))) {
          return (
            <ul key={i} className="my-3 space-y-1">
              {lines.map((l, j) => (
                <li key={j}>{l.replace(/^[-*•]\s+/, "")}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i} className="my-3 whitespace-pre-line">
            {b}
          </p>
        );
      })}
    </>
  );
}

function Unpublished({ what }: { what: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/3 p-5 text-sm text-ink-300" role="status">
      <p className="font-semibold text-white">The shop has not published its {what} here yet.</p>
      <p className="mt-1.5">
        Until it does, please ask the shop directly before you buy or book — call{" "}
        <a href={telHref(SITE.phones[0])} className="font-semibold text-gold-300 hover:text-gold-200">
          +91 {SITE.phones[0]}
        </a>{" "}
        or{" "}
        <Link href="/contact" className="font-semibold text-gold-300 hover:text-gold-200">
          send a message
        </Link>
        .
      </p>
    </div>
  );
}

export function PolicyView({ parts, extra }: { parts: PolicyPart[]; extra?: ReactNode }) {
  const { data, error, loading, reload } = useStore();
  if (loading) return <LoadingBlock label="Loading…" />;
  if (error) return <ErrorState error={error} retry={reload} />;
  const policies = data?.policies ?? {};
  const single = parts.length === 1;
  return (
    <div className="space-y-8">
      {parts.map((p) => {
        const body = (policies[p.key] ?? "").trim();
        return (
          <section key={p.key} className="prose-slv" aria-label={p.title}>
            {!single && <h2 className="mt-0">{p.title}</h2>}
            {body ? <PolicyText body={body} /> : <Unpublished what={p.title.toLowerCase()} />}
          </section>
        );
      })}
      {extra}
    </div>
  );
}

/** The delivery charges the server applies at checkout (set by the shop in admin settings). */
export function DeliveryCharges() {
  const { data } = useStore();
  const d = data?.delivery;
  if (!d) return null;
  if (!d.enabled) {
    return (
      <section className="card p-5 text-sm text-ink-300">
        <h2 className="font-display text-lg font-bold text-white">Home delivery</h2>
        <p className="mt-2">Home delivery is switched off at the moment. Orders can be collected from the shop.</p>
      </section>
    );
  }
  const slabs = d.slabs ?? [];
  const beyond = d.beyond_last_slab as { mode?: unknown; charge?: unknown } | undefined;
  const last = slabs.length ? slabs[slabs.length - 1].up_to_km : null;
  return (
    <section className="card p-5">
      <h2 className="font-display text-lg font-bold text-white">Current delivery charges</h2>
      <p className="mt-1 text-sm text-ink-300">
        Set by the shop and applied at checkout from the road distance between the shop and your address.
      </p>
      {slabs.length > 0 && (
        <table className="mt-4 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-ink-400">
              <th scope="col" className="py-2 font-semibold">
                Road distance
              </th>
              <th scope="col" className="py-2 text-right font-semibold">
                Charge
              </th>
            </tr>
          </thead>
          <tbody>
            {slabs.map((s, i) => (
              <tr key={s.up_to_km} className="border-b border-white/6">
                <td className="py-2 text-ivory">
                  {i === 0 ? `Up to ${s.up_to_km} km` : `${slabs[i - 1].up_to_km} – ${s.up_to_km} km`}
                </td>
                <td className="py-2 text-right font-semibold text-white">{s.charge > 0 ? money(s.charge) : "Free"}</td>
              </tr>
            ))}
            {last !== null && (
              <tr>
                <td className="py-2 text-ivory">Beyond {last} km</td>
                <td className="py-2 text-right text-ink-300">
                  {beyond?.mode === "fixed" && typeof beyond.charge === "number" ? (
                    <span className="font-semibold text-white">{money(beyond.charge)}</span>
                  ) : (
                    "Confirmed by the shop"
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
      {d.note && <p className="mt-3 whitespace-pre-line text-sm text-ink-300">{d.note}</p>}
    </section>
  );
}

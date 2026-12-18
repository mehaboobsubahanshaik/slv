"use client";

import { useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Field } from "@/components/ui/Field";
import { StatusBadge } from "@/components/ui/States";
import { isIndianMobile } from "@/lib/format";
import type { AdminSettings } from "@/lib/types";
import { Notice, Toggle } from "../shared";
import { Card, SaveBar, bool, obj, str, useSave, type SectionProps } from "./helpers";

/* ------------------------------------------------------------ shop details */
function storeForm(s: AdminSettings) {
  const info = obj(s.store_info);
  const phones = Array.isArray(info.phones) ? info.phones.map(str).filter(Boolean) : [];
  return {
    business_name: str(info.business_name),
    brand_name: str(info.brand_name),
    address: str(info.address),
    phones: phones.length ? phones : [""],
    whatsapp: str(info.whatsapp),
    email: str(info.email),
    maps_url: str(info.maps_url),
    hours: typeof info.hours === "string" ? info.hours : "",
    // hours saved in another shape (through the API) cannot be shown in a text box
    hoursOther: info.hours != null && typeof info.hours !== "string",
  };
}

export function StoreInfoSection({ settings, onSaved }: SectionProps) {
  const [f, setF] = useState(() => storeForm(settings));
  const [error, setError] = useState<string | null>(null);
  const [touchedHours, setTouchedHours] = useState(false);
  const { busy, save } = useSave(onSaved);
  const set = <K extends keyof typeof f>(key: K, value: (typeof f)[K]) => setF((cur) => ({ ...cur, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const phones = f.phones.map((p) => p.trim()).filter(Boolean);
    if (!f.business_name.trim()) return setError("Enter the business name.");
    if (!f.brand_name.trim()) return setError("Enter the name shown on the site.");
    if (!f.address.trim()) return setError("Enter the shop address.");
    if (phones.length === 0) return setError("Add at least one contact number.");
    const badPhone = phones.find((p) => !isIndianMobile(p));
    if (badPhone) return setError(`“${badPhone}” is not a valid 10-digit Indian mobile number.`);
    if (f.whatsapp.trim() && !isIndianMobile(f.whatsapp)) return setError("The WhatsApp number is not a valid 10-digit Indian mobile number.");
    if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return setError("The email address does not look right.");
    if (f.maps_url.trim() && !/^https?:\/\//i.test(f.maps_url.trim())) return setError("The maps link must start with http:// or https://");
    setError(null);
    const store_info: Record<string, unknown> = {
      business_name: f.business_name.trim(),
      brand_name: f.brand_name.trim(),
      address: f.address.trim(),
      phones,
      whatsapp: f.whatsapp.trim() || null,
      email: f.email.trim() || null,
      maps_url: f.maps_url.trim() || null,
    };
    if (!f.hoursOther || touchedHours) store_info.hours = f.hours.trim() || null;
    const saved = await save({ store_info }, "Shop details saved");
    if (saved) {
      setF(storeForm(saved));
      setTouchedHours(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <Card title="Shop details" description="Shown in the site header and footer, on the contact page, and on order and repair messages.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Business name" htmlFor="st-business" required>
            <input id="st-business" className="field" value={f.business_name} onChange={(e) => set("business_name", e.target.value)} />
          </Field>
          <Field label="Name shown on the site" htmlFor="st-brand" required>
            <input id="st-brand" className="field" value={f.brand_name} onChange={(e) => set("brand_name", e.target.value)} />
          </Field>
          <Field label="Shop address" htmlFor="st-address" required className="sm:col-span-2">
            <textarea id="st-address" className="field min-h-20" value={f.address} onChange={(e) => set("address", e.target.value)} />
          </Field>
        </div>

        <fieldset className="mt-4">
          <legend className="label">Contact numbers</legend>
          <div className="space-y-2">
            {f.phones.map((p, i) => (
              <div key={i} className="flex gap-2">
                <input
                  className="field max-w-xs"
                  inputMode="tel"
                  aria-label={`Contact number ${i + 1}`}
                  value={p}
                  onChange={(e) => set("phones", f.phones.map((x, j) => (j === i ? e.target.value : x)))}
                />
                <button
                  type="button"
                  className="btn btn-ghost px-3"
                  aria-label={`Remove contact number ${i + 1}`}
                  disabled={f.phones.length === 1}
                  onClick={() => set("phones", f.phones.filter((_, j) => j !== i))}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => set("phones", [...f.phones, ""])}>
            <Plus className="size-4" /> Add another number
          </button>
        </fieldset>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="WhatsApp number" htmlFor="st-wa" hint="Used for the “Chat on WhatsApp” buttons. Leave empty to hide them.">
            <input id="st-wa" className="field" inputMode="tel" value={f.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} />
          </Field>
          <Field label="Email" htmlFor="st-email" hint="Optional.">
            <input id="st-email" type="email" className="field" value={f.email} onChange={(e) => set("email", e.target.value)} />
          </Field>
          <Field label="Google Maps link" htmlFor="st-maps" hint="The share link of the shop’s pin, for the “Get directions” button." className="sm:col-span-2">
            <input id="st-maps" className="field" value={f.maps_url} onChange={(e) => set("maps_url", e.target.value)} />
          </Field>
          <Field
            label="Opening hours"
            htmlFor="st-hours"
            hint="One line per row, exactly as customers should read it. Leave empty and the site says hours are not published."
            className="sm:col-span-2"
          >
            <textarea
              id="st-hours"
              className="field min-h-24"
              value={f.hours}
              onChange={(e) => {
                set("hours", e.target.value);
                setTouchedHours(true);
              }}
            />
          </Field>
        </div>
        {f.hoursOther && !touchedHours && (
          <div className="mt-3">
            <Notice>Opening hours are currently saved in a structured format this editor cannot show. They are kept as they are unless you type new hours above.</Notice>
          </div>
        )}
        {error && (
          <div className="mt-3">
            <Notice tone="bad">{error}</Notice>
          </div>
        )}
        <SaveBar busy={busy} />
      </Card>
    </form>
  );
}

/* ---------------------------------------------------- payments & services */
export function PaymentsServicesSection({ settings, onSaved }: SectionProps) {
  const integrations = obj(settings.integrations);
  const online = bool(integrations.razorpay);
  const [cod, setCod] = useState(() => bool(obj(settings.payments).cod_enabled, true));
  const [pickupDrop, setPickupDrop] = useState(() => bool(obj(settings.services).pickup_drop_enabled));
  const [recharge, setRecharge] = useState(() => bool(obj(settings.services).recharge_enquiry_enabled, true));
  const { busy, save } = useSave(onSaved);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    await save(
      { payments: { cod_enabled: cod }, services: { pickup_drop_enabled: pickupDrop, recharge_enquiry_enabled: recharge } },
      "Payment and service options saved",
    );
  };

  return (
    <form onSubmit={submit}>
      <Card title="Payments & services" description="Which ways to pay and which services customers are offered.">
        <div className="space-y-4">
          <Toggle checked={cod} onChange={setCod} label="Cash on delivery / pay at the shop" hint="Customers can place an order without paying online." />
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink-200">
            <span className="font-semibold text-white">Online payments</span>
            <StatusBadge status={online ? "active" : "inactive"} label={online ? "Connected" : "Not connected"} />
            <span className="basis-full text-xs text-ink-400">
              {online
                ? "The payment gateway keys are set on the server, so customers can pay online."
                : "The payment gateway keys are not set on the server, so customers cannot pay online. This is changed in the server configuration, not here."}
            </span>
          </div>
          {!cod && !online && <Notice tone="bad">With cash on delivery off and online payments not connected, customers will have no way to pay and cannot place orders.</Notice>}
          <hr className="border-white/8" />
          <Toggle checked={pickupDrop} onChange={setPickupDrop} label="Repair pickup & drop" hint="Lets customers ask for their device to be collected and returned, instead of visiting the shop." />
          <Toggle checked={recharge} onChange={setRecharge} label="Recharge enquiries" hint="Shows the recharge request form. Recharges are still done at the shop; no payment is taken online." />
        </div>
        <SaveBar busy={busy} />
      </Card>
    </form>
  );
}

/* ---------------------------------------------------------------- policies */
const POLICIES = [
  { key: "privacy", label: "Privacy policy" },
  { key: "terms", label: "Terms & conditions" },
  { key: "shipping", label: "Shipping & delivery policy" },
  { key: "cancellation", label: "Cancellation policy" },
  { key: "returns_refunds", label: "Returns & refunds policy" },
  { key: "warranty", label: "Warranty policy" },
] as const;

const policyForm = (s: AdminSettings) => Object.fromEntries(POLICIES.map((p) => [p.key, str(obj(s.policies)[p.key])])) as Record<string, string>;

export function PoliciesSection({ settings, onSaved }: SectionProps) {
  const [f, setF] = useState(() => policyForm(settings));
  const { busy, save } = useSave(onSaved);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const policies = Object.fromEntries(POLICIES.map((p) => [p.key, (f[p.key] ?? "").trim()]));
    const saved = await save({ policies }, "Policies saved");
    if (saved) setF(policyForm(saved));
  };

  return (
    <form onSubmit={submit}>
      <Card
        title="Policies"
        description="The shop’s own wording, shown on the policy pages exactly as typed (blank lines start a new paragraph). A policy left empty is shown as “not published yet” — nothing is written for you."
      >
        <div className="space-y-4">
          {POLICIES.map((p) => (
            <Field key={p.key} label={p.label} htmlFor={`pol-${p.key}`} hint={(f[p.key] ?? "").trim() ? undefined : "Empty — not published."}>
              <textarea id={`pol-${p.key}`} className="field min-h-36" value={f[p.key] ?? ""} onChange={(e) => setF((cur) => ({ ...cur, [p.key]: e.target.value }))} />
            </Field>
          ))}
        </div>
        <SaveBar busy={busy} label="Save policies" />
      </Card>
    </form>
  );
}

/* -------------------------------------------------------------------- FAQs */
type Faq = { question: string; answer: string };

const faqForm = (s: AdminSettings): Faq[] =>
  (Array.isArray(s.faqs) ? s.faqs : []).map((raw) => {
    const f = obj(raw);
    return { question: str(f.question) || str(f.q) || str(f.title), answer: str(f.answer) || str(f.a) || str(f.body) };
  });

export function FaqsSection({ settings, onSaved }: SectionProps) {
  const [rows, setRows] = useState<Faq[]>(() => faqForm(settings));
  const [error, setError] = useState<string | null>(null);
  const { busy, save } = useSave(onSaved);

  const update = (i: number, patch: Partial<Faq>) => setRows((cur) => cur.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i: number, by: number) =>
    setRows((cur) => {
      const next = [...cur];
      const j = i + by;
      if (j < 0 || j >= next.length) return cur;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const kept = rows.map((r) => ({ question: r.question.trim(), answer: r.answer.trim() })).filter((r) => r.question || r.answer);
    const half = kept.findIndex((r) => !r.question || !r.answer);
    if (half >= 0) return setError(`Question ${half + 1} needs both a question and an answer.`);
    setError(null);
    const saved = await save({ faqs: kept }, kept.length ? "FAQs saved" : "FAQs cleared");
    if (saved) setRows(faqForm(saved));
  };

  return (
    <form onSubmit={submit} noValidate>
      <Card title="Frequently asked questions" description="Shown on the FAQs page in this order. Saving replaces the whole list.">
        {rows.length === 0 ? (
          <p className="text-sm text-ink-300">No questions yet. The FAQs page tells customers nothing has been published.</p>
        ) : (
          <ol className="space-y-4">
            {rows.map((r, i) => (
              <li key={i} className="rounded-2xl border border-white/8 p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-white">Question {i + 1}</p>
                  <span className="flex gap-1">
                    <button type="button" className="btn btn-ghost btn-sm px-2" aria-label={`Move question ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                      <ArrowUp className="size-4" />
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm px-2" aria-label={`Move question ${i + 1} down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
                      <ArrowDown className="size-4" />
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm px-2" aria-label={`Remove question ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                      <Trash2 className="size-4" />
                    </button>
                  </span>
                </div>
                <div className="space-y-3">
                  <Field label="Question" htmlFor={`faq-q-${i}`} required>
                    <input id={`faq-q-${i}`} className="field" value={r.question} onChange={(e) => update(i, { question: e.target.value })} />
                  </Field>
                  <Field label="Answer" htmlFor={`faq-a-${i}`} required>
                    <textarea id={`faq-a-${i}`} className="field min-h-20" value={r.answer} onChange={(e) => update(i, { answer: e.target.value })} />
                  </Field>
                </div>
              </li>
            ))}
          </ol>
        )}
        <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={() => setRows([...rows, { question: "", answer: "" }])}>
          <Plus className="size-4" /> Add a question
        </button>
        {error && (
          <div className="mt-3">
            <Notice tone="bad">{error}</Notice>
          </div>
        )}
        <SaveBar busy={busy} label="Save FAQs" />
      </Card>
    </form>
  );
}

/* ------------------------------------------------------------- connections */
export function ConnectionsSection({ settings }: { settings: AdminSettings }) {
  const i = obj(settings.integrations);
  const rows: { label: string; on: boolean; note: string }[] = [
    { label: "Google sign-in", on: bool(i.google_login), note: "Customers and staff sign in with Google." },
    { label: "Online payments (Razorpay)", on: bool(i.razorpay), note: "Needed for customers to pay online." },
    { label: "Payment confirmations (Razorpay webhook)", on: bool(i.razorpay_webhook), note: "Confirms payments even if the customer closes the page." },
    { label: `Maps & distances (${str(i.delivery_provider) || "none"})`, on: bool(i.delivery_provider_ready), note: "Calculates delivery distance and charges." },
    { label: "Device-data source", on: bool(i.catalogue_source), note: "Finds newly launched phones for the device catalogue." },
    { label: "Daily catalogue sync", on: bool(i.catalogue_source) && bool(i.catalogue_sync_enabled), note: "Runs the device sync automatically." },
    { label: "Scheduled-job secret", on: bool(i.cron_secret), note: "Protects the automatic sync from being triggered by outsiders." },
    { label: "Image storage (Cloudinary)", on: bool(i.cloudinary), note: "Keeps uploaded photos on a permanent image service." },
    { label: "Email sending (SMTP)", on: bool(i.smtp), note: "Sends order and repair emails." },
  ];
  return (
    <Card
      title="Connections"
      description="Whether each outside service is set up on the server. These are configured by whoever runs the server; keys are never shown or entered here."
    >
      {bool(i.dev_login) && (
        <div className="mb-4">
          <Notice tone="warn">
            <b>Development sign-in is switched on.</b> Anyone can sign in as any email address without Google. It must be switched off on the server before the site
            is opened to customers.
          </Notice>
        </div>
      )}
      {bool(i.delivery_provider_is_dev_fallback) && (
        <div className="mb-4">
          <Notice tone="warn">Distances are being calculated by a free development routing service, not a production maps provider. Set a maps key on the server before going live.</Notice>
        </div>
      )}
      <ul className="divide-y divide-white/6">
        {rows.map((r) => (
          <li key={r.label} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-white">{r.label}</span>
              <span className="text-xs text-ink-400">{r.note}</span>
            </span>
            <StatusBadge status={r.on ? "active" : "inactive"} label={r.on ? "Set up" : "Not set up"} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

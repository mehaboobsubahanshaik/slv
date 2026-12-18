"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { CheckCircle2, Star } from "lucide-react";
import { Field } from "@/components/ui/Field";
import { ErrorState, LoadingBlock, Spinner } from "@/components/ui/States";
import { ApiError, api } from "@/lib/api";
import { cleanMobile, isIndianMobile } from "@/lib/format";
import { SITE, telHref } from "@/lib/site";
import type { Me, Schemas, Store } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { useAuth } from "@/lib/useAuth";

type Ack = Schemas["EnquiryAck"];

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

type Defaults = { name: string; phone: string };

/**
 * Name and mobile number of the signed-in customer, to start the forms with.
 * `ready` turns true once the session (and, when signed in, the profile) is known,
 * so a form can be mounted with its starting values instead of patched afterwards.
 */
function useContactDefaults(): Defaults & { ready: boolean } {
  const { signedIn, loading } = useAuth();
  const me = useApi<Me>(signedIn ? "/api/customers/profile" : null, { auth: true });
  return {
    ready: !loading && (!signedIn || !me.loading),
    name: me.data?.user.name ?? "",
    phone: me.data?.profile?.phone ?? me.data?.user.phone ?? "",
  };
}

const FormLoading = () => <LoadingBlock label="Loading the form…" className="min-h-48" />;

function Sent({ title, message, again, onAgain }: { title: string; message: string; again: string; onAgain: () => void }) {
  return (
    <div className="flex flex-col items-center py-6 text-center" role="status">
      <CheckCircle2 className="size-12 text-leaf-400" strokeWidth={1.5} />
      <p className="mt-3 font-display text-xl font-bold text-white">{title}</p>
      <p className="mt-2 max-w-md text-sm text-ink-300">{message}</p>
      <button className="btn btn-ghost btn-sm mt-5" onClick={onAgain}>
        {again}
      </button>
    </div>
  );
}

function FormError({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200 sm:col-span-2" role="alert">
      {children}
    </p>
  );
}

/* ==========================================================================
   Contact enquiry
   ========================================================================== */
export function ContactForm() {
  const d = useContactDefaults();
  return d.ready ? <ContactFormFields name={d.name} phone={d.phone} /> : <FormLoading />;
}

function ContactFormFields({ name, phone }: Defaults) {
  const uid = useId();
  const [f, setF] = useState({ name, phone, email: "", subject: "", message: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof f, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ack, setAck] = useState<Ack | null>(null);


  const set = (key: keyof typeof f, value: string) => {
    setF((p) => ({ ...p, [key]: value }));
    if (errors[key]) setErrors((p) => ({ ...p, [key]: undefined }));
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e: typeof errors = {};
    if (f.name.trim().length < 2) e.name = "Enter your name.";
    if (!isIndianMobile(f.phone)) e.phone = "Enter a valid 10-digit mobile number.";
    if (f.email.trim() && !isEmail(f.email)) e.email = "Enter a valid email address, or leave this empty.";
    if (f.message.trim().length < 3) e.message = "Write your message.";
    setErrors(e);
    setFormError(null);
    if (Object.values(e).some(Boolean)) return;
    const body: Schemas["EnquiryIn"] = {
      name: f.name.trim(),
      phone: cleanMobile(f.phone),
      email: f.email.trim() || null,
      subject: f.subject.trim() || null,
      message: f.message.trim(),
    };
    setBusy(true);
    try {
      setAck(await api<Ack>("/api/enquiries", { body }));
      setF((p) => ({ ...p, subject: "", message: "" }));
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not send your message. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (ack) return <Sent title="Message sent" message={ack.message} again="Send another message" onAgain={() => setAck(null)} />;

  const id = (n: string) => `${uid}-${n}`;
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field label="Your name" htmlFor={id("name")} required error={errors.name}>
        <input id={id("name")} className="field" autoComplete="name" maxLength={200} value={f.name} onChange={(e) => set("name", e.target.value)} aria-invalid={Boolean(errors.name)} />
      </Field>
      <Field label="Mobile number" htmlFor={id("phone")} required error={errors.phone}>
        <input id={id("phone")} className="field" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={14} value={f.phone} onChange={(e) => set("phone", e.target.value)} aria-invalid={Boolean(errors.phone)} />
      </Field>
      <Field label="Email" htmlFor={id("email")} error={errors.email} hint="Optional">
        <input id={id("email")} className="field" type="email" autoComplete="email" maxLength={200} value={f.email} onChange={(e) => set("email", e.target.value)} aria-invalid={Boolean(errors.email)} />
      </Field>
      <Field label="Subject" htmlFor={id("subject")} hint="Optional">
        <input id={id("subject")} className="field" maxLength={200} value={f.subject} onChange={(e) => set("subject", e.target.value)} />
      </Field>
      <Field label="Message" htmlFor={id("message")} required error={errors.message} className="sm:col-span-2">
        <textarea id={id("message")} className="field min-h-32" maxLength={4000} value={f.message} onChange={(e) => set("message", e.target.value)} aria-invalid={Boolean(errors.message)} />
      </Field>
      {formError && <FormError>{formError}</FormError>}
      <div className="sm:col-span-2">
        <button type="submit" className="btn btn-gold" disabled={busy}>
          {busy && <Spinner className="size-4 text-black" />} Send message
        </button>
      </div>
    </form>
  );
}

/* ==========================================================================
   Feedback
   ========================================================================== */
export function FeedbackForm() {
  const d = useContactDefaults();
  return d.ready ? <FeedbackFormFields name={d.name} phone={d.phone} /> : <FormLoading />;
}

function FeedbackFormFields({ name, phone }: Defaults) {
  const uid = useId();
  const [f, setF] = useState({ name, phone, email: "", message: "" });
  const [rating, setRating] = useState<number | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof typeof f, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ack, setAck] = useState<Ack | null>(null);


  const set = (key: keyof typeof f, value: string) => {
    setF((p) => ({ ...p, [key]: value }));
    if (errors[key]) setErrors((p) => ({ ...p, [key]: undefined }));
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e: typeof errors = {};
    if (f.name.trim().length < 2) e.name = "Enter your name.";
    if (f.phone.trim() && !isIndianMobile(f.phone)) e.phone = "Enter a valid 10-digit mobile number, or leave this empty.";
    if (f.email.trim() && !isEmail(f.email)) e.email = "Enter a valid email address, or leave this empty.";
    if (f.message.trim().length < 3) e.message = "Write your feedback.";
    setErrors(e);
    setFormError(null);
    if (Object.values(e).some(Boolean)) return;
    const body: Schemas["FeedbackIn"] = {
      name: f.name.trim(),
      phone: f.phone.trim() ? cleanMobile(f.phone) : null,
      email: f.email.trim() || null,
      message: f.message.trim(),
      rating,
    };
    setBusy(true);
    try {
      setAck(await api<Ack>("/api/feedback", { body }));
      setF((p) => ({ ...p, message: "" }));
      setRating(null);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not send your feedback. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (ack) {
    return (
      <Sent
        title="Thank you for the feedback"
        message="It has been sent to the shop. Feedback sent here is private — it is not published on the website."
        again="Send more feedback"
        onAgain={() => setAck(null)}
      />
    );
  }

  const id = (n: string) => `${uid}-${n}`;
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <fieldset className="sm:col-span-2">
        <legend className="label">How was your experience? (optional)</legend>
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating out of 5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} out of 5`}
              onClick={() => setRating(rating === n ? null : n)}
              className="grid size-11 place-items-center rounded-full text-gold-300 transition-colors hover:bg-white/6"
            >
              <Star className="size-7" fill={rating !== null && n <= rating ? "currentColor" : "none"} strokeWidth={1.5} />
            </button>
          ))}
          {rating !== null && (
            <button type="button" className="ml-2 text-xs font-semibold text-ink-300 hover:text-white" onClick={() => setRating(null)}>
              Clear
            </button>
          )}
        </div>
      </fieldset>
      <Field label="Your name" htmlFor={id("name")} required error={errors.name}>
        <input id={id("name")} className="field" autoComplete="name" maxLength={200} value={f.name} onChange={(e) => set("name", e.target.value)} aria-invalid={Boolean(errors.name)} />
      </Field>
      <Field label="Mobile number" htmlFor={id("phone")} error={errors.phone} hint="Optional — only if you would like a call back">
        <input id={id("phone")} className="field" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={14} value={f.phone} onChange={(e) => set("phone", e.target.value)} aria-invalid={Boolean(errors.phone)} />
      </Field>
      <Field label="Email" htmlFor={id("email")} error={errors.email} hint="Optional" className="sm:col-span-2">
        <input id={id("email")} className="field" type="email" autoComplete="email" maxLength={200} value={f.email} onChange={(e) => set("email", e.target.value)} aria-invalid={Boolean(errors.email)} />
      </Field>
      <Field label="Your feedback" htmlFor={id("message")} required error={errors.message} className="sm:col-span-2">
        <textarea id={id("message")} className="field min-h-32" maxLength={4000} value={f.message} onChange={(e) => set("message", e.target.value)} aria-invalid={Boolean(errors.message)} />
      </Field>
      {formError && <FormError>{formError}</FormError>}
      <div className="sm:col-span-2">
        <button type="submit" className="btn btn-gold" disabled={busy}>
          {busy && <Spinner className="size-4 text-black" />} Send feedback
        </button>
      </div>
    </form>
  );
}

/* ==========================================================================
   Recharge enquiry — a request to the shop, never a recharge or a payment
   ========================================================================== */
const OPERATORS = ["Airtel", "Jio", "Vi", "BSNL"] as const;
const OTHER = "Other";

export function RechargeForm() {
  const store = useApi<Store>("/api/store", { ttl: 120 });
  const d = useContactDefaults();

  if (store.loading || !d.ready) return <FormLoading />;
  if (store.error) return <ErrorState error={store.error} retry={store.reload} />;
  if (store.data?.services?.recharge_enquiry_enabled === false) {
    return (
      <div className="py-4 text-center" role="status">
        <p className="font-display text-lg font-bold text-white">Recharge enquiries are switched off right now</p>
        <p className="mx-auto mt-2 max-w-md text-sm text-ink-300">
          The shop is not taking recharge requests through the website at the moment. Please call or visit the shop instead.
        </p>
        <a href={telHref(SITE.phones[0])} className="btn btn-outline mt-5">
          Call {SITE.phones[0]}
        </a>
      </div>
    );
  }
  return <RechargeFormFields name={d.name} phone={d.phone} />;
}

function RechargeFormFields({ name, phone }: Defaults) {
  const uid = useId();
  const [f, setF] = useState({ name, phone, mobile: "", operator: "", otherOperator: "", amount: "", note: "" });
  const [type, setType] = useState<"prepaid" | "postpaid">("prepaid");
  const [same, setSame] = useState(true);
  const [errors, setErrors] = useState<Partial<Record<"name" | "phone" | "mobile" | "operator" | "amount", string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ack, setAck] = useState<Ack | null>(null);


  const set = (key: keyof typeof f, value: string) => {
    setF((p) => ({ ...p, [key]: value }));
    const errKey = key === "otherOperator" ? "operator" : key;
    if (errKey in errors) setErrors((p) => ({ ...p, [errKey]: undefined }));
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e: typeof errors = {};
    const operator = f.operator === OTHER ? f.otherOperator.trim() : f.operator;
    const amount = f.amount.trim() ? Number(f.amount) : null;
    if (f.name.trim().length < 2) e.name = "Enter your name.";
    if (!isIndianMobile(f.phone)) e.phone = "Enter a valid 10-digit mobile number.";
    if (!same && !isIndianMobile(f.mobile)) e.mobile = "Enter the 10-digit number to be recharged.";
    if (operator.length < 2) e.operator = f.operator === OTHER ? "Type the operator name." : "Choose the operator.";
    if (amount !== null && (!Number.isFinite(amount) || amount <= 0 || amount > 10000)) e.amount = "Enter an amount between ₹1 and ₹10,000, or leave this empty.";
    setErrors(e);
    setFormError(null);
    if (Object.values(e).some(Boolean)) return;
    const body: Schemas["RechargeEnquiryIn"] = {
      name: f.name.trim(),
      phone: cleanMobile(f.phone),
      mobile_number: cleanMobile(same ? f.phone : f.mobile),
      operator,
      recharge_type: type,
      amount,
      note: f.note.trim() || null,
    };
    setBusy(true);
    try {
      setAck(await api<Ack>("/api/recharge/enquiry", { body }));
      setF((p) => ({ ...p, amount: "", note: "" }));
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not send your enquiry. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (ack) return <Sent title="Enquiry sent" message={ack.message} again="Send another enquiry" onAgain={() => setAck(null)} />;

  const id = (n: string) => `${uid}-${n}`;
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field label="Your name" htmlFor={id("name")} required error={errors.name}>
        <input id={id("name")} className="field" autoComplete="name" maxLength={200} value={f.name} onChange={(e) => set("name", e.target.value)} aria-invalid={Boolean(errors.name)} />
      </Field>
      <Field label="Your mobile number" htmlFor={id("phone")} required error={errors.phone} hint="The shop contacts you on this number.">
        <input id={id("phone")} className="field" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={14} value={f.phone} onChange={(e) => set("phone", e.target.value)} aria-invalid={Boolean(errors.phone)} />
      </Field>

      <div className="sm:col-span-2">
        <label className="flex cursor-pointer items-center gap-3 text-sm text-ivory">
          <input type="checkbox" className="size-4 accent-[var(--color-gold-400)]" checked={same} onChange={(e) => setSame(e.target.checked)} />
          The recharge is for the same number
        </label>
      </div>
      {!same && (
        <Field label="Number to recharge" htmlFor={id("mobile")} required error={errors.mobile} className="sm:col-span-2 sm:max-w-sm">
          <input id={id("mobile")} className="field" type="tel" inputMode="numeric" maxLength={14} value={f.mobile} onChange={(e) => set("mobile", e.target.value)} aria-invalid={Boolean(errors.mobile)} />
        </Field>
      )}

      <Field label="Operator" htmlFor={id("operator")} required error={errors.operator}>
        <select id={id("operator")} className="field" value={f.operator} onChange={(e) => set("operator", e.target.value)} aria-invalid={Boolean(errors.operator)}>
          <option value="">Select an operator</option>
          {OPERATORS.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
          <option value={OTHER}>Other</option>
        </select>
        {f.operator === OTHER && (
          <input className="field mt-2" placeholder="Type the operator name" aria-label="Operator name" maxLength={60} value={f.otherOperator} onChange={(e) => set("otherOperator", e.target.value)} />
        )}
      </Field>
      <fieldset>
        <legend className="label">Connection type</legend>
        <div className="flex gap-2" role="radiogroup">
          {(["prepaid", "postpaid"] as const).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={type === t} onClick={() => setType(t)} className={`chip capitalize ${type === t ? "chip-active" : ""}`}>
              {t}
            </button>
          ))}
        </div>
      </fieldset>

      <Field label="Amount or plan value (₹)" htmlFor={id("amount")} error={errors.amount} hint="Optional — leave empty if you want the shop to suggest a plan.">
        <input id={id("amount")} className="field" inputMode="decimal" maxLength={8} value={f.amount} onChange={(e) => set("amount", e.target.value.replace(/[^\d.]/g, ""))} aria-invalid={Boolean(errors.amount)} />
      </Field>
      <Field label="Anything else?" htmlFor={id("note")} hint="Optional — for example the plan you want.">
        <input id={id("note")} className="field" maxLength={500} value={f.note} onChange={(e) => set("note", e.target.value)} />
      </Field>

      {formError && <FormError>{formError}</FormError>}
      <div className="sm:col-span-2">
        <button type="submit" className="btn btn-gold" disabled={busy}>
          {busy && <Spinner className="size-4 text-black" />} Send enquiry
        </button>
        <p className="mt-2 text-xs text-ink-400">Sending this does not recharge the number and does not take any payment.</p>
      </div>
    </form>
  );
}

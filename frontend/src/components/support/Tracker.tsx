"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Package, Search, SearchX, Wrench } from "lucide-react";
import { Field } from "@/components/ui/Field";
import { Section } from "@/components/ui/Page";
import { Spinner } from "@/components/ui/States";
import { ApiError, api } from "@/lib/api";
import { cleanMobile, dateOnly, dateTime, isIndianMobile, money } from "@/lib/format";
import { SITE, telHref } from "@/lib/site";
import type { OrderTrack, RepairTrack } from "@/lib/types";
import { useAuth } from "@/lib/useAuth";
import {
  DELIVERY_STATUS_LABEL,
  FULFILMENT_LABEL,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  ProgressSteps,
  REPAIR_STATUS_LABEL,
  StatusPill,
  UpdatesTimeline,
  orderSteps,
  paymentMethodLabel,
  repairSteps,
} from "./status";

type Kind = "order" | "repair";
type Result = { kind: "order"; data: OrderTrack } | { kind: "repair"; data: RepairTrack };

const COPY: Record<Kind, { label: string; numberLabel: string; placeholder: string; hint: string }> = {
  order: {
    label: "Order",
    numberLabel: "Order number",
    placeholder: "SLV-000000-XXXXX",
    hint: "Shown on the order confirmation and in your account.",
  },
  repair: {
    label: "Repair",
    numberLabel: "Repair ticket number",
    placeholder: "SLR-000000-XXXXX",
    hint: "Shown when you booked the repair and in your account.",
  },
};

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-ink-400">{label}</dt>
      <dd className="mt-0.5 text-sm text-ivory">{value}</dd>
    </div>
  );
}

function OrderResult({ data, signedIn }: { data: OrderTrack; signedIn: boolean }) {
  const progress = orderSteps(data.status, data.fulfilment);
  return (
    <Section>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Order</p>
          <h2 className="mt-1 break-all font-display text-xl font-extrabold text-white">{data.order_number}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusPill status={data.status} label={ORDER_STATUS_LABEL[data.status]} />
          <StatusPill status={data.payment_status} label={PAYMENT_STATUS_LABEL[data.payment_status]} />
        </div>
      </div>
      <div className="mt-5 grid gap-6 sm:grid-cols-2">
        <ProgressSteps steps={progress.steps} current={progress.current} stopped={progress.stopped} />
        <dl className="grid content-start gap-4">
          <Fact label="Placed on" value={dateTime(data.created_at)} />
          <Fact label="Items" value={`${data.item_count} · ${money(data.total)}`} />
          <Fact label="Getting it to you" value={FULFILMENT_LABEL[data.fulfilment] ?? data.fulfilment} />
          <Fact
            label="Payment"
            value={`${data.payment_method === "online" ? "Online payment" : paymentMethodLabel(data.payment_method, data.fulfilment)} — ${
              PAYMENT_STATUS_LABEL[data.payment_status] ?? data.payment_status
            }`}
          />
          {data.delivery_status && data.fulfilment === "delivery" && (
            <Fact label="Delivery" value={DELIVERY_STATUS_LABEL[data.delivery_status] ?? data.delivery_status} />
          )}
          {data.dispatched_at && <Fact label="Dispatched" value={dateTime(data.dispatched_at)} />}
          {data.delivered_at && <Fact label="Delivered" value={dateTime(data.delivered_at)} />}
        </dl>
      </div>
      <p className="mt-5 border-t border-white/8 pt-4 text-sm text-ink-300">
        {signedIn ? (
          <>
            For the items, address and payment details,{" "}
            <Link href={`/account/orders/${data.order_number}`} className="font-semibold text-gold-300 hover:text-gold-200">
              open this order in your account
            </Link>
            .
          </>
        ) : (
          <>
            <Link href={`/login?next=${encodeURIComponent(`/account/orders/${data.order_number}`)}`} className="font-semibold text-gold-300 hover:text-gold-200">
              Sign in
            </Link>{" "}
            to see the items, address and payment details.
          </>
        )}
      </p>
    </Section>
  );
}

function RepairResult({ data, signedIn }: { data: RepairTrack; signedIn: boolean }) {
  const progress = repairSteps(data.status);
  return (
    <Section>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Repair ticket</p>
          <h2 className="mt-1 break-all font-display text-xl font-extrabold text-white">{data.ticket_number}</h2>
          <p className="mt-1 text-sm text-ink-300">
            {data.brand_name} {data.model}
            {data.service ? ` · ${data.service}` : ""}
          </p>
        </div>
        <StatusPill status={data.status} label={REPAIR_STATUS_LABEL[data.status]} />
      </div>
      <div className="mt-5 grid gap-6 sm:grid-cols-2">
        <ProgressSteps steps={progress.steps} current={progress.current} stopped={progress.stopped} />
        <div>
          <dl className="grid gap-4">
            <Fact label="Booked on" value={dateTime(data.created_at)} />
            {data.estimate_amount != null && (
              <Fact
                label="Estimate"
                value={`${money(data.estimate_amount)} — ${
                  data.estimate_approved === true ? "approved" : data.estimate_approved === false ? "declined" : "waiting for approval"
                }`}
              />
            )}
            {data.estimated_completion && <Fact label="Expected to be ready" value={dateOnly(data.estimated_completion)} />}
          </dl>
          {data.estimate_amount != null && data.estimate_approved == null && (
            <p className="mt-4 rounded-xl border border-gold-400/40 bg-gold-400/10 p-3 text-sm text-gold-100">
              The estimate is waiting for the customer&apos;s approval. Sign in to the account that made the booking to approve
              or decline it.
            </p>
          )}
        </div>
      </div>
      <div className="mt-6 border-t border-white/8 pt-5">
        <h3 className="mb-3 font-display text-base font-bold text-white">Updates from the shop</h3>
        <UpdatesTimeline updates={data.updates ?? []} />
      </div>
      <p className="mt-5 border-t border-white/8 pt-4 text-sm text-ink-300">
        {signedIn ? (
          <Link href={`/account/repairs/${data.ticket_number}`} className="font-semibold text-gold-300 hover:text-gold-200">
            Open this repair in your account
          </Link>
        ) : (
          <>
            <Link href={`/login?next=${encodeURIComponent(`/account/repairs/${data.ticket_number}`)}`} className="font-semibold text-gold-300 hover:text-gold-200">
              Sign in
            </Link>{" "}
            to see the full booking and respond to an estimate.
          </>
        )}
      </p>
    </Section>
  );
}

/**
 * Public tracker. A result is shown only to the signed-in owner, or to someone
 * who knows both the number and the mobile number used for the booking — the
 * server makes that check; nothing is looked up from the number alone.
 */
export function Tracker() {
  const uid = useId();
  const params = useSearchParams();
  const fromOrder = params.get("order")?.trim() ?? "";
  const fromTicket = params.get("ticket")?.trim() ?? "";
  const { signedIn, loading: authLoading } = useAuth();

  const [kind, setKind] = useState<Kind>(fromTicket && !fromOrder ? "repair" : "order");
  const [number, setNumber] = useState(fromTicket && !fromOrder ? fromTicket : fromOrder);
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<{ number?: string; phone?: string }>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [notFound, setNotFound] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const autoRan = useRef(false);

  const lookup = async (k: Kind, rawNumber: string, rawPhone: string) => {
    const ref = rawNumber.trim().toUpperCase();
    setBusy(true);
    setResult(null);
    setNotFound(null);
    setFailure(null);
    try {
      // sent in the request body, so the mobile number never appears in a URL or a server log
      const body = { reference: ref, phone: rawPhone.trim() ? cleanMobile(rawPhone) : null };
      if (k === "order") {
        const data = await api<OrderTrack>("/api/orders/track", { body });
        setResult({ kind: "order", data });
      } else {
        const data = await api<RepairTrack>("/api/repairs/track", { body });
        setResult({ kind: "repair", data });
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(
          k === "order"
            ? "We could not find an order with that number and mobile number."
            : "We could not find a repair with that ticket number and mobile number.",
        );
      } else {
        setFailure(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  };

  // arriving from a link with ?order= / ?ticket=: the signed-in owner needs no mobile number
  useEffect(() => {
    if (autoRan.current || authLoading) return;
    autoRan.current = true;
    if (signedIn && number.trim()) void Promise.resolve().then(() => lookup(kind, number, ""));
    // runs once, when the session is known
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, signedIn]);

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const e: typeof errors = {};
    if (number.trim().length < 5) e.number = kind === "order" ? "Enter the order number." : "Enter the repair ticket number.";
    if (phone.trim() ? !isIndianMobile(phone) : !signedIn) e.phone = "Enter the 10-digit mobile number used for the booking.";
    setErrors(e);
    if (e.number || e.phone) return;
    void lookup(kind, number, phone);
  };

  const switchTo = (k: Kind) => {
    if (k === kind) return;
    setKind(k);
    setNumber(k === "order" ? fromOrder : fromTicket);
    setErrors({});
    setResult(null);
    setNotFound(null);
    setFailure(null);
  };

  const copy = COPY[kind];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Section>
        <div className="mb-5 grid grid-cols-2 gap-2 rounded-2xl bg-white/4 p-1" role="tablist" aria-label="What would you like to track?">
          {(["order", "repair"] as const).map((k) => {
            const Icon = k === "order" ? Package : Wrench;
            const on = kind === k;
            return (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => switchTo(k)}
                className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
                  on ? "bg-gold-400/18 text-gold-200" : "text-ivory/75 hover:bg-white/6 hover:text-white"
                }`}
              >
                <Icon className="size-4" /> {COPY[k].label}
              </button>
            );
          })}
        </div>

        <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
          <Field label={copy.numberLabel} htmlFor={`${uid}-number`} required error={errors.number} hint={copy.hint}>
            <input
              id={`${uid}-number`}
              className="field uppercase placeholder:normal-case"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={40}
              placeholder={copy.placeholder}
              value={number}
              onChange={(e) => {
                setNumber(e.target.value);
                if (errors.number) setErrors((p) => ({ ...p, number: undefined }));
              }}
              aria-invalid={Boolean(errors.number)}
            />
          </Field>
          <Field
            label="Mobile number"
            htmlFor={`${uid}-phone`}
            required={!signedIn}
            error={errors.phone}
            hint={signedIn ? "Not needed for your own orders and repairs while you are signed in." : "The number given when the booking was made."}
          >
            <input
              id={`${uid}-phone`}
              className="field"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={14}
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (errors.phone) setErrors((p) => ({ ...p, phone: undefined }));
              }}
              aria-invalid={Boolean(errors.phone)}
            />
          </Field>
          <div className="sm:col-span-2">
            <button type="submit" className="btn btn-gold" disabled={busy}>
              {busy ? <Spinner className="size-4 text-black" /> : <Search className="size-4" />} Track {copy.label.toLowerCase()}
            </button>
          </div>
        </form>
      </Section>

      <div aria-live="polite">
        {busy && (
          <div className="card flex items-center justify-center gap-3 p-8 text-sm text-ink-300" role="status">
            <Spinner className="size-6" /> Looking it up…
          </div>
        )}
        {notFound && (
          <div className="card flex flex-col items-center px-6 py-10 text-center">
            <SearchX className="size-10 text-gold-300" strokeWidth={1.5} />
            <p className="mt-3 font-display text-lg font-bold text-white">Nothing found</p>
            <p className="mt-2 max-w-md text-sm text-ink-300">
              {notFound} Check both for typing mistakes — the mobile number must be the one used for the booking. If it still
              does not work, call the shop on{" "}
              <a className="font-semibold text-gold-300 hover:text-gold-200" href={telHref(SITE.phones[0])}>
                {SITE.phones[0]}
              </a>
              .
            </p>
          </div>
        )}
        {failure && (
          <p className="rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-200" role="alert">
            {failure}
          </p>
        )}
        {result?.kind === "order" && <OrderResult data={result.data} signedIn={signedIn} />}
        {result?.kind === "repair" && <RepairResult data={result.data} signedIn={signedIn} />}
      </div>
    </div>
  );
}

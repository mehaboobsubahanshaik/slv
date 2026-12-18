import { Check, Circle, X } from "lucide-react";
import { dateTime, humanize } from "@/lib/format";

/* --------------------------------------------------------------------------
   Status vocabulary shared by the account pages and the public tracker.
   The values are the backend's enums; only the wording lives here.
   -------------------------------------------------------------------------- */

export const ORDER_STATUS_LABEL: Record<string, string> = {
  pending_payment: "Awaiting payment",
  placed: "Order placed",
  confirmed: "Confirmed by the shop",
  packed: "Packed",
  dispatched: "Dispatched",
  out_for_delivery: "Out for delivery",
  ready_for_pickup: "Ready for pickup",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  pending: "Payment pending",
  paid: "Paid",
  failed: "Payment failed",
  refunded: "Refunded",
  cancelled: "Not charged",
};

export const REPAIR_STATUS_LABEL: Record<string, string> = {
  booking_received: "Booking received",
  device_received: "Device received",
  diagnosis_in_progress: "Diagnosis in progress",
  estimate_shared: "Estimate shared",
  customer_approval_pending: "Waiting for your approval",
  repair_in_progress: "Repair in progress",
  repair_completed: "Repair completed",
  ready_for_pickup: "Ready for pickup",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const DELIVERY_STATUS_LABEL: Record<string, string> = {
  pending: "Waiting to be dispatched",
  assigned: "Delivery assigned",
  dispatched: "Dispatched",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  failed: "Delivery attempt failed",
  cancelled: "Cancelled",
};

export const FULFILMENT_LABEL: Record<string, string> = {
  delivery: "Home delivery",
  store_pickup: "Pickup at the shop",
};

export const SERVICE_MODE_LABEL: Record<string, string> = {
  store_visit: "Bring the device to the shop",
  pickup_drop: "Pickup and drop-off",
};

export function paymentMethodLabel(method: string, fulfilment?: string) {
  if (method === "online") return "Paid online";
  if (method === "cod") return fulfilment === "store_pickup" ? "Pay at the shop" : "Pay on delivery";
  return humanize(method);
}

type Tone = "good" | "warn" | "bad" | "info" | "idle";

const TONE_CLASS: Record<Tone, string> = {
  good: "border-leaf-400/40 bg-leaf-500/12 text-leaf-200",
  warn: "border-gold-400/45 bg-gold-400/12 text-gold-200",
  bad: "border-red-400/40 bg-red-500/12 text-red-200",
  info: "border-sky-400/35 bg-sky-500/10 text-sky-200",
  idle: "border-white/12 bg-white/5 text-ink-300",
};

const TONES: Record<string, Tone> = {
  // orders
  pending_payment: "warn",
  placed: "info",
  confirmed: "info",
  packed: "info",
  dispatched: "info",
  out_for_delivery: "info",
  ready_for_pickup: "good",
  delivered: "good",
  cancelled: "bad",
  refunded: "idle",
  // payments
  pending: "warn",
  paid: "good",
  failed: "bad",
  // repairs
  booking_received: "info",
  device_received: "info",
  diagnosis_in_progress: "info",
  estimate_shared: "warn",
  customer_approval_pending: "warn",
  repair_in_progress: "info",
  repair_completed: "good",
  // delivery
  assigned: "info",
};

export function StatusPill({ status, label, tone }: { status: string; label?: string; tone?: Tone }) {
  const cls = TONE_CLASS[tone ?? TONES[status] ?? "idle"];
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {label ?? humanize(status)}
    </span>
  );
}

/* --------------------------------------------------------------------------
   Progress steps
   -------------------------------------------------------------------------- */

const ORDER_DELIVERY_FLOW = ["placed", "confirmed", "packed", "dispatched", "out_for_delivery", "delivered"];
const ORDER_PICKUP_FLOW = ["placed", "confirmed", "packed", "ready_for_pickup", "delivered"];
const REPAIR_FLOW = [
  "booking_received",
  "device_received",
  "diagnosis_in_progress",
  "estimate_shared",
  "repair_in_progress",
  "repair_completed",
  "ready_for_pickup",
  "delivered",
];

export type Step = { key: string; label: string };

export function orderSteps(status: string, fulfilment: string): { steps: Step[]; current: number; stopped: string | null } {
  const pickup = fulfilment === "store_pickup";
  const flow = [...(status === "pending_payment" ? ["pending_payment"] : []), ...(pickup ? ORDER_PICKUP_FLOW : ORDER_DELIVERY_FLOW)];
  const steps = flow.map((key) => ({
    key,
    label: key === "delivered" && pickup ? "Collected" : (ORDER_STATUS_LABEL[key] ?? humanize(key)),
  }));
  const stopped = status === "cancelled" || status === "refunded" ? status : null;
  return { steps, current: stopped ? -1 : flow.indexOf(status), stopped };
}

export function repairSteps(status: string): { steps: Step[]; current: number; stopped: string | null } {
  const steps = REPAIR_FLOW.map((key) => ({
    key,
    label: key === "estimate_shared" ? "Estimate shared for approval" : (REPAIR_STATUS_LABEL[key] ?? humanize(key)),
  }));
  const stopped = status === "cancelled" ? status : null;
  // "customer_approval_pending" is the same stage as "estimate_shared"
  const at = status === "customer_approval_pending" ? "estimate_shared" : status;
  return { steps, current: stopped ? -1 : REPAIR_FLOW.indexOf(at), stopped };
}

/** Vertical stepper: finished steps ticked, the current one highlighted. */
export function ProgressSteps({ steps, current, stopped }: { steps: Step[]; current: number; stopped?: string | null }) {
  const finished = current === steps.length - 1;
  return (
    <ol className="relative" aria-label="Progress">
      {steps.map((s, i) => {
        const done = !stopped && (i < current || (finished && i === current));
        const active = !stopped && i === current && !finished;
        return (
          <li key={s.key} className="relative flex gap-3 pb-5 last:pb-0" aria-current={active ? "step" : undefined}>
            {i < steps.length - 1 && (
              <span
                className={`absolute left-[11px] top-6 h-[calc(100%-1.25rem)] w-px ${done ? "bg-leaf-400/60" : "bg-white/10"}`}
                aria-hidden
              />
            )}
            <span
              className={`relative z-10 grid size-6 shrink-0 place-items-center rounded-full border ${
                done
                  ? "border-leaf-400 bg-leaf-500 text-black"
                  : active
                    ? "border-gold-300 bg-gold-400/20 text-gold-200"
                    : "border-white/15 bg-ink-850 text-ink-400"
              }`}
            >
              {done ? <Check className="size-3.5" strokeWidth={3} /> : <Circle className={`size-2 ${active ? "fill-current" : ""}`} />}
            </span>
            <span className={`pt-0.5 text-sm ${done ? "text-ivory" : active ? "font-semibold text-gold-200" : "text-ink-400"}`}>
              {s.label}
              {active && <span className="sr-only"> (current step)</span>}
            </span>
          </li>
        );
      })}
      {stopped && (
        <li className="mt-4 flex items-center gap-3 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm font-semibold text-red-200">
          <X className="size-4" /> {stopped === "refunded" ? "This order was refunded" : "Cancelled"}
        </li>
      )}
    </ol>
  );
}

export type UpdateEntry = { id: number; status: string; note?: string | null; created_at: string };

/** Every update the shop has posted, newest first. */
export function UpdatesTimeline({ updates }: { updates: UpdateEntry[] }) {
  if (!updates.length) {
    return <p className="text-sm text-ink-300">No updates have been posted yet.</p>;
  }
  const ordered = [...updates].sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : b.id - a.id));
  return (
    <ol className="relative space-y-4 border-l border-white/10 pl-5">
      {ordered.map((u, i) => (
        <li key={u.id} className="relative">
          <span
            className={`absolute -left-[26px] top-1 size-2.5 rounded-full ring-4 ring-ink-900 ${i === 0 ? "bg-gold-300" : "bg-ink-500"}`}
            aria-hidden
          />
          <p className="text-sm font-semibold text-white">{REPAIR_STATUS_LABEL[u.status] ?? humanize(u.status)}</p>
          {u.note && <p className="mt-0.5 whitespace-pre-line text-sm text-ink-300">{u.note}</p>}
          <p className="mt-0.5 text-xs text-ink-400">{dateTime(u.created_at)}</p>
        </li>
      ))}
    </ol>
  );
}

/* --------------------------------------------------------------------------
   Address snapshot (orders and pickup repairs store a copy of the address)
   -------------------------------------------------------------------------- */

type AddressLike = Record<string, unknown> | null | undefined;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export function AddressBlock({ address, className = "" }: { address: AddressLike; className?: string }) {
  if (!address) return null;
  const name = str(address.recipient_name);
  const phone = str(address.phone);
  const lines = [str(address.line1), str(address.line2), str(address.landmark)].filter(Boolean);
  const place = [str(address.city), str(address.state)].filter(Boolean).join(", ");
  const pin = str(address.pincode);
  return (
    <address className={`text-sm not-italic leading-relaxed text-ink-300 ${className}`}>
      {name && <span className="block font-semibold text-white">{name}</span>}
      {lines.map((l) => (
        <span key={l} className="block">
          {l}
        </span>
      ))}
      {(place || pin) && (
        <span className="block">
          {place}
          {pin ? ` — ${pin}` : ""}
        </span>
      )}
      {phone && <span className="mt-1 block">Phone: {phone}</span>}
    </address>
  );
}

import Link from "next/link";
import { ChevronRight, Package, Wrench } from "lucide-react";
import {
  FULFILMENT_LABEL,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  REPAIR_STATUS_LABEL,
  StatusPill,
} from "@/components/support/status";
import { dateOnly, money } from "@/lib/format";
import type { OrderSummary, Repair } from "@/lib/types";

export function OrderRow({ order }: { order: OrderSummary }) {
  return (
    <Link
      href={`/account/orders/${order.order_number}`}
      className="card flex items-center gap-3 p-4 transition-colors hover:border-gold-400/40 sm:gap-4"
    >
      <span className="hidden size-11 shrink-0 place-items-center rounded-xl bg-gold-400/10 text-gold-300 sm:grid">
        <Package className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-display text-sm font-bold text-white sm:text-base">{order.order_number}</span>
          <StatusPill status={order.status} label={ORDER_STATUS_LABEL[order.status]} />
        </span>
        <span className="mt-1 block text-xs text-ink-300 sm:text-sm">
          {dateOnly(order.created_at)} · {order.item_count} {order.item_count === 1 ? "item" : "items"} ·{" "}
          {FULFILMENT_LABEL[order.fulfilment] ?? order.fulfilment}
        </span>
        <span className="mt-0.5 block text-xs text-ink-400">{PAYMENT_STATUS_LABEL[order.payment_status] ?? order.payment_status}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block font-display text-base font-bold text-white">{money(order.total)}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-ink-400" />
    </Link>
  );
}

export function RepairRow({ repair }: { repair: Repair }) {
  return (
    <Link
      href={`/account/repairs/${repair.ticket_number}`}
      className="card flex items-center gap-3 p-4 transition-colors hover:border-gold-400/40 sm:gap-4"
    >
      <span className="hidden size-11 shrink-0 place-items-center rounded-xl bg-leaf-500/12 text-leaf-300 sm:grid">
        <Wrench className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-display text-sm font-bold text-white sm:text-base">{repair.ticket_number}</span>
          <StatusPill status={repair.status} label={REPAIR_STATUS_LABEL[repair.status]} />
        </span>
        <span className="mt-1 block truncate text-xs text-ink-300 sm:text-sm">
          {repair.brand_name} {repair.model}
          {repair.service_category ? ` · ${repair.service_category.name}` : ""}
        </span>
        <span className="mt-0.5 block text-xs text-ink-400">Booked on {dateOnly(repair.created_at)}</span>
        {repair.awaiting_customer_approval && (
          <span className="mt-1 block text-xs font-semibold text-gold-200">An estimate is waiting for your approval</span>
        )}
      </span>
      <ChevronRight className="size-4 shrink-0 text-ink-400" />
    </Link>
  );
}

export function RowSkeletons({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card flex items-center gap-4 p-4">
          <div className="skeleton size-11 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-4 w-2/5" />
            <div className="skeleton h-3 w-3/5" />
          </div>
          <div className="skeleton h-5 w-16" />
        </div>
      ))}
    </div>
  );
}

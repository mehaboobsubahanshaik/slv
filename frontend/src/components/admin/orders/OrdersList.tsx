"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ShoppingBag } from "lucide-react";
import { EmptyState, ErrorState, Pagination, StatusBadge } from "@/components/ui/States";
import { dateTime, money } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { AdminHeader } from "../AdminShell";
import { ChipTabs, SearchBox, Table, TableSkeleton, Td, Th, type Schemas } from "../shared";
import { ORDER_LABELS, ORDER_OPEN, ORDER_STATUSES, PAYMENT_STATUSES, fulfilmentLabel, paymentMethodLabel } from "./constants";

type OrderPage = Schemas["Page_OrderSummaryOut_"];

const STATUS_TABS = [
  { value: "all", label: "All" },
  { value: "open", label: "In progress" },
  ...ORDER_STATUSES.map((s) => ({ value: s as string, label: ORDER_LABELS[s] })),
];
const PAGE_SIZE = 25;

export function OrdersList() {
  const params = useSearchParams();
  const initial = params.get("status");
  const [status, setStatus] = useState<string>(initial && STATUS_TABS.some((t) => t.value === initial) ? initial : "all");
  const [payment, setPayment] = useState("");
  const [fulfilment, setFulfilment] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  const { data, error, loading, reload } = useApi<OrderPage>("/api/admin/orders", {
    auth: true,
    query: {
      status: status === "all" ? undefined : status === "open" ? ORDER_OPEN.join(",") : status,
      payment_status: payment,
      fulfilment,
      q,
      page,
      page_size: PAGE_SIZE,
    },
  });
  const reset = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };
  const filtered = status !== "all" || payment || fulfilment || q;

  return (
    <>
      <AdminHeader title="Orders" description="Confirm, pack, dispatch and close customer orders." />
      <div className="mb-4 space-y-3">
        <ChipTabs options={STATUS_TABS} value={status} onChange={reset(setStatus)} label="Order status" />
        <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <SearchBox value={q} onChange={reset(setQ)} placeholder="Order number, customer name or phone" />
          <select className="field sm:w-48" value={payment} onChange={(e) => reset(setPayment)(e.target.value)} aria-label="Payment status">
            <option value="">Any payment status</option>
            {PAYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                Payment: {s}
              </option>
            ))}
          </select>
          <select className="field sm:w-44" value={fulfilment} onChange={(e) => reset(setFulfilment)(e.target.value)} aria-label="Fulfilment">
            <option value="">Delivery or pickup</option>
            <option value="delivery">Home delivery</option>
            <option value="store_pickup">Store pickup</option>
          </select>
        </div>
      </div>

      {error ? (
        <ErrorState error={error} retry={reload} />
      ) : loading || !data ? (
        <TableSkeleton />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title={filtered ? "No orders match these filters" : "No orders yet"}
          body={filtered ? "Try a different status or clear the search." : "Orders placed on the website will be listed here."}
        />
      ) : (
        <>
          <Table minWidth={820}>
            <thead>
              <tr>
                <Th>Order</Th>
                <Th>Customer</Th>
                <Th>Type</Th>
                <Th>Status</Th>
                <Th>Payment</Th>
                <Th className="text-right">Items</Th>
                <Th className="text-right">Total</Th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((o) => (
                <tr key={o.id} className="hover:bg-white/3">
                  <Td>
                    <Link href={`/admin/orders/${o.order_number}`} className="font-semibold text-gold-200 hover:underline">
                      {o.order_number}
                    </Link>
                    <span className="block text-xs text-ink-400">{dateTime(o.created_at)}</span>
                  </Td>
                  <Td>
                    {o.customer_name}
                    <a href={`tel:${o.customer_phone}`} className="block text-xs text-ink-300 hover:text-gold-200">
                      {o.customer_phone}
                    </a>
                  </Td>
                  <Td className="whitespace-nowrap text-ink-200">{fulfilmentLabel(o.fulfilment)}</Td>
                  <Td>
                    <StatusBadge status={o.status} label={ORDER_LABELS[o.status]} />
                  </Td>
                  <Td>
                    <StatusBadge status={o.payment_status} />
                    <span className="mt-0.5 block whitespace-nowrap text-xs text-ink-400">{paymentMethodLabel(o.payment_method)}</span>
                  </Td>
                  <Td className="text-right">{o.item_count ?? 0}</Td>
                  <Td className="text-right font-semibold text-white">{money(o.total)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="mt-3 text-xs text-ink-400">
            {data.total} order{data.total === 1 ? "" : "s"}
          </p>
          <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
        </>
      )}
    </>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Boxes,
  ClipboardList,
  IndianRupee,
  MessageSquare,
  Package,
  Radar,
  ShoppingBag,
  TriangleAlert,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { EmptyState, ErrorState, StatusBadge } from "@/components/ui/States";
import { api } from "@/lib/api";
import { dateTime, humanize, money } from "@/lib/format";
import { useApi, invalidate } from "@/lib/useApi";
import { useAuth } from "@/lib/useAuth";
import { AdminHeader } from "./AdminShell";
import { RevenueChart } from "./RevenueChart";
import { ConfirmDialog, Notice, Table, Td, Th, useAction, type Schemas } from "./shared";

type DashboardData = Schemas["DashboardOut"];

function Stat({
  icon: Icon,
  label,
  value,
  sub,
  href,
  alert,
}: {
  icon: LucideIcon;
  label: string;
  value: string | number;
  sub?: string;
  href?: string;
  alert?: boolean;
}) {
  const body = (
    <div className={`card flex h-full items-start gap-3 p-4 transition-colors ${href ? "hover:border-gold-400/40" : ""}`}>
      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${alert ? "bg-red-500/15 text-red-300" : "bg-gold-400/12 text-gold-300"}`}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-ink-300">{label}</p>
        <p className="mt-0.5 truncate font-display text-xl font-bold text-white">{value}</p>
        {sub && <p className="mt-0.5 text-xs text-ink-400">{sub}</p>}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block">
      {body}
    </Link>
  ) : (
    body
  );
}

function DemoDataNotice({ onPurged }: { onPurged: () => void }) {
  const { isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const { busy, run } = useAction();

  const purge = async () => {
    const res = await run(
      () => api<Schemas["DemoPurgeOut"]>("/api/admin/demo-data", { method: "DELETE" }),
      (r) => `Removed ${r.products} demo products, ${r.combos} combos and ${r.coupons} coupons.`,
    );
    if (res) {
      setOpen(false);
      invalidate("/api/");
      onPurged();
    }
  };

  return (
    <>
      <Notice tone="warn">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1">
            <b>Demo data is live on the storefront.</b> Sample products, combos and a sample coupon (all marked “Demo”) were
            added so the site can be shown before real stock is entered. They are not real SLV stock or prices.
          </p>
          {isAdmin && (
            <button className="btn btn-danger btn-sm" onClick={() => setOpen(true)}>
              Remove demo data
            </button>
          )}
        </div>
      </Notice>
      <ConfirmDialog
        open={open}
        title="Remove all demo data?"
        confirmLabel="Yes, remove demo data"
        danger
        busy={busy}
        onConfirm={purge}
        onClose={() => setOpen(false)}
      >
        <p>This permanently deletes every item marked as demo:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>all demo products, with their variants, stock figures and images</li>
          <li>all demo combo offers and demo coupons</li>
          <li>those items in any customer’s cart or wishlist</li>
        </ul>
        <p>Orders already placed keep their own record of what was bought. Real products are not touched.</p>
        <p className="font-semibold text-red-200">This cannot be undone from the dashboard.</p>
      </ConfirmDialog>
    </>
  );
}

export function Dashboard() {
  const { data, error, loading, reload } = useApi<DashboardData>("/api/admin/dashboard", { auth: true });

  return (
    <>
      <AdminHeader title="Dashboard" description="Today’s sales, open work and anything that needs attention." />
      {error ? (
        <ErrorState error={error} retry={reload} />
      ) : loading || !data ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" role="status" aria-label="Loading dashboard">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="skeleton h-24" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {data.has_demo_data && <DemoDataNotice onPurged={reload} />}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat icon={IndianRupee} label="Sales today" value={money(data.sales_today)} sub={`${money(data.sales_total)} all time`} />
            <Stat icon={ShoppingBag} label="Orders today" value={data.orders_today} sub={`${data.orders_total} in total`} href="/admin/orders" />
            <Stat
              icon={ClipboardList}
              label="Orders in progress"
              value={data.orders_pending}
              sub={`${data.orders_completed} completed · ${data.orders_cancelled} cancelled`}
              href="/admin/orders?status=open"
            />
            <Stat icon={Wrench} label="Open repairs" value={data.repairs_open} sub={`${data.repairs_total} in total`} href="/admin/repairs" />
            <Stat
              icon={Package}
              label="Products on sale"
              value={data.products_available}
              sub={`${data.products_total} in the catalogue`}
              href="/admin/products"
            />
            <Stat
              icon={Boxes}
              label="Low stock variants"
              value={data.low_stock_count}
              alert={data.low_stock_count > 0}
              sub={data.low_stock_count > 0 ? "Needs restocking" : "All stocked"}
            />
            <Stat
              icon={Radar}
              label="Devices awaiting review"
              value={data.devices_awaiting_review}
              alert={data.devices_awaiting_review > 0}
              href="/admin/catalogue"
            />
            <Stat icon={MessageSquare} label="New enquiries" value={data.enquiries_new} alert={data.enquiries_new > 0} href="/admin/enquiries" />
            <Stat icon={Users} label="Customers" value={data.customers_total} href="/admin/customers" />
          </div>

          <RevenueChart />

          <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-white">Recent orders</h2>
                <Link href="/admin/orders" className="text-xs font-semibold uppercase tracking-widest text-gold-300 hover:text-gold-200">
                  All orders
                </Link>
              </div>
              {data.recent_orders.length === 0 ? (
                <EmptyState icon={ShoppingBag} title="No orders yet" body="New orders appear here as soon as customers place them." />
              ) : (
                <Table minWidth={560}>
                  <thead>
                    <tr>
                      <Th>Order</Th>
                      <Th>Customer</Th>
                      <Th>Status</Th>
                      <Th>Payment</Th>
                      <Th className="text-right">Total</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent_orders.map((o) => (
                      <tr key={o.id} className="hover:bg-white/3">
                        <Td>
                          <Link href={`/admin/orders/${o.order_number}`} className="font-semibold text-gold-200 hover:underline">
                            {o.order_number}
                          </Link>
                          <span className="block text-xs text-ink-400">{dateTime(o.created_at)}</span>
                        </Td>
                        <Td>
                          {o.customer_name}
                          <span className="block text-xs text-ink-400">{o.customer_phone}</span>
                        </Td>
                        <Td>
                          <StatusBadge status={o.status} />
                        </Td>
                        <Td>
                          <StatusBadge status={o.payment_status} />
                          <span className="mt-0.5 block text-xs text-ink-400">{o.payment_method === "cod" ? "Pay at store / on delivery" : humanize(o.payment_method)}</span>
                        </Td>
                        <Td className="text-right font-semibold text-white">{money(o.total)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </section>

            <section>
              <h2 className="mb-3 font-display text-lg font-bold text-white">Low stock</h2>
              {data.low_stock.length === 0 ? (
                <EmptyState icon={Boxes} title="Nothing is running low" body="Variants at or below their low-stock level are listed here." />
              ) : (
                <ul className="card divide-y divide-white/6">
                  {data.low_stock.map((v) => (
                    <li key={v.variant_id} className="flex items-center gap-3 px-4 py-3">
                      <TriangleAlert className={`size-4 shrink-0 ${v.stock === 0 ? "text-red-300" : "text-gold-300"}`} />
                      <div className="min-w-0 flex-1">
                        <Link href={`/admin/products/${v.product_id}`} className="block truncate text-sm font-semibold text-white hover:text-gold-200">
                          {v.product_name}
                        </Link>
                        <p className="truncate text-xs text-ink-400">
                          {v.variant_label || "Standard"} · {v.sku}
                        </p>
                      </div>
                      <p className="shrink-0 text-right text-sm">
                        <b className={v.stock === 0 ? "text-red-300" : "text-gold-200"}>{v.stock}</b>
                        <span className="block text-[0.7rem] text-ink-400">alert at {v.low_stock_threshold}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              {data.low_stock_count > data.low_stock.length && (
                <p className="mt-2 text-xs text-ink-400">
                  Showing {data.low_stock.length} of {data.low_stock_count}.
                </p>
              )}
            </section>
          </div>
        </div>
      )}
    </>
  );
}

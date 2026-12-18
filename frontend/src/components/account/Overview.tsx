"use client";

import Link from "next/link";
import { AlertCircle, MapPin, Package, Wrench } from "lucide-react";
import { PageHeader, Section } from "@/components/ui/Page";
import { ErrorState, LoadingBlock } from "@/components/ui/States";
import type { Me, OrderSummary, Paged, Repair } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { ProfileForm } from "./ProfileForm";
import { OrderRow, RepairRow, RowSkeletons } from "./rows";

export function Overview() {
  const me = useApi<Me>("/api/customers/profile", { auth: true });
  const orders = useApi<Paged<OrderSummary>>("/api/orders", { auth: true, query: { page: 1, page_size: 3 } });
  const repairs = useApi<Paged<Repair>>("/api/repairs", { auth: true, query: { page: 1, page_size: 3 } });

  const firstName = me.data?.user.name?.trim().split(/\s+/)[0];

  return (
    <>
      <PageHeader
        eyebrow="My account"
        title={firstName ? `Hello, ${firstName}` : "Your account"}
        description="Your details, orders, repair bookings and saved addresses in one place."
      />

      {me.data && !me.data.profile_complete && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-gold-400/40 bg-gold-400/10 p-4 text-sm text-gold-100" role="status">
          <AlertCircle className="mt-0.5 size-5 shrink-0 text-gold-300" />
          <p>
            <b className="font-semibold text-white">Add your mobile number to finish setting up.</b> The shop needs it before you
            can place an order or book a repair.
          </p>
        </div>
      )}

      <div className="space-y-6">
        <Section title="Your details">
          {me.loading && <LoadingBlock label="Loading your details…" />}
          {me.error && <ErrorState error={me.error} retry={me.reload} />}
          {me.data && <ProfileForm key={me.data.user.id} me={me.data} onSaved={me.mutate} />}
        </Section>

        <div className="grid gap-3 sm:grid-cols-3">
          <Link href="/account/orders" className="card flex items-center gap-3 p-4 hover:border-gold-400/40">
            <Package className="size-5 text-gold-300" />
            <span className="text-sm">
              <span className="block font-semibold text-white">Orders</span>
              <span className="text-ink-300">{orders.data ? `${orders.data.total} placed` : "View your orders"}</span>
            </span>
          </Link>
          <Link href="/account/repairs" className="card flex items-center gap-3 p-4 hover:border-gold-400/40">
            <Wrench className="size-5 text-leaf-300" />
            <span className="text-sm">
              <span className="block font-semibold text-white">Repairs</span>
              <span className="text-ink-300">{repairs.data ? `${repairs.data.total} booked` : "View your repairs"}</span>
            </span>
          </Link>
          <Link href="/account/addresses" className="card flex items-center gap-3 p-4 hover:border-gold-400/40">
            <MapPin className="size-5 text-gold-300" />
            <span className="text-sm">
              <span className="block font-semibold text-white">Addresses</span>
              <span className="text-ink-300">{me.data ? `${me.data.addresses_count ?? 0} saved` : "Manage addresses"}</span>
            </span>
          </Link>
        </div>

        <Section
          title="Recent orders"
          action={
            <Link href="/account/orders" className="text-xs font-semibold uppercase tracking-widest text-gold-300 hover:text-gold-200">
              All orders
            </Link>
          }
        >
          {orders.loading && <RowSkeletons count={2} />}
          {orders.error && <ErrorState error={orders.error} retry={orders.reload} />}
          {orders.data &&
            (orders.data.items.length ? (
              <div className="space-y-3">
                {orders.data.items.map((o) => (
                  <OrderRow key={o.id} order={o} />
                ))}
              </div>
            ) : (
              <p className="text-sm text-ink-300">
                You have not placed an order yet.{" "}
                <Link href="/products" className="font-semibold text-gold-300 hover:text-gold-200">
                  Browse the shop
                </Link>
              </p>
            ))}
        </Section>

        <Section
          title="Recent repairs"
          action={
            <Link href="/account/repairs" className="text-xs font-semibold uppercase tracking-widest text-gold-300 hover:text-gold-200">
              All repairs
            </Link>
          }
        >
          {repairs.loading && <RowSkeletons count={2} />}
          {repairs.error && <ErrorState error={repairs.error} retry={repairs.reload} />}
          {repairs.data &&
            (repairs.data.items.length ? (
              <div className="space-y-3">
                {repairs.data.items.map((r) => (
                  <RepairRow key={r.id} repair={r} />
                ))}
              </div>
            ) : (
              <p className="text-sm text-ink-300">
                No repair bookings yet.{" "}
                <Link href="/repairs/book" className="font-semibold text-gold-300 hover:text-gold-200">
                  Book a repair
                </Link>
              </p>
            ))}
        </Section>
      </div>
    </>
  );
}

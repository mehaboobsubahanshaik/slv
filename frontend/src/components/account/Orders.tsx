"use client";

import { useState } from "react";
import Link from "next/link";
import { Package } from "lucide-react";
import { PageHeader } from "@/components/ui/Page";
import { EmptyState, ErrorState, Pagination } from "@/components/ui/States";
import type { OrderSummary, Paged } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { OrderRow, RowSkeletons } from "./rows";

const PAGE_SIZE = 10;

export function Orders() {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<Paged<OrderSummary>>("/api/orders", {
    auth: true,
    query: { page, page_size: PAGE_SIZE },
  });

  return (
    <>
      <PageHeader eyebrow="My account" title="Your orders" description="Open an order to see its items, payment and delivery status." />
      {loading && <RowSkeletons count={4} />}
      {error && <ErrorState error={error} retry={reload} />}
      {data && !data.items.length && (
        <EmptyState
          icon={Package}
          title="No orders yet"
          body="When you place an order it will appear here with its status."
          action={
            <Link href="/products" className="btn btn-gold">
              Browse the shop
            </Link>
          }
        />
      )}
      {data && data.items.length > 0 && (
        <>
          <div className="space-y-3">
            {data.items.map((o) => (
              <OrderRow key={o.id} order={o} />
            ))}
          </div>
          <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
        </>
      )}
    </>
  );
}

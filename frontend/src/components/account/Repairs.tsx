"use client";

import { useState } from "react";
import Link from "next/link";
import { Wrench } from "lucide-react";
import { PageHeader } from "@/components/ui/Page";
import { EmptyState, ErrorState, Pagination } from "@/components/ui/States";
import type { Paged, Repair } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { RepairRow, RowSkeletons } from "./rows";

const PAGE_SIZE = 10;

export function Repairs() {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<Paged<Repair>>("/api/repairs", {
    auth: true,
    query: { page, page_size: PAGE_SIZE },
  });

  return (
    <>
      <PageHeader
        eyebrow="My account"
        title="Your repairs"
        description="Every repair booking with its latest status and the shop's updates."
        actions={
          <Link href="/repairs/book" className="btn btn-gold">
            Book a repair
          </Link>
        }
      />
      {loading && <RowSkeletons count={3} />}
      {error && <ErrorState error={error} retry={reload} />}
      {data && !data.items.length && (
        <EmptyState
          icon={Wrench}
          title="No repair bookings yet"
          body="Book a repair and follow each step here, from diagnosis to pickup."
          action={
            <Link href="/repairs/book" className="btn btn-gold">
              Book a repair
            </Link>
          }
        />
      )}
      {data && data.items.length > 0 && (
        <>
          <div className="space-y-3">
            {data.items.map((r) => (
              <RepairRow key={r.id} repair={r} />
            ))}
          </div>
          <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
        </>
      )}
    </>
  );
}

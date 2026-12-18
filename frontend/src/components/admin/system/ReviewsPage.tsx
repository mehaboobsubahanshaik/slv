"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Star } from "lucide-react";
import { EmptyState, ErrorState, LoadingBlock, Pagination, StatusBadge } from "@/components/ui/States";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { AdminHeader } from "../AdminShell";
import { useAction, type Schemas } from "../shared";

type Review = Schemas["ReviewOut"];
type ReviewPage = Schemas["Page_ReviewOut_"];

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`size-4 ${n <= rating ? "fill-gold-400 text-gold-400" : "text-ink-500"}`} />
      ))}
    </span>
  );
}

export function ReviewsPage() {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload, mutate } = useApi<ReviewPage>("/api/admin/reviews", { auth: true, query: { page, page_size: 25 } });
  const [pending, setPending] = useState<number | null>(null);
  const { run } = useAction();

  const moderate = async (r: Review, approve: boolean) => {
    setPending(r.id);
    const saved = await run(
      () => api<Review>(`/api/admin/reviews/${r.id}`, { method: "PUT", body: { is_approved: approve } }),
      approve ? "Review is now shown on the product page" : "Review hidden from the product page",
    );
    setPending(null);
    if (saved && data) mutate({ ...data, items: data.items.map((x) => (x.id === saved.id ? saved : x)) });
  };

  return (
    <>
      <AdminHeader title="Reviews" description="Reviews written by customers. Hide anything abusive or off-topic — reviews are never edited or written by the shop." />
      {error ? (
        <ErrorState error={error} retry={reload} />
      ) : loading || !data ? (
        <LoadingBlock />
      ) : data.items.length === 0 ? (
        <EmptyState icon={Star} title="No reviews yet" body="Reviews appear here when customers rate products they bought." />
      ) : (
        <>
          <ul className="space-y-3">
            {data.items.map((r) => {
              const shown = r.is_approved !== false;
              return (
                <li key={r.id} className={`card p-4 ${shown ? "" : "opacity-70"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Stars rating={r.rating} />
                      {r.title && <p className="mt-1 font-semibold text-white">{r.title}</p>}
                      {r.body && <p className="mt-1 whitespace-pre-wrap text-sm text-ink-200">{r.body}</p>}
                      <p className="mt-2 text-xs text-ink-400">
                        {r.author_name} · {dateTime(r.created_at)} ·{" "}
                        <Link href={`/admin/products/${r.product_id}`} className="text-gold-200 hover:underline">
                          product #{r.product_id}
                        </Link>
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <StatusBadge status={shown ? "active" : "hidden"} label={shown ? "Shown" : "Hidden"} />
                      <button className={`btn btn-sm ${shown ? "btn-danger" : "btn-outline"}`} disabled={pending === r.id} onClick={() => moderate(r, !shown)}>
                        {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />} {shown ? "Hide" : "Show"}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
        </>
      )}
    </>
  );
}

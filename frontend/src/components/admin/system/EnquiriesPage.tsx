"use client";

import { useState, type FormEvent } from "react";
import { MessageSquare } from "lucide-react";
import { EmptyState, ErrorState, LoadingBlock, Pagination, StatusBadge } from "@/components/ui/States";
import { api } from "@/lib/api";
import { dateTime, humanize } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { AdminHeader } from "../AdminShell";
import { ChipTabs, plain, useAction, type Schemas } from "../shared";

type Enquiry = Schemas["EnquiryOut"];
type EnquiryPage = Schemas["Page_EnquiryOut_"];

/** Mirrors backend EnquiryType and the enquiry status values (new | in_progress | closed). */
const TYPES = [
  { value: "", label: "All types" },
  { value: "contact", label: "Contact" },
  { value: "recharge", label: "Recharge" },
  { value: "product", label: "Product" },
  { value: "delivery", label: "Delivery" },
  { value: "feedback", label: "Feedback" },
] as const;
const STATUSES = [
  { value: "new", label: "New" },
  { value: "in_progress", label: "In progress" },
  { value: "closed", label: "Closed" },
  { value: "", label: "All" },
] as const;
const STATUS_LABEL: Record<string, string> = { new: "New", in_progress: "In progress", closed: "Closed" };

function EnquiryCard({ enquiry, onSaved }: { enquiry: Enquiry; onSaved: (e: Enquiry) => void }) {
  const [status, setStatus] = useState(enquiry.status);
  const [note, setNote] = useState(enquiry.staff_note ?? "");
  const { busy, run } = useAction();
  const dirty = status !== enquiry.status || note !== (enquiry.staff_note ?? "");
  const extra = Object.entries(enquiry.data ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== "");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const saved = await run(
      () => api<Enquiry>(`/api/admin/enquiries/${enquiry.id}`, { method: "PUT", body: { status, staff_note: note.trim() } }),
      "Enquiry updated",
    );
    if (saved) onSaved(saved);
  };

  return (
    <li className="card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className="chip capitalize">{enquiry.type}</span>
            <span className="font-semibold text-white">{enquiry.name}</span>
          </p>
          <p className="mt-1 text-xs text-ink-300">
            {enquiry.phone && (
              <a href={`tel:${enquiry.phone}`} className="text-gold-200 hover:underline">
                {enquiry.phone}
              </a>
            )}
            {enquiry.phone && enquiry.email ? " · " : ""}
            {enquiry.email && (
              <a href={`mailto:${enquiry.email}`} className="text-gold-200 hover:underline">
                {enquiry.email}
              </a>
            )}
            <span className="text-ink-400"> · {dateTime(enquiry.created_at)}</span>
          </p>
        </div>
        <StatusBadge status={enquiry.status} label={STATUS_LABEL[enquiry.status] ?? enquiry.status} />
      </div>
      {enquiry.subject && <p className="mt-3 text-sm font-semibold text-white">{enquiry.subject}</p>}
      <p className="mt-1 whitespace-pre-wrap text-sm text-ink-200">{enquiry.message}</p>
      {extra.length > 0 && (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border border-white/8 p-3 text-sm sm:grid-cols-3">
          {extra.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[0.7rem] font-semibold uppercase tracking-wider text-ink-400">{humanize(k)}</dt>
              <dd className="break-words text-ivory">{plain(v)}</dd>
            </div>
          ))}
        </dl>
      )}
      {enquiry.type === "recharge" && (
        <p className="mt-2 text-xs text-ink-400">Recharges are done at the shop — this is only a request to be contacted, no payment was taken online.</p>
      )}
      <form onSubmit={submit} className="mt-3 grid gap-2 border-t border-white/8 pt-3 sm:grid-cols-[11rem_1fr_auto]">
        <select className="field" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="new">New</option>
          <option value="in_progress">In progress</option>
          <option value="closed">Closed</option>
        </select>
        <input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Staff note (not shown to the customer)" aria-label="Staff note" maxLength={2000} />
        <button className="btn btn-outline" disabled={busy || !dirty}>
          Save
        </button>
      </form>
    </li>
  );
}

export function EnquiriesPage() {
  const [type, setType] = useState<string>("");
  const [status, setStatus] = useState<string>("new");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload, mutate } = useApi<EnquiryPage>("/api/admin/enquiries", {
    auth: true,
    query: { type, status, page, page_size: 25 },
  });
  const reset = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    setPage(1);
  };

  return (
    <>
      <AdminHeader title="Enquiries" description="Messages from the contact form, recharge requests, product and delivery questions, and feedback." />
      <div className="mb-4 space-y-2">
        <ChipTabs options={STATUSES} value={status} onChange={reset(setStatus)} label="Enquiry status" />
        <ChipTabs options={TYPES} value={type} onChange={reset(setType)} label="Enquiry type" />
      </div>
      {error ? (
        <ErrorState error={error} retry={reload} />
      ) : loading || !data ? (
        <LoadingBlock />
      ) : data.items.length === 0 ? (
        <EmptyState icon={MessageSquare} title={status === "new" ? "No new enquiries" : "No enquiries match these filters"} body="Messages sent from the website appear here." />
      ) : (
        <>
          <ul className="space-y-3">
            {data.items.map((e) => (
              <EnquiryCard key={`${e.id}-${e.status}-${e.staff_note ?? ""}`} enquiry={e} onSaved={(saved) => mutate({ ...data, items: data.items.map((x) => (x.id === saved.id ? saved : x)) })} />
            ))}
          </ul>
          <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
        </>
      )}
    </>
  );
}

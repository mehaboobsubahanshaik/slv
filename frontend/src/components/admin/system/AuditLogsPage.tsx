"use client";

import { useState } from "react";
import { ScrollText } from "lucide-react";
import { EmptyState, ErrorState, Pagination } from "@/components/ui/States";
import { dateTime, humanize } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { AdminHeader } from "../AdminShell";
import { AdminOnly, SearchBox, Table, TableSkeleton, Td, Th, plain, type Schemas } from "../shared";

type LogPage = Schemas["Page_AuditLogOut_"];

/** entity_type values the backend writes; the filter is an exact match on these. */
const ENTITIES = [
  "product",
  "product_variant",
  "brand",
  "category",
  "service_category",
  "order",
  "repair",
  "global_device",
  "catalogue_sync_log",
  "combo",
  "coupon",
  "banner",
  "notification",
  "review",
  "enquiry",
  "user",
  "store_settings",
  "demo_data",
] as const;

function Details({ details }: { details: Record<string, unknown> }) {
  const entries = Object.entries(details ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== "");
  if (entries.length === 0) return <span className="text-ink-400">—</span>;
  return (
    <ul className="space-y-0.5">
      {entries.map(([k, v]) => (
        <li key={k} className="break-words">
          <span className="text-ink-400">{humanize(k)}: </span>
          {plain(v)}
        </li>
      ))}
    </ul>
  );
}

function AuditLogs() {
  const [action, setAction] = useState("");
  const [entity, setEntity] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<LogPage>("/api/admin/audit-logs", {
    auth: true,
    query: { action, entity_type: entity, page, page_size: 50 },
  });

  return (
    <>
      <AdminHeader title="Audit log" description="A permanent record of changes made in this admin area: who did what, and when. Entries cannot be edited or deleted." />
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto]">
        <SearchBox
          value={action}
          onChange={(v) => {
            setAction(v.trim());
            setPage(1);
          }}
          placeholder="Action starts with… e.g. order or product.update"
        />
        <select
          className="field sm:w-56"
          value={entity}
          aria-label="Record type"
          onChange={(e) => {
            setEntity(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All record types</option>
          {ENTITIES.map((e) => (
            <option key={e} value={e}>
              {humanize(e)}
            </option>
          ))}
        </select>
      </div>
      {error ? (
        <ErrorState error={error} retry={reload} />
      ) : loading || !data ? (
        <TableSkeleton />
      ) : data.items.length === 0 ? (
        <EmptyState icon={ScrollText} title={action || entity ? "No entries match these filters" : "Nothing has been recorded yet"} body="Changes to products, orders, repairs, offers, people and settings are listed here." />
      ) : (
        <>
          <Table minWidth={860}>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Who</Th>
                <Th>Action</Th>
                <Th>Record</Th>
                <Th>Details</Th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((l) => (
                <tr key={l.id} className="align-top">
                  <Td className="whitespace-nowrap text-ink-200">{dateTime(l.created_at)}</Td>
                  <Td>
                    <span className="block max-w-52 truncate text-white">{l.actor_email ?? (l.actor_id ? `User #${l.actor_id}` : "System")}</span>
                    {l.ip_address && <span className="text-xs text-ink-400">{l.ip_address}</span>}
                  </Td>
                  <Td>
                    <code className="rounded bg-white/6 px-1.5 py-0.5 text-xs text-gold-200">{l.action}</code>
                  </Td>
                  <Td className="whitespace-nowrap text-ink-200">
                    {humanize(l.entity_type)}
                    {l.entity_id ? ` #${l.entity_id}` : ""}
                  </Td>
                  <Td className="max-w-sm text-xs text-ink-200">
                    <Details details={l.details ?? {}} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
        </>
      )}
    </>
  );
}

export function AuditLogsPage() {
  return (
    <AdminOnly>
      <AuditLogs />
    </AdminOnly>
  );
}

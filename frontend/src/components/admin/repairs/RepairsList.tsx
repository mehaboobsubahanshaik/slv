"use client";

import { useState } from "react";
import Link from "next/link";
import { Wrench } from "lucide-react";
import { EmptyState, ErrorState, Pagination, StatusBadge } from "@/components/ui/States";
import { dateOnly, dateTime, money } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { AdminHeader } from "../AdminShell";
import { ChipTabs, SearchBox, Table, TableSkeleton, Td, Th, type Schemas } from "../shared";
import { REPAIR_LABELS, REPAIR_STATUSES, REPAIR_TONE, serviceModeLabel } from "./constants";

type RepairPage = Schemas["Page_RepairOut_"];
type Staff = Schemas["AdminUserOut"];

const TABS = [
  { value: "open", label: "Open" },
  { value: "all", label: "All" },
  ...REPAIR_STATUSES.map((s) => ({ value: s as string, label: REPAIR_LABELS[s] })),
];

export function RepairsList() {
  const [status, setStatus] = useState("open");
  const [q, setQ] = useState("");
  const [tech, setTech] = useState("");
  const [page, setPage] = useState(1);
  const technicians = useApi<Staff[]>("/api/admin/technicians", { auth: true });
  const { data, error, loading, reload } = useApi<RepairPage>("/api/admin/repairs", {
    auth: true,
    query: { status: status === "all" ? undefined : status, q, technician_id: tech, page, page_size: 25 },
  });
  const reset = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  return (
    <>
      <AdminHeader title="Repairs" description="Service bookings — receive the device, diagnose, share an estimate and track the work." />
      <div className="mb-4 space-y-3">
        <ChipTabs options={TABS} value={status} onChange={reset(setStatus)} label="Repair status" />
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <SearchBox value={q} onChange={reset(setQ)} placeholder="Ticket, customer, phone, brand or model" />
          <select className="field sm:w-56" value={tech} onChange={(e) => reset(setTech)(e.target.value)} aria-label="Technician">
            <option value="">Any technician</option>
            {(technicians.data ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? (
        <ErrorState error={error} retry={reload} />
      ) : loading || !data ? (
        <TableSkeleton />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title={status === "open" && !q && !tech ? "No open repairs" : "No repairs match these filters"}
          body="Repair bookings made on the website appear here."
        />
      ) : (
        <>
          <Table minWidth={860}>
            <thead>
              <tr>
                <Th>Ticket</Th>
                <Th>Customer</Th>
                <Th>Device</Th>
                <Th>Service</Th>
                <Th>Status</Th>
                <Th>Technician</Th>
                <Th className="text-right">Estimate</Th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((r) => (
                <tr key={r.id} className="hover:bg-white/3">
                  <Td>
                    <Link href={`/admin/repairs/${r.ticket_number}`} className="font-semibold text-gold-200 hover:underline">
                      {r.ticket_number}
                    </Link>
                    <span className="block text-xs text-ink-400">{dateTime(r.created_at)}</span>
                  </Td>
                  <Td>
                    {r.customer_name}
                    <a href={`tel:${r.customer_phone}`} className="block text-xs text-ink-300 hover:text-gold-200">
                      {r.customer_phone}
                    </a>
                  </Td>
                  <Td>
                    {r.brand_name} {r.model}
                    <span className="block text-xs text-ink-400">
                      {serviceModeLabel(r.service_mode)}
                      {r.preferred_date ? ` · prefers ${dateOnly(r.preferred_date)}` : ""}
                    </span>
                  </Td>
                  <Td className="text-ink-200">{r.service_category?.name ?? "—"}</Td>
                  <Td>
                    <StatusBadge status={REPAIR_TONE[r.status]} label={REPAIR_LABELS[r.status] ?? r.status} />
                    {r.awaiting_customer_approval && <span className="mt-0.5 block text-xs text-gold-300">Waiting for customer</span>}
                  </Td>
                  <Td className="text-ink-200">{r.technician_name ?? "Unassigned"}</Td>
                  <Td className="text-right">
                    {r.estimate_amount != null ? money(r.estimate_amount) : "—"}
                    {r.estimate_approved === true && <span className="block text-xs text-leaf-300">Approved</span>}
                    {r.estimate_approved === false && <span className="block text-xs text-red-300">Declined</span>}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="mt-3 text-xs text-ink-400">
            {data.total} repair{data.total === 1 ? "" : "s"}
          </p>
          <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
        </>
      )}
    </>
  );
}

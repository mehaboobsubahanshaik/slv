"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { Download, Radar, RefreshCw, Search } from "lucide-react";
import { Field } from "@/components/ui/Field";
import { EmptyState, ErrorState, Pagination, Spinner, StatusBadge } from "@/components/ui/States";
import { api, mediaUrl } from "@/lib/api";
import { dateTime } from "@/lib/format";
import type { Brand, AdminSettings } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { AdminHeader } from "../AdminShell";
import { AdminOnly, ChipTabs, Notice, SearchBox, Table, TableSkeleton, Td, Th, errMsg, plain, useAction, type Schemas } from "../shared";
import { DEVICE_LABELS, DEVICE_STATUSES, DEVICE_TONE, SYNC_TONE } from "./constants";
import { DeviceModal } from "./DeviceModal";

type DevicePage = Schemas["Page_DeviceOut_"];
type Device = Schemas["DeviceDetailOut"];
type SyncLog = Schemas["SyncLogOut"];
type LogPage = Schemas["Page_SyncLogOut_"];
type SourceResult = Schemas["SourceSearchResult"];

const VIEWS = [
  { value: "devices", label: "Devices" },
  { value: "source", label: "Find a device" },
  { value: "logs", label: "Sync history" },
] as const;

const STATUS_TABS = [
  { value: "pending", label: "Needs review" },
  { value: "all", label: "All" },
  ...DEVICE_STATUSES.map((s) => ({ value: s as string, label: DEVICE_LABELS[s] })),
];

/* ---------------------------------------------------------------- devices */
function DevicesView({ onOpen, refreshKey }: { onOpen: (id: number) => void; refreshKey: number }) {
  const [status, setStatus] = useState("pending");
  const [q, setQ] = useState("");
  const [brand, setBrand] = useState("");
  const [page, setPage] = useState(1);
  const brands = useApi<Brand[]>("/api/brands", { ttl: 120 });
  const { data, error, loading, reload } = useApi<DevicePage>("/api/admin/catalogue/devices", {
    auth: true,
    query: {
      status: status === "all" ? undefined : status === "pending" ? "discovered,awaiting_verification" : status,
      q,
      brand,
      page,
      page_size: 25,
    },
  });
  // a device was reviewed or imported elsewhere on this page: fetch the list again
  const handled = useRef(refreshKey);
  useEffect(() => {
    if (handled.current === refreshKey) return;
    handled.current = refreshKey;
    reload();
  }, [refreshKey, reload]);
  const reset = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  return (
    <>
      <div className="mb-4 space-y-3">
        <ChipTabs options={STATUS_TABS} value={status} onChange={reset(setStatus)} label="Device status" />
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <SearchBox value={q} onChange={reset(setQ)} placeholder="Model or brand" />
          <select className="field sm:w-52" value={brand} onChange={(e) => reset(setBrand)(e.target.value)} aria-label="Brand">
            <option value="">All brands</option>
            {(brands.data ?? []).map((b) => (
              <option key={b.id} value={b.slug}>
                {b.name}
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
          icon={Radar}
          title={status === "pending" && !q && !brand ? "Nothing is waiting for review" : "No devices match these filters"}
          body="Newly launched phones found by the catalogue sync appear here as “Discovered”. Nothing is shown to customers until an admin approves it and creates a product."
        />
      ) : (
        <>
          <Table minWidth={820}>
            <thead>
              <tr>
                <Th>Device</Th>
                <Th>Release</Th>
                <Th>Status</Th>
                <Th>India</Th>
                <Th>Source</Th>
                <Th>First seen</Th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((d) => {
                const img = mediaUrl(d.image_url);
                return (
                  <tr key={d.id} className="cursor-pointer hover:bg-white/3" onClick={() => onOpen(d.id)}>
                    <Td>
                      <button className="flex items-center gap-3 text-left" onClick={(e) => (e.stopPropagation(), onOpen(d.id))}>
                        <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-ink-850 text-ink-400">
                          {img ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={img} alt="" className="size-full object-contain" loading="lazy" />
                          ) : (
                            <Radar className="size-5" />
                          )}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-white">{d.name}</span>
                          <span className="block truncate text-xs text-ink-400">{d.brand_name}</span>
                        </span>
                      </button>
                    </Td>
                    <Td className="text-ink-200">{d.release_status ?? d.announced ?? "—"}</Td>
                    <Td>
                      <StatusBadge status={DEVICE_TONE[d.status]} label={DEVICE_LABELS[d.status] ?? d.status} />
                      {d.verified && <span className="mt-0.5 block text-xs text-leaf-300">Verified</span>}
                    </Td>
                    <Td className="text-ink-200">{d.india_available === true ? "Yes" : d.india_available === false ? "No" : "Not checked"}</Td>
                    <Td className="text-ink-200">{d.source}</Td>
                    <Td className="whitespace-nowrap text-xs text-ink-300">{dateTime(d.first_seen_at)}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
        </>
      )}
    </>
  );
}

/* ----------------------------------------------------------- source search */
function SourceView({ configured, onOpen }: { configured: boolean | null; onOpen: (id: number) => void }) {
  const [q, setQ] = useState("");
  const [brand, setBrand] = useState("");
  const [results, setResults] = useState<SourceResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [importing, setImporting] = useState<string | null>(null);
  const { run } = useAction();

  const search = async (e: FormEvent) => {
    e.preventDefault();
    if (q.trim().length < 2) return setError("Type at least 2 letters of the model name.");
    setError(null);
    setSearching(true);
    try {
      setResults(await api<SourceResult[]>("/api/admin/catalogue/source/search", { query: { q: q.trim(), brand: brand.trim() } }));
    } catch (err) {
      setResults(null);
      setError(errMsg(err));
    } finally {
      setSearching(false);
    }
  };

  const importOne = async (r: SourceResult) => {
    setImporting(r.source_id);
    const device = await run(() => api<Device>("/api/admin/catalogue/source/import", { body: { source_id: r.source_id } }), (d) => `${d.name} imported as “Discovered”`);
    setImporting(null);
    if (device) {
      setResults((list) => list?.map((x) => (x.source_id === r.source_id ? { ...x, already_imported: true } : x)) ?? null);
      onOpen(device.id);
    }
  };

  return (
    <div className="space-y-4">
      {configured === false && (
        <Notice tone="warn">
          The device source is not connected on this server (the <code>GSMARENA_API_KEY</code> setting is empty), so searching and importing will not work
          until it is added to the backend configuration.
        </Notice>
      )}
      <form onSubmit={search} className="card grid gap-3 p-4 sm:grid-cols-[1.5fr_1fr_auto] sm:items-end" noValidate>
        <Field label="Model name" htmlFor="src-q" required>
          <input id="src-q" className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. a model you want to add" />
        </Field>
        <Field label="Brand (optional)" htmlFor="src-brand">
          <input id="src-brand" className="field" value={brand} onChange={(e) => setBrand(e.target.value)} />
        </Field>
        <button className="btn btn-gold" disabled={searching}>
          {searching ? <Spinner className="size-4" /> : <Search className="size-4" />} Search
        </button>
        <p className="text-xs text-ink-400 sm:col-span-3">Each search and each import uses the device-data service’s paid credits.</p>
      </form>
      {error && <Notice tone="bad">{error}</Notice>}
      {results && results.length === 0 && <EmptyState icon={Search} title="No devices found" body="Check the spelling or try a shorter model name." />}
      {results && results.length > 0 && (
        <ul className="card divide-y divide-white/6">
          {results.map((r) => (
            <li key={r.source_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-white">{r.name}</span>
                <span className="text-xs text-ink-400">
                  {r.brand ?? "Brand not given"}
                  {r.url && (
                    <a href={r.url} target="_blank" rel="noopener noreferrer" className="ml-2 text-gold-200 hover:underline">
                      view at source
                    </a>
                  )}
                </span>
              </span>
              {r.already_imported ? (
                <StatusBadge status="approved" label="Already in the list" />
              ) : (
                <button className="btn btn-outline btn-sm" onClick={() => importOne(r)} disabled={importing !== null}>
                  {importing === r.source_id ? <Spinner className="size-4" /> : <Download className="size-4" />} Import
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* -------------------------------------------------------------- sync logs */
function LogsView({ configured, scheduled, onSynced }: { configured: boolean | null; scheduled: boolean; onSynced: () => void }) {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<LogPage>("/api/admin/catalogue/logs", { auth: true, query: { page, page_size: 25 } });
  const [last, setLast] = useState<SyncLog | null>(null);
  const { busy, run } = useAction();

  const sync = async () => {
    const entry = await run(() => api<SyncLog>("/api/admin/catalogue/sync", { method: "POST" }));
    if (entry) {
      setLast(entry);
      reload();
      onSynced();
    }
  };

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="min-w-0 flex-1 text-sm text-ink-300">
          The sync looks for newly launched phones and adds them as “Discovered”.{scheduled ? " It also runs automatically once a day." : ""}
        </p>
        <button className="btn btn-gold" onClick={sync} disabled={busy}>
          {busy ? <Spinner className="size-4" /> : <RefreshCw className="size-4" />} Sync now
        </button>
      </div>
      {configured === false && !last && (
        <Notice tone="warn">
          The device source is not connected on this server (<code>GSMARENA_API_KEY</code> is empty). “Sync now” will only record that nothing was fetched.
        </Notice>
      )}
      {last && (
        <Notice tone={last.status === "success" ? "good" : last.status === "partial" ? "warn" : "bad"}>
          <b className="capitalize">{last.status.replace(/_/g, " ")}.</b> {last.message ?? ""} Seen {last.devices_seen}, added {last.devices_added}, updated{" "}
          {last.devices_updated}.
        </Notice>
      )}
      {error ? (
        <ErrorState error={error} retry={reload} />
      ) : loading || !data ? (
        <TableSkeleton />
      ) : data.items.length === 0 ? (
        <EmptyState icon={RefreshCw} title="No syncs have run yet" body="Each run is recorded here with what it found." />
      ) : (
        <>
          <Table minWidth={760}>
            <thead>
              <tr>
                <Th>Started</Th>
                <Th>Trigger</Th>
                <Th>Result</Th>
                <Th className="text-right">Seen</Th>
                <Th className="text-right">Added</Th>
                <Th className="text-right">Updated</Th>
                <Th>Message</Th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((l) => (
                <tr key={l.id}>
                  <Td className="whitespace-nowrap">
                    {dateTime(l.started_at)}
                    <span className="block text-xs text-ink-400">{l.source}</span>
                  </Td>
                  <Td className="capitalize text-ink-200">{l.trigger}</Td>
                  <Td>
                    <StatusBadge status={SYNC_TONE[l.status]} label={l.status.replace(/_/g, " ")} />
                  </Td>
                  <Td className="text-right">{l.devices_seen}</Td>
                  <Td className="text-right">{l.devices_added}</Td>
                  <Td className="text-right">{l.devices_updated}</Td>
                  <Td className="max-w-xs text-xs text-ink-300">
                    {l.message ?? "—"}
                    {(l.errors ?? []).length > 0 && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-red-300">{(l.errors ?? []).length} error(s)</summary>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4">
                          {(l.errors ?? []).map((e, i) => (
                            <li key={i}>{plain(e)}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------- page */
function Catalogue() {
  const params = useSearchParams();
  const linked = Number(params.get("device"));
  const [view, setView] = useState<(typeof VIEWS)[number]["value"]>("devices");
  const [open, setOpen] = useState<number | null>(Number.isInteger(linked) && linked > 0 ? linked : null);
  const [refreshKey, setRefreshKey] = useState(0);
  const settings = useApi<AdminSettings>("/api/admin/settings", { auth: true });
  const integrations = (settings.data?.integrations ?? null) as Record<string, unknown> | null;
  const configured = integrations ? Boolean(integrations.catalogue_source) : null;
  const scheduled = Boolean(integrations?.catalogue_source && integrations?.catalogue_sync_enabled);
  const bump = () => setRefreshKey((k) => k + 1);

  return (
    <>
      <AdminHeader
        title="Device catalogue"
        description="Newly launched phones found from the device-data source. Review each one, approve it as a catalogue entry, then create a product with the shop’s own price and stock. Nothing is published automatically."
      />
      <div className="mb-5">
        <ChipTabs options={VIEWS} value={view} onChange={setView} label="Catalogue section" />
      </div>
      {view === "devices" && <DevicesView onOpen={setOpen} refreshKey={refreshKey} />}
      {view === "source" && <SourceView configured={configured} onOpen={setOpen} />}
      {view === "logs" && <LogsView configured={configured} scheduled={scheduled} onSynced={bump} />}
      {open !== null && <DeviceModal key={open} deviceId={open} onClose={() => setOpen(null)} onChanged={bump} />}
    </>
  );
}

export function CataloguePage() {
  return (
    <AdminOnly>
      <Catalogue />
    </AdminOnly>
  );
}

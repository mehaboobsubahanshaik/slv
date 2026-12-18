"use client";

import { useState } from "react";
import Link from "next/link";
import { Package, Plus } from "lucide-react";
import { DemoBadge } from "@/components/shop/Price";
import { ProductImage } from "@/components/shop/ProductImage";
import { EmptyState, ErrorState, Pagination, StatusBadge } from "@/components/ui/States";
import { money } from "@/lib/format";
import type { Brand } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { useAuth } from "@/lib/useAuth";
import { AdminHeader } from "../AdminShell";
import { SearchBox, Table, TableSkeleton, Td, Th, Toggle, type Schemas } from "../shared";
import { DEPARTMENTS, PRODUCT_STATUSES, PRODUCT_STATUS_SHORT, SORTS } from "./constants";

type ProductPage = Schemas["Page_AdminProductOut_"];

export function ProductsList() {
  const { isAdmin } = useAuth();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [department, setDepartment] = useState("");
  const [brand, setBrand] = useState("");
  const [demo, setDemo] = useState("");
  const [archived, setArchived] = useState(false);
  const [sort, setSort] = useState("latest");
  const [page, setPage] = useState(1);
  const brands = useApi<Brand[]>("/api/brands", { ttl: 120 });

  const { data, error, loading, reload } = useApi<ProductPage>("/api/admin/products", {
    auth: true,
    query: {
      q,
      status,
      department,
      brand,
      is_demo: demo === "" ? undefined : demo === "demo",
      include_archived: archived || status === "discontinued" ? true : undefined,
      sort,
      page,
      page_size: 25,
    },
  });
  const reset = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };
  const filtered = Boolean(q || status || department || brand || demo);

  return (
    <>
      <AdminHeader
        title="Products"
        description="Everything in the shop catalogue. Prices and stock are entered by the shop — nothing is published automatically."
        actions={
          isAdmin && (
            <Link href="/admin/products/new" className="btn btn-gold">
              <Plus className="size-4" /> New product
            </Link>
          )
        }
      />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.6fr_repeat(5,minmax(0,1fr))]">
        <SearchBox value={q} onChange={reset(setQ)} placeholder="Name, model, brand or category" className="sm:col-span-2 lg:col-span-1" />
        <select className="field" value={status} onChange={(e) => reset(setStatus)(e.target.value)} aria-label="Status">
          <option value="">Any status</option>
          {PRODUCT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {PRODUCT_STATUS_SHORT[s]}
            </option>
          ))}
        </select>
        <select className="field" value={department} onChange={(e) => reset(setDepartment)(e.target.value)} aria-label="Department">
          <option value="">All departments</option>
          {DEPARTMENTS.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>
        <select className="field" value={brand} onChange={(e) => reset(setBrand)(e.target.value)} aria-label="Brand">
          <option value="">All brands</option>
          {(brands.data ?? []).map((b) => (
            <option key={b.id} value={b.slug}>
              {b.name}
            </option>
          ))}
        </select>
        <select className="field" value={demo} onChange={(e) => reset(setDemo)(e.target.value)} aria-label="Demo or real">
          <option value="">Real and demo</option>
          <option value="real">Real products only</option>
          <option value="demo">Demo items only</option>
        </select>
        <select className="field" value={sort} onChange={(e) => reset(setSort)(e.target.value)} aria-label="Sort">
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <div className="mb-4">
        <Toggle checked={archived} onChange={reset(setArchived)} label="Include archived products" />
      </div>

      {error ? (
        <ErrorState error={error} retry={reload} />
      ) : loading || !data ? (
        <TableSkeleton cols={6} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={Package}
          title={filtered ? "No products match these filters" : "No products yet"}
          body={filtered ? "Try clearing a filter or the search." : "Add the first product with its price and stock to put it on sale."}
          action={
            !filtered && isAdmin ? (
              <Link href="/admin/products/new" className="btn btn-gold">
                <Plus className="size-4" /> New product
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          <Table minWidth={900}>
            <thead>
              <tr>
                <Th>Product</Th>
                <Th>Department</Th>
                <Th>Status</Th>
                <Th className="text-right">Price</Th>
                <Th className="text-right">Stock</Th>
                <Th className="text-right">Variants</Th>
                <Th className="text-right">Sold</Th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p.id} className={`hover:bg-white/3 ${p.archived_at ? "opacity-60" : ""}`}>
                  <Td>
                    <Link href={`/admin/products/${p.id}`} className="flex items-center gap-3">
                      <span className="block size-11 shrink-0 overflow-hidden rounded-lg bg-ink-850">
                        <ProductImage src={p.image_url} alt={p.name} department={p.department} />
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span className="truncate font-semibold text-white hover:text-gold-200">{p.name}</span>
                          {p.is_demo && <DemoBadge />}
                        </span>
                        <span className="block truncate text-xs text-ink-400">
                          {[p.brand?.name, p.category?.name, p.is_featured ? "Featured" : null, p.is_new_arrival ? "New arrival" : null]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </span>
                      </span>
                    </Link>
                  </Td>
                  <Td className="capitalize text-ink-200">{p.department}</Td>
                  <Td>
                    <StatusBadge status={p.status} label={p.archived_at ? "Archived" : PRODUCT_STATUS_SHORT[p.status]} />
                  </Td>
                  <Td className="text-right">
                    {p.price != null ? money(p.price) : <span className="text-ink-400">Not set</span>}
                    {p.mrp != null && p.price != null && p.mrp > p.price && <s className="block text-xs text-ink-400">{money(p.mrp)}</s>}
                  </Td>
                  <Td className={`text-right font-semibold ${(p.total_stock ?? 0) === 0 ? "text-red-300" : "text-white"}`}>{p.total_stock ?? 0}</Td>
                  <Td className="text-right">{p.variant_count ?? 0}</Td>
                  <Td className="text-right">{p.units_sold ?? 0}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="mt-3 text-xs text-ink-400">
            {data.total} product{data.total === 1 ? "" : "s"}
          </p>
          <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
        </>
      )}
    </>
  );
}

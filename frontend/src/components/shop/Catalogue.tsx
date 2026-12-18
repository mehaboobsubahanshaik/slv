"use client";

import { useCallback, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PackageSearch, SlidersHorizontal, X } from "lucide-react";
import { PageHeader, PageShell } from "@/components/ui/Page";
import { EmptyState, ErrorState, Pagination } from "@/components/ui/States";
import { Modal } from "@/components/ui/Modal";
import type { Brand, Category, ProductPage, Store } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { ProductCard, ProductGridSkeleton } from "./ProductCard";

export type CatalogueFixed = {
  department?: "mobiles" | "accessories" | "gadgets";
  brand?: string;
  category?: string;
  offers?: boolean;
  new_arrivals?: boolean;
  featured?: boolean;
  sort?: "latest" | "popular" | "price_asc" | "price_desc";
};

const DEPARTMENTS = [
  ["", "All"],
  ["mobiles", "Mobiles"],
  ["accessories", "Accessories"],
  ["gadgets", "Gadgets"],
] as const;

const SORTS = [
  ["latest", "Newest first"],
  ["popular", "Most popular"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
] as const;

const PAGE_SIZE = 24;

export function DemoNotice() {
  const { data } = useApi<Store>("/api/store", { ttl: 300 });
  if (!data?.has_demo_data) return null;
  return (
    <p className="mb-5 rounded-xl border border-gold-400/30 bg-gold-400/8 px-4 py-3 text-xs leading-relaxed text-gold-100/90 sm:text-sm">
      Items marked <b>DEMO</b> are sample entries used to demonstrate the store. They are not SLV&apos;s actual stock, prices or
      offers, and the shop can remove them from the admin dashboard.
    </p>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-b border-white/8 py-4 first:pt-0 last:border-0">
      <legend className="mb-2.5 text-xs font-bold uppercase tracking-[0.16em] text-gold-300">{title}</legend>
      {children}
    </fieldset>
  );
}

function Filters({
  fixed,
  values,
  set,
  brands,
  categories,
}: {
  fixed: CatalogueFixed;
  values: URLSearchParams;
  set: (patch: Record<string, string | null>) => void;
  brands: Brand[];
  categories: Category[];
}) {
  const [min, setMin] = useState(values.get("min_price") ?? "");
  const [max, setMax] = useState(values.get("max_price") ?? "");
  const applyPrice = (e: FormEvent) => {
    e.preventDefault();
    set({ min_price: min.trim() || null, max_price: max.trim() || null });
  };
  const brand = values.get("brand") ?? "";
  const category = values.get("category") ?? "";
  return (
    <div>
      {!fixed.brand && brands.length > 0 && (
        <Group title="Brand">
          <div className="flex flex-wrap gap-1.5">
            {brands.map((b) => (
              <button
                key={b.slug}
                type="button"
                onClick={() => set({ brand: brand === b.slug ? null : b.slug })}
                className={`chip ${brand === b.slug ? "chip-active" : ""}`}
                aria-pressed={brand === b.slug}
              >
                {b.name}
              </button>
            ))}
          </div>
        </Group>
      )}
      {!fixed.category && categories.length > 0 && (
        <Group title="Category">
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <button
                key={c.slug}
                type="button"
                onClick={() => set({ category: category === c.slug ? null : c.slug })}
                className={`chip ${category === c.slug ? "chip-active" : ""}`}
                aria-pressed={category === c.slug}
              >
                {c.name}
              </button>
            ))}
          </div>
        </Group>
      )}
      <Group title="Price (₹)">
        <form onSubmit={applyPrice} className="flex items-center gap-2">
          <input
            className="field min-w-0"
            inputMode="numeric"
            placeholder="Min"
            aria-label="Minimum price"
            value={min}
            onChange={(e) => setMin(e.target.value.replace(/\D/g, ""))}
          />
          <span className="text-ink-400">–</span>
          <input
            className="field min-w-0"
            inputMode="numeric"
            placeholder="Max"
            aria-label="Maximum price"
            value={max}
            onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))}
          />
          <button className="btn btn-outline btn-sm shrink-0">Go</button>
        </form>
      </Group>
      <Group title="Availability">
        <label className="flex cursor-pointer items-center gap-2.5 py-1 text-sm text-ivory">
          <input
            type="checkbox"
            className="size-4 accent-[#e2b857]"
            checked={values.get("in_stock") === "true"}
            onChange={(e) => set({ in_stock: e.target.checked ? "true" : null })}
          />
          In stock only
        </label>
        {!fixed.offers && (
          <label className="flex cursor-pointer items-center gap-2.5 py-1 text-sm text-ivory">
            <input
              type="checkbox"
              className="size-4 accent-[#e2b857]"
              checked={values.get("offers") === "true"}
              onChange={(e) => set({ offers: e.target.checked ? "true" : null })}
            />
            On offer
          </label>
        )}
      </Group>
    </div>
  );
}

export function Catalogue({
  fixed = {},
  eyebrow,
  title,
  description,
  departmentTabs = false,
  children,
}: {
  fixed?: CatalogueFixed;
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  departmentTabs?: boolean;
  children?: ReactNode;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const department = fixed.department ?? (departmentTabs ? params.get("department") ?? "" : "");
  const q = params.get("q") ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const sort = params.get("sort") ?? fixed.sort ?? "latest";

  const set = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === "") next.delete(k);
        else next.set(k, v);
      }
      if (!("page" in patch)) next.delete("page");
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: "page" in patch });
    },
    [params, pathname, router],
  );

  const query = useMemo(
    () => ({
      department: department || undefined,
      brand: fixed.brand ?? params.get("brand") ?? undefined,
      category: fixed.category ?? params.get("category") ?? undefined,
      q: q || undefined,
      min_price: params.get("min_price") ?? undefined,
      max_price: params.get("max_price") ?? undefined,
      in_stock: params.get("in_stock") === "true" ? true : undefined,
      offers: fixed.offers || params.get("offers") === "true" ? true : undefined,
      new_arrivals: fixed.new_arrivals ? true : undefined,
      featured: fixed.featured ? true : undefined,
      sort,
      page,
      page_size: PAGE_SIZE,
    }),
    [department, fixed, params, q, sort, page],
  );

  const { data, error, loading, reload } = useApi<ProductPage>("/api/products", { query, ttl: 30 });
  const brandsQ = useApi<Brand[]>("/api/brands", { query: { with_products: true }, ttl: 300 });
  const catsQ = useApi<Category[]>("/api/categories", { query: { department: department || undefined }, ttl: 300 });
  const brands = (brandsQ.data ?? []).filter((b) => (b.product_count ?? 0) > 0);
  const categories = (catsQ.data ?? []).filter((c) => (c.product_count ?? 0) > 0);

  const activeKeys = ["brand", "category", "min_price", "max_price", "in_stock", "offers"].filter(
    (k) => params.get(k) && !(k in fixed),
  );
  const clear = () => set(Object.fromEntries(activeKeys.map((k) => [k, null])));
  const items = data?.items ?? [];

  const filters = <Filters key={params.toString()} fixed={fixed} values={params} set={set} brands={brands} categories={categories} />;

  return (
    <PageShell>
      <PageHeader eyebrow={eyebrow} title={title} description={description} />
      {children}
      <DemoNotice />

      {departmentTabs && !fixed.department && (
        <div className="no-scrollbar -mx-1 mb-5 flex gap-2 overflow-x-auto px-1" role="tablist" aria-label="Department">
          {DEPARTMENTS.map(([value, label]) => (
            <button
              key={value}
              role="tab"
              aria-selected={department === value}
              onClick={() => set({ department: value || null, category: null })}
              className={`chip px-4 py-2 text-sm ${department === value ? "chip-active" : ""}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[250px_1fr]">
        <aside className="hidden lg:block">
          <div className="card sticky top-[calc(var(--header-h)+1rem)] max-h-[calc(100svh-var(--header-h)-2rem)] overflow-y-auto p-5">
            {filters}
          </div>
        </aside>

        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <p className="mr-auto text-sm text-ink-300" aria-live="polite">
              {loading ? "Loading products…" : data ? `${data.total} ${data.total === 1 ? "product" : "products"}` : ""}
              {q && (
                <>
                  {" "}
                  for <b className="text-white">“{q}”</b>
                </>
              )}
            </p>
            {activeKeys.length > 0 && (
              <button onClick={clear} className="chip">
                <X className="size-3.5" /> Clear filters
              </button>
            )}
            <button onClick={() => setFiltersOpen(true)} className="btn btn-ghost btn-sm lg:hidden">
              <SlidersHorizontal className="size-4" /> Filters
              {activeKeys.length > 0 && <span className="rounded-full bg-gold-400 px-1.5 text-[0.65rem] font-bold text-black">{activeKeys.length}</span>}
            </button>
            <label className="sr-only" htmlFor="sort">
              Sort by
            </label>
            <select id="sort" className="field !min-h-9 w-auto !py-1.5 text-sm" value={sort} onChange={(e) => set({ sort: e.target.value })}>
              {SORTS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>

          {error ? (
            <ErrorState error={error} retry={reload} />
          ) : !loading && items.length === 0 ? (
            <EmptyState
              icon={PackageSearch}
              title={q ? "No products match your search" : "No products here yet"}
              body={
                activeKeys.length
                  ? "Try removing a filter to see more."
                  : "The shop lists items here as stock arrives. Call or WhatsApp us to ask about availability."
              }
              action={
                activeKeys.length ? (
                  <button onClick={clear} className="btn btn-outline">
                    Clear filters
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
              {loading ? <ProductGridSkeleton /> : items.map((p) => <ProductCard key={p.id} product={p} />)}
            </div>
          )}
          {data && <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={(p) => set({ page: String(p) })} />}
        </div>
      </div>

      <Modal open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filters">
        {filters}
        <button onClick={() => setFiltersOpen(false)} className="btn btn-gold mt-4 w-full">
          Show results
        </button>
      </Modal>
    </PageShell>
  );
}

export function CatalogueFallback() {
  return (
    <PageShell>
      <div className="skeleton mb-6 h-10 w-64" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
        <ProductGridSkeleton />
      </div>
    </PageShell>
  );
}

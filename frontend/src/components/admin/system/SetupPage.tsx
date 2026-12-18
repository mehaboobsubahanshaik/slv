"use client";

import { useState, type FormEvent } from "react";
import { Pencil, Plus, Tags } from "lucide-react";
import { Field } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, ErrorState, StatusBadge } from "@/components/ui/States";
import { api, mediaUrl } from "@/lib/api";
import type { Brand, Category } from "@/lib/types";
import { invalidate, useApi } from "@/lib/useApi";
import { AdminHeader } from "../AdminShell";
import { AdminOnly, ChipTabs, ConfirmDialog, Notice, Table, TableSkeleton, Td, Th, Toggle, parseNumber, useAction, type Body, type Schemas } from "../shared";
import { DEPARTMENTS } from "../products/constants";

type ServiceCategory = Schemas["ServiceCategoryOut"];
type Kind = "brands" | "categories" | "services";

const TABS = [
  { value: "brands", label: "Brands" },
  { value: "categories", label: "Product categories" },
  { value: "services", label: "Repair services" },
] as const;

const ADMIN_PATH: Record<Kind, string> = {
  brands: "/api/admin/brands",
  categories: "/api/admin/categories",
  services: "/api/admin/service-categories",
};
const NOUN: Record<Kind, string> = { brands: "brand", categories: "category", services: "repair service" };

type Row = {
  id: number;
  name: string;
  slug: string;
  sort_order: number;
  is_active: boolean;
  logo_url?: string | null;
  department?: string;
  parent_id?: number | null;
  description?: string | null;
  product_count?: number;
};

function EditModal({ kind, row, categories, onClose, onSaved }: { kind: Kind; row: Row | null; categories: Row[]; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(row?.name ?? "");
  const [order, setOrder] = useState(String(row?.sort_order ?? 0));
  const [active, setActive] = useState(row?.is_active ?? true);
  const [logo, setLogo] = useState(row?.logo_url ?? "");
  const [department, setDepartment] = useState(row?.department ?? "mobiles");
  const [parent, setParent] = useState(row?.parent_id ? String(row.parent_id) : "");
  const [description, setDescription] = useState(row?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const sort = parseNumber(order);
    if (!name.trim()) return setError("Enter a name.");
    if (sort !== null && (Number.isNaN(sort) || !Number.isInteger(sort))) return setError("Display order must be a whole number.");
    setError(null);
    const base = { name: name.trim(), is_active: active, sort_order: sort ?? 0 };
    const body: Body<"BrandIn", "name"> | Body<"CategoryIn", "name" | "department"> | Body<"ServiceCategoryIn", "name"> =
      kind === "brands"
        ? { ...base, logo_url: logo.trim() || null }
        : kind === "categories"
          ? { ...base, department, parent_id: parent ? Number(parent) : null }
          : { ...base, description: description.trim() || null };
    const saved = await run(
      () => (row ? api<Row>(`${ADMIN_PATH[kind]}/${row.id}`, { method: "PUT", body }) : api<Row>(ADMIN_PATH[kind], { body })),
      row ? "Saved" : `New ${NOUN[kind]} added`,
    );
    if (saved) {
      onSaved();
      onClose();
    }
  };

  return (
    <Modal open onClose={onClose} title={row ? `Edit ${row.name}` : `New ${NOUN[kind]}`}>
      <form onSubmit={submit} className="space-y-3" noValidate>
        <Field label="Name" htmlFor="su-name" required>
          <input id="su-name" className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
        </Field>
        {kind === "brands" && (
          <Field label="Logo image address" htmlFor="su-logo" hint="Optional. Use only a logo the shop is allowed to show.">
            <input id="su-logo" className="field" value={logo} onChange={(e) => setLogo(e.target.value)} />
          </Field>
        )}
        {kind === "categories" && (
          <>
            <Field label="Department" htmlFor="su-dept" required>
              <select id="su-dept" className="field" value={department} onChange={(e) => (setDepartment(e.target.value), setParent(""))}>
                {DEPARTMENTS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Parent category" htmlFor="su-parent" hint="Optional.">
              <select id="su-parent" className="field" value={parent} onChange={(e) => setParent(e.target.value)}>
                <option value="">None</option>
                {categories
                  .filter((c) => c.department === department && c.id !== row?.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </Field>
          </>
        )}
        {kind === "services" && (
          <Field label="Description" htmlFor="su-desc" hint="Shown to customers when they book a repair.">
            <textarea id="su-desc" className="field min-h-20" value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
        )}
        <Field label="Display order" htmlFor="su-order" hint="Lower numbers come first.">
          <input id="su-order" className="field" inputMode="numeric" value={order} onChange={(e) => setOrder(e.target.value)} />
        </Field>
        <Toggle checked={active} onChange={setActive} label="Active" hint="Inactive entries are hidden from customers." />
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-gold" disabled={busy}>
            {row ? "Save" : "Add"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Setup() {
  const [kind, setKind] = useState<Kind>("brands");
  const brands = useApi<Brand[]>("/api/brands");
  const categories = useApi<Category[]>("/api/categories");
  const services = useApi<ServiceCategory[]>("/api/admin/service-categories", { auth: true });
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [removing, setRemoving] = useState<Row | null>(null);
  const { busy, run } = useAction();

  const source = kind === "brands" ? brands : kind === "categories" ? categories : services;
  const rows = (source.data ?? []) as Row[];
  const refresh = () => {
    invalidate(kind === "brands" ? "/api/brands" : kind === "categories" ? "/api/categories" : "/api/service-categories");
    source.reload();
  };

  const deactivate = async () => {
    if (!removing) return;
    const ok = await run(() => api<Schemas["Message"]>(`${ADMIN_PATH[kind]}/${removing.id}`, { method: "DELETE" }), `${removing.name} deactivated`);
    setRemoving(null);
    if (ok) refresh();
  };

  return (
    <>
      <AdminHeader title="Brands & categories" description="The brands, product categories and repair services customers can choose from." />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ChipTabs options={TABS} value={kind} onChange={setKind} label="List" />
        <button className="btn btn-gold" onClick={() => setEditing("new")}>
          <Plus className="size-4" /> New {NOUN[kind]}
        </button>
      </div>
      {kind !== "services" && (
        <div className="mb-4">
          <Notice>
            Only active {kind === "brands" ? "brands" : "categories"} are listed here. Deactivating one hides it from customers and from this list; products that use it keep
            it.
          </Notice>
        </div>
      )}
      {source.error ? (
        <ErrorState error={source.error} retry={source.reload} />
      ) : source.loading || !source.data ? (
        <TableSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState icon={Tags} title={`No ${kind === "services" ? "repair services" : kind} yet`} body={`Add the first ${NOUN[kind]} to get started.`} />
      ) : (
        <Table minWidth={620}>
          <thead>
            <tr>
              <Th>Name</Th>
              {kind === "categories" && <Th>Department</Th>}
              {kind === "services" && <Th>Description</Th>}
              {kind !== "services" && <Th className="text-right">Products</Th>}
              <Th className="text-right">Order</Th>
              {kind === "services" && <Th>State</Th>}
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const logo = kind === "brands" ? mediaUrl(r.logo_url) : null;
              return (
                <tr key={r.id} className={r.is_active === false ? "opacity-60" : ""}>
                  <Td>
                    <span className="flex items-center gap-3">
                      {logo && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={logo} alt="" className="size-8 rounded-md bg-white/90 object-contain p-0.5" loading="lazy" />
                      )}
                      <span>
                        <span className="font-semibold text-white">{r.name}</span>
                        <span className="block text-xs text-ink-400">{r.slug}</span>
                      </span>
                    </span>
                  </Td>
                  {kind === "categories" && <Td className="capitalize text-ink-200">{r.department}</Td>}
                  {kind === "services" && <Td className="max-w-sm text-xs text-ink-300">{r.description ?? "—"}</Td>}
                  {kind !== "services" && <Td className="text-right">{r.product_count ?? 0}</Td>}
                  <Td className="text-right">{r.sort_order}</Td>
                  {kind === "services" && (
                    <Td>
                      <StatusBadge status={r.is_active === false ? "inactive" : "active"} />
                    </Td>
                  )}
                  <Td className="text-right">
                    <span className="inline-flex gap-1.5">
                      <button className="btn btn-ghost btn-sm" onClick={() => setEditing(r)}>
                        <Pencil className="size-4" /> Edit
                      </button>
                      {kind !== "services" && (
                        <button className="btn btn-danger btn-sm" onClick={() => setRemoving(r)}>
                          Deactivate
                        </button>
                      )}
                    </span>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
      {editing && (
        <EditModal
          key={`${kind}-${editing === "new" ? "new" : editing.id}`}
          kind={kind}
          row={editing === "new" ? null : editing}
          categories={(categories.data ?? []) as Row[]}
          onClose={() => setEditing(null)}
          onSaved={refresh}
        />
      )}
      <ConfirmDialog open={Boolean(removing)} title={`Deactivate ${removing?.name ?? ""}?`} confirmLabel="Deactivate" danger busy={busy} onConfirm={deactivate} onClose={() => setRemoving(null)}>
        <p>
          “{removing?.name}” will be hidden from customers and from the filters on the shop pages.
          {(removing?.product_count ?? 0) > 0 ? ` ${removing?.product_count} product(s) use it — they stay listed and keep it.` : ""}
        </p>
        <p className="font-semibold text-gold-200">It will also disappear from this list, and this admin area has no screen to switch it back on.</p>
      </ConfirmDialog>
    </>
  );
}

export function SetupPage() {
  return (
    <AdminOnly>
      <Setup />
    </AdminOnly>
  );
}

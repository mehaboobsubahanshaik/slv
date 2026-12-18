"use client";

import { Plus, Trash2 } from "lucide-react";
import { Field } from "@/components/ui/Field";
import type { Brand, Category } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { Toggle } from "../shared";
import { DEPARTMENTS, PRODUCT_STATUSES, PRODUCT_STATUS_LABELS } from "./constants";

export type SpecRow = { key: string; value: string };

export type ProductDraft = {
  name: string;
  department: string;
  brand_id: string;
  category_id: string;
  model: string;
  description: string;
  warranty: string;
  status: string;
  is_featured: boolean;
  is_new_arrival: boolean;
  specs: SpecRow[];
};

export const emptyDraft: ProductDraft = {
  name: "",
  department: "mobiles",
  brand_id: "",
  category_id: "",
  model: "",
  description: "",
  warranty: "",
  status: "approved",
  is_featured: false,
  is_new_arrival: false,
  specs: [],
};

export const specsToRows = (specs?: Record<string, unknown> | null): SpecRow[] =>
  Object.entries(specs ?? {}).map(([key, value]) => ({
    key,
    value: typeof value === "string" ? value : value === null || value === undefined ? "" : typeof value === "object" ? JSON.stringify(value) : String(value),
  }));

export const rowsToSpecs = (rows: SpecRow[]) =>
  Object.fromEntries(rows.map((r) => [r.key.trim(), r.value.trim()] as const).filter(([k, v]) => k && v));

/** Returns an error message, or null when the draft can be sent. */
export function validateDraft(d: ProductDraft): string | null {
  if (d.name.trim().length < 2) return "Enter the product name.";
  if (!d.department) return "Choose a department.";
  const keys = d.specs.map((s) => s.key.trim().toLowerCase()).filter(Boolean);
  if (new Set(keys).size !== keys.length) return "Each specification name can be used only once.";
  if (d.specs.some((s) => s.value.trim() && !s.key.trim())) return "Give every specification a name.";
  return null;
}

export function draftToBody(d: ProductDraft) {
  return {
    name: d.name.trim(),
    department: d.department,
    brand_id: d.brand_id ? Number(d.brand_id) : null,
    category_id: d.category_id ? Number(d.category_id) : null,
    model: d.model.trim() || null,
    description: d.description.trim(),
    warranty: d.warranty.trim() || null,
    status: d.status,
    is_featured: d.is_featured,
    is_new_arrival: d.is_new_arrival,
    specs: rowsToSpecs(d.specs),
  };
}

export function ProductFields({
  draft,
  onChange,
  hasSellableVariant,
}: {
  draft: ProductDraft;
  onChange: (d: ProductDraft) => void;
  /** whether at least one active, priced variant exists (needed to go on sale) */
  hasSellableVariant: boolean;
}) {
  const brands = useApi<Brand[]>("/api/brands", { ttl: 120 });
  const categories = useApi<Category[]>("/api/categories", { ttl: 120 });
  const set = <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) => onChange({ ...draft, [key]: value });
  const cats = (categories.data ?? []).filter((c) => c.department === draft.department);
  const setSpec = (i: number, patch: Partial<SpecRow>) => set("specs", draft.specs.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Product name" htmlFor="pf-name" required className="sm:col-span-2">
          <input id="pf-name" className="field" value={draft.name} onChange={(e) => set("name", e.target.value)} maxLength={250} required />
        </Field>
        <Field label="Department" htmlFor="pf-dept" required>
          <select
            id="pf-dept"
            className="field"
            value={draft.department}
            onChange={(e) => onChange({ ...draft, department: e.target.value, category_id: "" })}
          >
            {DEPARTMENTS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Category" htmlFor="pf-cat" error={categories.error?.message}>
          <select id="pf-cat" className="field" value={draft.category_id} onChange={(e) => set("category_id", e.target.value)}>
            <option value="">No category</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Brand" htmlFor="pf-brand" error={brands.error?.message}>
          <select id="pf-brand" className="field" value={draft.brand_id} onChange={(e) => set("brand_id", e.target.value)}>
            <option value="">No brand</option>
            {(brands.data ?? []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Model" htmlFor="pf-model" hint="Model name or number, if any.">
          <input id="pf-model" className="field" value={draft.model} onChange={(e) => set("model", e.target.value)} maxLength={200} />
        </Field>
        <Field label="Description" htmlFor="pf-desc" className="sm:col-span-2">
          <textarea id="pf-desc" className="field min-h-28" value={draft.description} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <Field label="Warranty" htmlFor="pf-warranty" hint="As given by the brand or the shop, e.g. the period and who services it." className="sm:col-span-2">
          <input id="pf-warranty" className="field" value={draft.warranty} onChange={(e) => set("warranty", e.target.value)} />
        </Field>
      </div>

      <fieldset>
        <legend className="label">Specifications</legend>
        <p className="mb-2 text-xs text-ink-400">Enter only details you have confirmed from the box, the brand or the supplier.</p>
        <div className="space-y-2">
          {draft.specs.map((s, i) => (
            <div key={i} className="grid grid-cols-[1fr_1.4fr_auto] gap-2">
              <input className="field" placeholder="Name (e.g. Display)" aria-label={`Specification ${i + 1} name`} value={s.key} onChange={(e) => setSpec(i, { key: e.target.value })} />
              <input className="field" placeholder="Value" aria-label={`Specification ${i + 1} value`} value={s.value} onChange={(e) => setSpec(i, { value: e.target.value })} />
              <button
                type="button"
                className="btn btn-ghost px-3"
                aria-label={`Remove specification ${i + 1}`}
                onClick={() => set("specs", draft.specs.filter((_, j) => j !== i))}
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => set("specs", [...draft.specs, { key: "", value: "" }])}>
          <Plus className="size-4" /> Add specification
        </button>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Status"
          htmlFor="pf-status"
          hint={
            (draft.status === "available" || draft.status === "out_of_stock") && !hasSellableVariant
              ? undefined
              : "“On sale” switches to “Out of stock” by itself when stock reaches zero."
          }
          error={
            (draft.status === "available" || draft.status === "out_of_stock") && !hasSellableVariant
              ? "Add at least one variant with a price before putting this product on sale."
              : null
          }
        >
          <select id="pf-status" className="field" value={draft.status} onChange={(e) => set("status", e.target.value)}>
            {PRODUCT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {PRODUCT_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
        <div className="space-y-3 sm:pt-6">
          <Toggle checked={draft.is_featured} onChange={(v) => set("is_featured", v)} label="Featured" hint="Shown in featured sections of the site." />
          <Toggle checked={draft.is_new_arrival} onChange={(v) => set("is_new_arrival", v)} label="New arrival" hint="Shown under New Arrivals." />
        </div>
      </div>
    </div>
  );
}

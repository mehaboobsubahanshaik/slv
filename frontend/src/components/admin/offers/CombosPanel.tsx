"use client";

import { useState, type FormEvent } from "react";
import { Gift, Pencil, Plus, Trash2 } from "lucide-react";
import { DemoBadge } from "@/components/shop/Price";
import { Field } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, ErrorState, LoadingBlock, Spinner, StatusBadge } from "@/components/ui/States";
import { api } from "@/lib/api";
import { dateTime, money } from "@/lib/format";
import { invalidate, useApi } from "@/lib/useApi";
import { ConfirmDialog, Notice, SearchBox, Toggle, fromLocalInput, parseNumber, toLocalInput, useAction, type Body, type Schemas } from "../shared";

type Combo = Schemas["ComboOut"];
type ProductPage = Schemas["Page_AdminProductOut_"];

type Line = { variant_id: number; name: string; label: string; unit_price: number; quantity: number };

/** Search the shop's products and pick a variant to put in the combo. */
function VariantPicker({ taken, onPick }: { taken: number[]; onPick: (line: Line) => void }) {
  const [q, setQ] = useState("");
  const { data, error, loading } = useApi<ProductPage>(q.length >= 2 ? "/api/admin/products" : null, {
    auth: true,
    query: { q, status: "available,out_of_stock,approved", page_size: 8 },
  });
  return (
    <div className="rounded-2xl border border-white/8 p-3">
      <SearchBox value={q} onChange={setQ} placeholder="Search a product to add (type at least 2 letters)" />
      {q.length >= 2 && (
        <div className="mt-2 max-h-56 overflow-y-auto">
          {error ? (
            <p className="p-2 text-sm text-red-300">{error.message}</p>
          ) : loading ? (
            <p className="flex items-center gap-2 p-2 text-sm text-ink-300">
              <Spinner className="size-4" /> Searching…
            </p>
          ) : (data?.items ?? []).length === 0 ? (
            <p className="p-2 text-sm text-ink-300">No products found.</p>
          ) : (
            <ul className="divide-y divide-white/6">
              {(data?.items ?? []).map((p) => (
                <li key={p.id} className="py-2">
                  <p className="text-sm font-semibold text-white">{p.name}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {(p.variants ?? []).filter((v) => v.is_active !== false).length === 0 && <span className="text-xs text-ink-400">No active variants</span>}
                    {(p.variants ?? [])
                      .filter((v) => v.is_active !== false)
                      .map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          className="chip"
                          disabled={taken.includes(v.id)}
                          onClick={() => onPick({ variant_id: v.id, name: p.name, label: v.label, unit_price: v.price, quantity: 1 })}
                        >
                          {taken.includes(v.id) ? "Added" : <Plus className="size-3.5" />} {v.label || "Standard"} · {money(v.price)}
                        </button>
                      ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function ComboModal({ combo, onClose, onSaved }: { combo: Combo | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(combo?.name ?? "");
  const [description, setDescription] = useState(combo?.description ?? "");
  const [type, setType] = useState(combo?.discount_type ?? "percent");
  const [value, setValue] = useState(combo ? String(combo.discount_value) : "");
  const [active, setActive] = useState(combo?.is_active ?? true);
  const [starts, setStarts] = useState(toLocalInput(combo?.starts_at));
  const [ends, setEnds] = useState(toLocalInput(combo?.ends_at));
  const [lines, setLines] = useState<Line[]>(
    (combo?.items ?? []).map((i) => ({ variant_id: i.variant_id, name: i.product_name, label: i.variant_label, unit_price: i.unit_price, quantity: i.quantity })),
  );
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();

  const total = lines.reduce((sum, l) => sum + l.unit_price * l.quantity, 0);
  const discount = parseNumber(value);
  const off = discount === null || Number.isNaN(discount) ? 0 : type === "percent" ? (total * discount) / 100 : discount;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError("Give the combo a name.");
    if (lines.length < 2) return setError("A combo needs at least two different items.");
    if (lines.length > 10) return setError("A combo can have at most 10 items.");
    if (discount === null || Number.isNaN(discount) || discount <= 0) return setError("Enter the discount.");
    if (type === "percent" && discount > 90) return setError("A percentage discount cannot be more than 90%.");
    if (type === "fixed" && discount >= total) return setError("A fixed discount must be less than the combo’s total price.");
    const s = fromLocalInput(starts);
    const en = fromLocalInput(ends);
    if (s && en && en <= s) return setError("The end date must be after the start date.");
    setError(null);
    const body: Body<"ComboIn", "name" | "discount_value" | "items"> = {
      name: name.trim(),
      description: description.trim() || null,
      discount_type: type,
      discount_value: discount,
      is_active: active,
      starts_at: s,
      ends_at: en,
      items: lines.map((l) => ({ variant_id: l.variant_id, quantity: l.quantity })),
    };
    const saved = await run(
      () => (combo ? api<Combo>(`/api/admin/combos/${combo.id}`, { method: "PUT", body }) : api<Combo>("/api/admin/combos", { body })),
      combo ? "Combo updated" : "Combo created",
    );
    if (saved) {
      invalidate("/api/combos");
      onSaved();
      onClose();
    }
  };

  return (
    <Modal open onClose={onClose} title={combo ? "Edit combo offer" : "New combo offer"} wide>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Combo name" htmlFor="cb-name" required className="sm:col-span-2">
            <input id="cb-name" className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
          </Field>
          <Field label="Description" htmlFor="cb-desc" className="sm:col-span-2">
            <input id="cb-desc" className="field" value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
        </div>

        <div>
          <p className="label">Items in the combo (2 to 10)</p>
          {lines.length > 0 && (
            <ul className="mb-2 divide-y divide-white/6 rounded-2xl border border-white/8">
              {lines.map((l) => (
                <li key={l.variant_id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-white">{l.name}</span>
                    <span className="text-xs text-ink-400">
                      {l.label || "Standard"} · {money(l.unit_price)} each
                    </span>
                  </span>
                  <label className="flex items-center gap-2 text-xs text-ink-300">
                    Qty
                    <input
                      className="field w-16 px-2 text-center"
                      inputMode="numeric"
                      aria-label={`Quantity of ${l.name}`}
                      value={l.quantity}
                      onChange={(e) => {
                        const n = Math.max(1, Math.min(10, Number(e.target.value.replace(/\D/g, "")) || 1));
                        setLines(lines.map((x) => (x.variant_id === l.variant_id ? { ...x, quantity: n } : x)));
                      }}
                    />
                  </label>
                  <button type="button" className="btn btn-ghost btn-sm px-2" aria-label={`Remove ${l.name}`} onClick={() => setLines(lines.filter((x) => x.variant_id !== l.variant_id))}>
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <VariantPicker taken={lines.map((l) => l.variant_id)} onPick={(line) => setLines((cur) => (cur.some((c) => c.variant_id === line.variant_id) ? cur : [...cur, line]))} />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Discount type" htmlFor="cb-type">
            <select id="cb-type" className="field" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="percent">Percentage off the total</option>
              <option value="fixed">Fixed amount off (₹)</option>
            </select>
          </Field>
          <Field label={type === "percent" ? "Discount (%)" : "Discount (₹)"} htmlFor="cb-value" required>
            <input id="cb-value" className="field" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
          </Field>
          <Field label="Starts" htmlFor="cb-start" hint="Optional.">
            <input id="cb-start" type="datetime-local" className="field" value={starts} onChange={(e) => setStarts(e.target.value)} />
          </Field>
          <Field label="Ends" htmlFor="cb-end" hint="Optional.">
            <input id="cb-end" type="datetime-local" className="field" value={ends} onChange={(e) => setEnds(e.target.value)} />
          </Field>
        </div>
        <Toggle checked={active} onChange={setActive} label="Active" hint="Inactive combos are hidden from customers." />

        {lines.length > 0 && (
          <p className="rounded-xl border border-white/8 px-4 py-3 text-sm text-ink-300">
            Items total <b className="text-white">{money(total)}</b> at today’s prices → combo price{" "}
            <b className="text-gold-200">{money(Math.max(0, Math.round((total - off) * 100) / 100))}</b>
          </p>
        )}
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-gold" disabled={busy}>
            {combo ? "Save combo" : "Create combo"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function CombosPanel() {
  const { data, error, loading, reload } = useApi<Combo[]>("/api/admin/combos", { auth: true });
  const [editing, setEditing] = useState<Combo | "new" | null>(null);
  const [removing, setRemoving] = useState<Combo | null>(null);
  const { busy, run } = useAction();

  const remove = async () => {
    if (!removing) return;
    const ok = await run(() => api<Schemas["Message"]>(`/api/admin/combos/${removing.id}`, { method: "DELETE" }), "Combo deleted");
    setRemoving(null);
    if (ok) {
      invalidate("/api/combos");
      reload();
    }
  };

  return (
    <div>
      <div className="mb-4 flex justify-end">
        <button className="btn btn-gold" onClick={() => setEditing("new")}>
          <Plus className="size-4" /> New combo
        </button>
      </div>
      {error ? (
        <ErrorState error={error} retry={reload} />
      ) : loading || !data ? (
        <LoadingBlock />
      ) : data.length === 0 ? (
        <EmptyState icon={Gift} title="No combo offers yet" body="Bundle two or more products at a combined discount, for example a phone with a cover and screen protector." />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {data.map((c) => (
            <li key={c.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-display text-base font-bold text-white">
                    {c.name} {c.is_demo && <DemoBadge />}
                  </p>
                  {c.description && <p className="mt-0.5 text-sm text-ink-300">{c.description}</p>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <StatusBadge status={c.is_active === false ? "inactive" : "active"} />
                  {!c.available && <StatusBadge status="out_of_stock" label="Not available now" />}
                </div>
              </div>
              <ul className="mt-3 space-y-1 text-sm text-ink-200">
                {(c.items ?? []).map((i) => (
                  <li key={i.variant_id} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">
                      {i.quantity} × {i.product_name}
                      {i.variant_label ? ` (${i.variant_label})` : ""}
                      {!i.in_stock && <span className="ml-2 text-xs text-red-300">out of stock</span>}
                    </span>
                    <span className="shrink-0 text-ink-300">{money(i.unit_price)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm">
                <b className="text-lg text-white">{money(c.combo_price)}</b> <s className="ml-1 text-ink-400">{money(c.original_total)}</s>
                <span className="ml-2 text-leaf-300">
                  {c.discount_type === "percent" ? `${c.discount_value}% off` : `${money(c.discount_value)} off`} · saves {money(c.savings)}
                </span>
              </p>
              {(c.starts_at || c.ends_at) && (
                <p className="mt-1 text-xs text-ink-400">
                  {c.starts_at ? `From ${dateTime(c.starts_at)}` : ""} {c.ends_at ? `until ${dateTime(c.ends_at)}` : ""}
                </p>
              )}
              <div className="mt-3 flex gap-2">
                <button className="btn btn-ghost btn-sm" onClick={() => setEditing(c)}>
                  <Pencil className="size-4" /> Edit
                </button>
                <button className="btn btn-danger btn-sm" onClick={() => setRemoving(c)}>
                  <Trash2 className="size-4" /> Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && <ComboModal key={editing === "new" ? "new" : editing.id} combo={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={reload} />}
      <ConfirmDialog open={Boolean(removing)} title={`Delete “${removing?.name ?? ""}”?`} confirmLabel="Delete combo" danger busy={busy} onConfirm={remove} onClose={() => setRemoving(null)}>
        <p>The combo offer is deleted permanently. The products in it are not affected. This cannot be undone.</p>
        <p>To pause it instead, edit the combo and switch “Active” off.</p>
      </ConfirmDialog>
    </div>
  );
}

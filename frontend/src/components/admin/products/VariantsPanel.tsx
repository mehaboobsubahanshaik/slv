"use client";

import { useState, type FormEvent } from "react";
import { Boxes, Pencil, Plus } from "lucide-react";
import { Field } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/States";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { ConfirmDialog, Notice, Table, Td, Th, parseNumber, useAction, type Body, type Schemas } from "../shared";
import { VariantFields, emptyVariant, validateVariant, variantToCreateBody, type VariantDraft } from "./VariantFields";

type Product = Schemas["AdminProductOut"];
type Variant = Schemas["AdminVariantOut"];

const toDraft = (v: Variant): VariantDraft => ({
  sku: v.sku,
  colour: v.colour ?? "",
  ram: v.ram ?? "",
  storage: v.storage ?? "",
  mrp: String(v.mrp),
  price: String(v.price),
  stock: String(v.stock),
  low_stock_threshold: String(v.low_stock_threshold ?? 0),
  is_default: v.is_default,
  is_active: v.is_active ?? true,
});

function VariantModal({
  product,
  variant,
  open,
  onClose,
  onSaved,
}: {
  product: Product;
  variant: Variant | null;
  open: boolean;
  onClose: () => void;
  onSaved: (p: Product) => void;
}) {
  const [draft, setDraft] = useState<VariantDraft>(variant ? toDraft(variant) : { ...emptyVariant, is_default: (product.variants ?? []).length === 0 });
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = validateVariant(draft, !variant);
    if (problem) return setError(problem);
    setError(null);
    const saved = variant
      ? await run(() => {
          const body: Body<"VariantUpdateIn"> = {
            sku: draft.sku.trim() || variant.sku,
            colour: draft.colour.trim() || null,
            ram: draft.ram.trim() || null,
            storage: draft.storage.trim() || null,
            mrp: Number(draft.mrp),
            price: Number(draft.price),
            is_default: draft.is_default,
            is_active: draft.is_active,
          };
          return api<Product>(`/api/admin/variants/${variant.id}`, { method: "PUT", body });
        }, "Variant updated")
      : await run(() => api<Product>(`/api/admin/products/${product.id}/variants`, { body: variantToCreateBody(draft) }), "Variant added");
    if (saved) {
      onSaved(saved);
      onClose();
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={variant ? `Edit variant — ${variant.label || variant.sku}` : "Add variant"} wide>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <VariantFields idPrefix="vm" withStock={!variant} value={draft} onChange={setDraft} />
        {variant && <p className="text-xs text-ink-400">Stock is changed with the “Stock” button so every change is logged.</p>}
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-gold" disabled={busy}>
            {variant ? "Save variant" : "Add variant"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function StockModal({ variant, open, onClose, onSaved }: { variant: Variant; open: boolean; onClose: () => void; onSaved: (p: Product) => void }) {
  const [mode, setMode] = useState<"add" | "remove" | "set">("add");
  const [amount, setAmount] = useState("");
  const [threshold, setThreshold] = useState(String(variant.low_stock_threshold ?? 0));
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();

  const n = parseNumber(amount);
  const low = parseNumber(threshold);
  const result = n === null || Number.isNaN(n) ? variant.stock : mode === "set" ? n : mode === "add" ? variant.stock + n : variant.stock - n;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body: Body<"InventoryIn"> = {};
    if (n !== null) {
      if (Number.isNaN(n) || n < 0 || !Number.isInteger(n)) return setError("Enter a whole number of units.");
      if (mode === "remove" && n > variant.stock) return setError(`Only ${variant.stock} in stock — cannot remove ${n}.`);
      if (mode === "set") body.quantity = n;
      else body.adjust_by = mode === "add" ? n : -n;
    }
    if (low !== null) {
      if (Number.isNaN(low) || low < 0 || !Number.isInteger(low)) return setError("Low-stock alert level must be a whole number.");
      if (low !== (variant.low_stock_threshold ?? 0)) body.low_stock_threshold = low;
    }
    if (Object.keys(body).length === 0) return setError("Nothing to change.");
    setError(null);
    const saved = await run(() => api<Product>(`/api/admin/variants/${variant.id}/inventory`, { method: "PUT", body }), "Stock updated");
    if (saved) {
      onSaved(saved);
      onClose();
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Stock — ${variant.label || variant.sku}`}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-ink-300">
          In stock now: <b className="text-white">{variant.stock}</b>
        </p>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Type of stock change">
          {(
            [
              ["add", "Stock received"],
              ["remove", "Remove units"],
              ["set", "Set exact count"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value}
              onClick={() => setMode(value)}
              className={`chip justify-center py-2 ${mode === value ? "chip-active" : ""}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={mode === "set" ? "Counted units" : "Units"} htmlFor="st-amount">
            <input id="st-amount" className="field" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
          </Field>
          <Field label="Low-stock alert at" htmlFor="st-low">
            <input id="st-low" className="field" inputMode="numeric" value={threshold} onChange={(e) => setThreshold(e.target.value)} />
          </Field>
        </div>
        <p className="text-sm text-ink-300">
          Stock after this change: <b className={result < 0 ? "text-red-300" : "text-white"}>{Number.isFinite(result) ? result : "—"}</b>
        </p>
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-gold" disabled={busy}>
            Save stock
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function VariantsPanel({ product, canEdit, onSaved }: { product: Product; canEdit: boolean; onSaved: (p: Product) => void }) {
  const variants = product.variants ?? [];
  const [editing, setEditing] = useState<Variant | "new" | null>(null);
  const [stock, setStock] = useState<Variant | null>(null);
  const [removing, setRemoving] = useState<Variant | null>(null);
  const { busy, run } = useAction();

  const deactivate = async () => {
    if (!removing) return;
    const saved = await run(() => api<Product>(`/api/admin/variants/${removing.id}`, { method: "DELETE" }), "Variant deactivated");
    setRemoving(null);
    if (saved) onSaved(saved);
  };

  return (
    <div>
      {variants.length === 0 ? (
        <Notice>No variants yet. Add one with its price and stock — a product cannot go on sale without it.</Notice>
      ) : (
        <Table minWidth={720}>
          <thead>
            <tr>
              <Th>Variant</Th>
              <Th>SKU</Th>
              <Th className="text-right">MRP</Th>
              <Th className="text-right">Price</Th>
              <Th className="text-right">Stock</Th>
              <Th>State</Th>
              {canEdit && <Th className="text-right">Actions</Th>}
            </tr>
          </thead>
          <tbody>
            {variants.map((v) => (
              <tr key={v.id} className={v.is_active === false ? "opacity-60" : ""}>
                <Td>
                  <span className="font-semibold text-white">{v.label || "Standard"}</span>
                  {v.is_default && <span className="ml-2 rounded bg-gold-400/15 px-1.5 py-0.5 text-[0.65rem] font-bold uppercase text-gold-200">Default</span>}
                </Td>
                <Td className="text-xs text-ink-300">{v.sku}</Td>
                <Td className="text-right text-ink-300">{money(v.mrp)}</Td>
                <Td className="text-right font-semibold text-white">
                  {money(v.price)}
                  {v.discount_percent > 0 && <span className="block text-xs font-normal text-leaf-300">{v.discount_percent}% off</span>}
                </Td>
                <Td className={`text-right font-semibold ${v.stock === 0 ? "text-red-300" : v.stock <= (v.low_stock_threshold ?? 0) ? "text-gold-200" : "text-white"}`}>
                  {v.stock}
                  <span className="block text-[0.7rem] font-normal text-ink-400">alert at {v.low_stock_threshold ?? 0}</span>
                </Td>
                <Td>
                  <StatusBadge status={v.is_active === false ? "inactive" : "active"} />
                </Td>
                {canEdit && (
                  <Td className="text-right">
                    <span className="inline-flex gap-1.5">
                      <button className="btn btn-ghost btn-sm" onClick={() => setStock(v)}>
                        <Boxes className="size-4" /> Stock
                      </button>
                      <button className="btn btn-ghost btn-sm" onClick={() => setEditing(v)}>
                        <Pencil className="size-4" /> Edit
                      </button>
                      {v.is_active !== false && (
                        <button className="btn btn-danger btn-sm" onClick={() => setRemoving(v)}>
                          Deactivate
                        </button>
                      )}
                    </span>
                  </Td>
                )}
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {canEdit && (
        <button className="btn btn-outline btn-sm mt-3" onClick={() => setEditing("new")}>
          <Plus className="size-4" /> Add variant
        </button>
      )}

      {editing && (
        <VariantModal
          key={editing === "new" ? "new" : editing.id}
          open
          product={product}
          variant={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
        />
      )}
      {stock && <StockModal key={stock.id} open variant={stock} onClose={() => setStock(null)} onSaved={onSaved} />}
      <ConfirmDialog
        open={Boolean(removing)}
        title="Deactivate this variant?"
        confirmLabel="Deactivate"
        danger
        busy={busy}
        onConfirm={deactivate}
        onClose={() => setRemoving(null)}
      >
        <p>
          <b className="text-white">{removing?.label || removing?.sku}</b> will no longer be shown or sold. Past orders keep their record of it.
        </p>
        <p>If it is the last active variant, the product comes off sale and becomes a catalogue-only entry. You can switch the variant back on later with “Edit”.</p>
      </ConfirmDialog>
    </div>
  );
}

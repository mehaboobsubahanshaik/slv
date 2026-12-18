"use client";

import { Field } from "@/components/ui/Field";
import { Toggle, parseNumber } from "../shared";

export type VariantDraft = {
  sku: string;
  colour: string;
  ram: string;
  storage: string;
  mrp: string;
  price: string;
  stock: string;
  low_stock_threshold: string;
  is_default: boolean;
  is_active: boolean;
};

export const emptyVariant: VariantDraft = {
  sku: "",
  colour: "",
  ram: "",
  storage: "",
  mrp: "",
  price: "",
  stock: "",
  low_stock_threshold: "2",
  is_default: false,
  is_active: true,
};

/** Returns an error message, or null. `withStock` is true when creating (stock is part of the request). */
export function validateVariant(v: VariantDraft, withStock: boolean): string | null {
  const mrp = parseNumber(v.mrp);
  const price = parseNumber(v.price);
  if (mrp === null || Number.isNaN(mrp) || mrp < 0) return "Enter the MRP in rupees.";
  if (price === null || Number.isNaN(price) || price < 0) return "Enter the selling price in rupees.";
  if (price > mrp) return "Selling price cannot be higher than the MRP.";
  if (withStock) {
    const stock = parseNumber(v.stock);
    if (stock === null || Number.isNaN(stock) || stock < 0 || !Number.isInteger(stock)) return "Enter the stock in hand as a whole number (0 if none).";
    const low = parseNumber(v.low_stock_threshold);
    if (low !== null && (Number.isNaN(low) || low < 0 || !Number.isInteger(low))) return "Low-stock alert level must be a whole number.";
  }
  return null;
}

export function variantToCreateBody(v: VariantDraft) {
  return {
    sku: v.sku.trim() || null,
    colour: v.colour.trim() || null,
    ram: v.ram.trim() || null,
    storage: v.storage.trim() || null,
    mrp: Number(v.mrp),
    price: Number(v.price),
    stock: Number(v.stock),
    low_stock_threshold: v.low_stock_threshold.trim() ? Number(v.low_stock_threshold) : 2,
    is_default: v.is_default,
    is_active: v.is_active,
  };
}

export function VariantFields({
  value,
  onChange,
  withStock,
  idPrefix,
}: {
  value: VariantDraft;
  onChange: (v: VariantDraft) => void;
  withStock: boolean;
  idPrefix: string;
}) {
  const set = <K extends keyof VariantDraft>(key: K, v: VariantDraft[K]) => onChange({ ...value, [key]: v });
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Colour" htmlFor={id("colour")}>
          <input id={id("colour")} className="field" value={value.colour} onChange={(e) => set("colour", e.target.value)} maxLength={60} />
        </Field>
        <Field label="RAM" htmlFor={id("ram")}>
          <input id={id("ram")} className="field" value={value.ram} onChange={(e) => set("ram", e.target.value)} placeholder="e.g. 8GB" />
        </Field>
        <Field label="Storage" htmlFor={id("storage")}>
          <input id={id("storage")} className="field" value={value.storage} onChange={(e) => set("storage", e.target.value)} placeholder="e.g. 128GB" />
        </Field>
        <Field label="MRP (₹)" htmlFor={id("mrp")} required>
          <input id={id("mrp")} className="field" inputMode="decimal" value={value.mrp} onChange={(e) => set("mrp", e.target.value)} />
        </Field>
        <Field label="Selling price (₹)" htmlFor={id("price")} required>
          <input id={id("price")} className="field" inputMode="decimal" value={value.price} onChange={(e) => set("price", e.target.value)} />
        </Field>
        <Field label="SKU" htmlFor={id("sku")} hint="Leave empty to generate one.">
          <input id={id("sku")} className="field" value={value.sku} onChange={(e) => set("sku", e.target.value)} maxLength={80} />
        </Field>
        {withStock && (
          <>
            <Field label="Stock in hand" htmlFor={id("stock")} required>
              <input id={id("stock")} className="field" inputMode="numeric" value={value.stock} onChange={(e) => set("stock", e.target.value)} />
            </Field>
            <Field label="Low-stock alert at" htmlFor={id("low")}>
              <input id={id("low")} className="field" inputMode="numeric" value={value.low_stock_threshold} onChange={(e) => set("low_stock_threshold", e.target.value)} />
            </Field>
          </>
        )}
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <Toggle checked={value.is_default} onChange={(v) => set("is_default", v)} label="Default variant" hint="Shown first and used for the listed price." />
        <Toggle checked={value.is_active} onChange={(v) => set("is_active", v)} label="Active" hint="Inactive variants cannot be bought." />
      </div>
    </div>
  );
}

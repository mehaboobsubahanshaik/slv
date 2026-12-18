"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Section } from "@/components/ui/Page";
import { api } from "@/lib/api";
import { invalidate } from "@/lib/useApi";
import { AdminHeader } from "../AdminShell";
import { AdminOnly, Notice, useAction, type Schemas } from "../shared";
import { ProductFields, draftToBody, emptyDraft, validateDraft, type ProductDraft } from "./ProductFields";
import { VariantFields, emptyVariant, validateVariant, variantToCreateBody, type VariantDraft } from "./VariantFields";

type Product = Schemas["AdminProductOut"];

export function ProductNew() {
  const router = useRouter();
  const [draft, setDraft] = useState<ProductDraft>(emptyDraft);
  const [variants, setVariants] = useState<VariantDraft[]>([{ ...emptyVariant, is_default: true }]);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();

  const sellable = variants.some((v) => v.is_active && v.price.trim() !== "");
  const onSale = draft.status === "available" || draft.status === "out_of_stock";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem =
      validateDraft(draft) ??
      (onSale && variants.length === 0 ? "Add at least one variant with a price before putting this product on sale." : null) ??
      variants.map((v, i) => {
        const msg = validateVariant(v, true);
        return msg ? `Variant ${i + 1}: ${msg}` : null;
      }).find(Boolean) ??
      null;
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    const created = await run(
      () => api<Product>("/api/admin/products", { body: { ...draftToBody(draft), variants: variants.map(variantToCreateBody) } }),
      (p) => `“${p.name}” created`,
    );
    if (created) {
      invalidate("/api/products");
      router.push(`/admin/products/${created.id}`);
    }
  };

  return (
    <AdminOnly>
      <AdminHeader
        back={{ href: "/admin/products", label: "All products" }}
        title="New product"
        description="Enter the details, then the price and stock for each variant. Photos are added on the next screen."
      />
      <form onSubmit={submit} className="space-y-5" noValidate>
        <Section title="Details">
          <ProductFields draft={draft} onChange={setDraft} hasSellableVariant={sellable} />
        </Section>

        <Section
          title="Variants, price and stock"
          action={
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setVariants([...variants, { ...emptyVariant, is_default: variants.length === 0 }])}>
              <Plus className="size-4" /> Add variant
            </button>
          }
        >
          {variants.length === 0 ? (
            <Notice>
              No variants yet. The product can be saved as a catalogue entry, but it cannot go on sale until a variant with a price is added.
            </Notice>
          ) : (
            <div className="space-y-5">
              {variants.map((v, i) => (
                <div key={i} className="rounded-2xl border border-white/8 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-sm font-semibold text-white">Variant {i + 1}</p>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setVariants(variants.filter((_, j) => j !== i))}
                      aria-label={`Remove variant ${i + 1}`}
                    >
                      <Trash2 className="size-4" /> Remove
                    </button>
                  </div>
                  <VariantFields
                    idPrefix={`nv-${i}`}
                    withStock
                    value={v}
                    onChange={(next) =>
                      setVariants(variants.map((x, j) => (j === i ? next : next.is_default && !v.is_default ? { ...x, is_default: false } : x)))
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </Section>

        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-gold" disabled={busy}>
            Create product
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => router.push("/admin/products")} disabled={busy}>
            Cancel
          </button>
        </div>
      </form>
    </AdminOnly>
  );
}

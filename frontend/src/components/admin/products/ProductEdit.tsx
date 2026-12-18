"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Archive, ExternalLink, Undo2 } from "lucide-react";
import { DemoBadge } from "@/components/shop/Price";
import { Section } from "@/components/ui/Page";
import { ErrorState, LoadingBlock, StatusBadge } from "@/components/ui/States";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { invalidate, useApi } from "@/lib/useApi";
import { useAuth } from "@/lib/useAuth";
import { AdminHeader } from "../AdminShell";
import { ConfirmDialog, KeyValue, Notice, useAction, type Schemas } from "../shared";
import { PRODUCT_STATUS_SHORT } from "./constants";
import { ImagesPanel } from "./ImagesPanel";
import { ProductFields, draftToBody, specsToRows, validateDraft, type ProductDraft } from "./ProductFields";
import { VariantsPanel } from "./VariantsPanel";

type Product = Schemas["AdminProductOut"];

const toDraft = (p: Product): ProductDraft => ({
  name: p.name,
  department: p.department,
  brand_id: p.brand ? String(p.brand.id) : "",
  category_id: p.category ? String(p.category.id) : "",
  model: p.model ?? "",
  description: p.description ?? "",
  warranty: p.warranty ?? "",
  status: p.status,
  is_featured: p.is_featured,
  is_new_arrival: p.is_new_arrival ?? false,
  specs: specsToRows(p.specs),
});

function DetailsForm({ product, canEdit, onSaved }: { product: Product; canEdit: boolean; onSaved: (p: Product) => void }) {
  const [draft, setDraft] = useState<ProductDraft>(() => toDraft(product));
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();
  const sellable = (product.variants ?? []).some((v) => v.is_active !== false);

  // stock changes can flip the status on the server (on sale ↔ out of stock); keep the form in step
  // without throwing away other unsaved edits
  const [seenStatus, setSeenStatus] = useState(product.status);
  if (seenStatus !== product.status) {
    setSeenStatus(product.status);
    setDraft((d) => ({ ...d, status: product.status }));
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem =
      validateDraft(draft) ??
      ((draft.status === "available" || draft.status === "out_of_stock") && !sellable
        ? "Add at least one active variant with a price before putting this product on sale."
        : null);
    if (problem) return setError(problem);
    setError(null);
    const saved = await run(() => api<Product>(`/api/admin/products/${product.id}`, { method: "PUT", body: draftToBody(draft) }), "Product saved");
    if (saved) {
      invalidate("/api/products");
      setDraft(toDraft(saved));
      onSaved(saved);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <fieldset disabled={!canEdit} className="space-y-4 disabled:opacity-70">
        <ProductFields draft={draft} onChange={setDraft} hasSellableVariant={sellable} />
        {error && <Notice tone="bad">{error}</Notice>}
        {canEdit && (
          <button className="btn btn-gold" disabled={busy}>
            Save details
          </button>
        )}
      </fieldset>
    </form>
  );
}

export function ProductEdit() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { isAdmin } = useAuth();
  const { data: product, error, loading, reload, mutate } = useApi<Product>(`/api/admin/products/${id}`, { auth: true });
  const [archiving, setArchiving] = useState(false);
  const { busy, run } = useAction();

  if (error) return <ErrorState error={error} retry={reload} />;
  if (loading || !product) return <LoadingBlock label="Loading product…" />;

  const saved = (p: Product) => {
    invalidate("/api/products");
    mutate(p);
  };

  const archive = async () => {
    const ok = await run(() => api<Schemas["Message"]>(`/api/admin/products/${product.id}`, { method: "DELETE" }), "Product archived");
    setArchiving(false);
    if (ok) {
      invalidate("/api/products");
      router.push("/admin/products");
    }
  };
  const restore = async () => {
    const p = await run(() => api<Product>(`/api/admin/products/${product.id}`, { method: "PUT", body: { status: "approved" } }), "Product restored as a catalogue entry");
    if (p) saved(p);
  };

  const sources = product.sources ?? [];
  const publicStatus = ["approved", "available", "out_of_stock"].includes(product.status) && !product.archived_at;

  return (
    <>
      <AdminHeader
        back={{ href: "/admin/products", label: "All products" }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {product.name}
            <StatusBadge status={product.status} label={product.archived_at ? "Archived" : PRODUCT_STATUS_SHORT[product.status]} />
            {product.is_demo && <DemoBadge />}
          </span>
        }
        actions={
          publicStatus && (
            <Link href={`/products/${product.slug}`} className="btn btn-ghost btn-sm" target="_blank">
              <ExternalLink className="size-4" /> View on site
            </Link>
          )
        }
      />
      <div className="space-y-5">
        {!isAdmin && <Notice>You can view this product. Only an admin can change details, prices, stock or photos.</Notice>}
        {product.is_demo && (
          <Notice tone="warn">This is a demo item with sample details and prices. It is labelled “Demo” on the site and can be removed from the dashboard.</Notice>
        )}
        {product.archived_at && (
          <Notice tone="warn">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>This product was archived on {dateTime(product.archived_at)} and is hidden from the site.</span>
              {isAdmin && (
                <button className="btn btn-outline btn-sm" onClick={restore} disabled={busy}>
                  <Undo2 className="size-4" /> Restore
                </button>
              )}
            </div>
          </Notice>
        )}

        <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
          <Section title="Details">
            <DetailsForm key={product.id} product={product} canEdit={isAdmin} onSaved={saved} />
          </Section>
          <div className="space-y-5">
            <Section title="At a glance">
              <dl className="grid grid-cols-2 gap-4">
                <KeyValue label="Total stock">{product.total_stock ?? 0}</KeyValue>
                <KeyValue label="Units sold">{product.units_sold ?? 0}</KeyValue>
                <KeyValue label="Can be bought">{product.purchasable ? "Yes" : "No"}</KeyValue>
                <KeyValue label="Reviews">
                  {product.rating?.count ? `${product.rating.count} (average ${product.rating.average ?? "—"})` : "None yet"}
                </KeyValue>
                <KeyValue label="Web address">/products/{product.slug}</KeyValue>
                <KeyValue label="Last updated">{dateTime(product.updated_at)}</KeyValue>
              </dl>
            </Section>
            <Section title="Where this entry came from">
              {sources.length === 0 ? (
                <p className="text-sm text-ink-300">No source recorded.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {sources.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0">
                        <span className="capitalize text-white">{s.source_type.replace(/_/g, " ")}</span>
                        <span className="text-ink-300"> · {s.source_name}</span>
                        {s.source_url && (
                          <a href={s.source_url} target="_blank" rel="noopener noreferrer" className="ml-2 text-gold-200 hover:underline">
                            open source
                          </a>
                        )}
                      </span>
                      <StatusBadge status={s.verified ? "approved" : "pending"} label={s.verified ? "Verified" : "Not verified"} />
                    </li>
                  ))}
                </ul>
              )}
              {product.global_device_id && (
                <p className="mt-3 text-xs text-ink-400">
                  Linked to catalogue device #{product.global_device_id}.{" "}
                  {isAdmin && (
                    <Link href={`/admin/catalogue?device=${product.global_device_id}`} className="text-gold-200 hover:underline">
                      Open device
                    </Link>
                  )}
                </p>
              )}
            </Section>
          </div>
        </div>

        <Section title="Variants, price and stock">
          <VariantsPanel product={product} canEdit={isAdmin} onSaved={saved} />
        </Section>

        <Section title="Photos">
          <ImagesPanel
            productId={product.id}
            productName={product.name}
            images={product.images ?? []}
            canEdit={isAdmin}
            onChange={(images) => saved({ ...product, images, image_url: images.find((i) => i.is_primary)?.url ?? images[0]?.url ?? null })}
          />
        </Section>

        {isAdmin && !product.archived_at && (
          <Section title="Archive">
            <p className="text-sm text-ink-300">
              Archiving hides the product from the site and stops it being sold. It is never deleted, so past orders keep working, and it can be restored later.
            </p>
            <button className="btn btn-danger mt-3" onClick={() => setArchiving(true)}>
              <Archive className="size-4" /> Archive product
            </button>
          </Section>
        )}
      </div>

      <ConfirmDialog open={archiving} title={`Archive “${product.name}”?`} confirmLabel="Archive product" danger busy={busy} onConfirm={archive} onClose={() => setArchiving(false)}>
        <p>The product is marked as discontinued and disappears from the shop, search and the 3D showroom.</p>
        <p>Its variants, stock figures, photos and past orders are kept. You can restore it from the product list with “Include archived products”.</p>
      </ConfirmDialog>
    </>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Ban, Check, CirclePause, Plus, Trash2 } from "lucide-react";
import { Field } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { ErrorState, LoadingBlock, StatusBadge } from "@/components/ui/States";
import { api, mediaUrl } from "@/lib/api";
import { dateOnly, dateTime } from "@/lib/format";
import type { Category } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { ConfirmDialog, KeyValue, Notice, Toggle, plain, useAction, type Body, type Schemas } from "../shared";
import { VariantFields, emptyVariant, validateVariant, variantToCreateBody, type VariantDraft } from "../products/VariantFields";
import { DEVICE_LABELS, DEVICE_TONE } from "./constants";

type Device = Schemas["DeviceDetailOut"];
type Product = Schemas["AdminProductOut"];

function SpecList({ data }: { data: Record<string, unknown> }) {
  const entries = Object.entries(data).filter(([, v]) => v !== null && v !== undefined && v !== "");
  if (entries.length === 0) return <p className="text-sm text-ink-300">Nothing was supplied by the source.</p>;
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {entries.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[0.7rem] font-semibold uppercase tracking-wider text-ink-400">{k.replace(/_/g, " ")}</dt>
          <dd className="mt-0.5 break-words text-sm text-ivory">
            {v && typeof v === "object" && !Array.isArray(v) ? (
              <ul className="space-y-0.5">
                {Object.entries(v as Record<string, unknown>).map(([kk, vv]) => (
                  <li key={kk}>
                    <span className="text-ink-300">{kk.replace(/_/g, " ")}: </span>
                    {plain(vv)}
                  </li>
                ))}
              </ul>
            ) : (
              plain(v)
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* ----------------------------------------------------------------- review */
function ReviewForm({ device, onSaved }: { device: Device; onSaved: (d: Device) => void }) {
  const [note, setNote] = useState(device.review_note ?? "");
  const [india, setIndia] = useState(device.india_available === true ? "yes" : device.india_available === false ? "no" : "");
  const [licensed, setLicensed] = useState(device.image_licensed ?? false);
  const [rejecting, setRejecting] = useState(false);
  const { busy, run } = useAction();

  const send = async (action: "approve" | "reject" | "hold") => {
    const body: Body<"DeviceReviewIn"> = {
      note: note.trim() || null,
      india_available: india === "" ? null : india === "yes",
      image_licensed: licensed,
    };
    const saved = await run(
      () => api<Device>(`/api/admin/catalogue/devices/${device.id}/${action}`, { body }),
      action === "approve" ? "Approved as a catalogue entry" : action === "reject" ? "Device rejected" : "Marked as awaiting verification",
    );
    setRejecting(false);
    if (saved) onSaved(saved);
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Sold in India?" htmlFor="dv-india" hint="Set this only when you have checked it.">
          <select id="dv-india" className="field" value={india} onChange={(e) => setIndia(e.target.value)}>
            <option value="">Not checked</option>
            <option value="yes">Yes — available in India</option>
            <option value="no">No — not available in India</option>
          </select>
        </Field>
        <Field label="Review note" htmlFor="dv-note" hint="Internal. For example what was checked and where.">
          <input id="dv-note" className="field" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      <Toggle
        checked={licensed}
        onChange={setLicensed}
        label="The shop may use the source’s image"
        hint="Leave off unless you have the right to use that picture. When off, the device is shown without it."
      />
      <div className="flex flex-wrap gap-2 pt-1">
        <button className="btn btn-leaf" onClick={() => send("approve")} disabled={busy}>
          <Check className="size-4" /> {device.status === "approved" ? "Save (stays approved)" : "Approve"}
        </button>
        <button className="btn btn-ghost" onClick={() => send("hold")} disabled={busy}>
          <CirclePause className="size-4" /> Hold for verification
        </button>
        <button className="btn btn-danger" onClick={() => setRejecting(true)} disabled={busy}>
          <Ban className="size-4" /> Reject
        </button>
      </div>
      <p className="text-xs text-ink-400">
        Approving only confirms the details as a catalogue entry. It does not put anything on sale — a product is created separately, with the shop’s
        own price and stock.
      </p>
      <ConfirmDialog open={rejecting} title={`Reject ${device.name}?`} confirmLabel="Reject device" danger busy={busy} onConfirm={() => send("reject")} onClose={() => setRejecting(false)}>
        <p>The device is marked as rejected and will not be offered for the catalogue. It stays in this list (under “Rejected”) and can be approved later.</p>
      </ConfirmDialog>
    </div>
  );
}

/* ----------------------------------------------- create product from device */
function CreateProductForm({ device, onCreated }: { device: Device; onCreated: (p: Product) => void }) {
  const categories = useApi<Category[]>("/api/categories", { query: { department: "mobiles" }, ttl: 120 });
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [warranty, setWarranty] = useState("");
  const [status, setStatus] = useState("approved");
  const [featured, setFeatured] = useState(false);
  const [newArrival, setNewArrival] = useState(true);
  // RAM / storage come from the source; price and stock are always typed in by the shop
  const [variants, setVariants] = useState<VariantDraft[]>(() =>
    (device.variants ?? []).map((v, i) => ({
      ...emptyVariant,
      ram: v.ram_gb ? `${v.ram_gb}GB` : "",
      storage: v.storage_gb ? `${v.storage_gb}GB` : "",
      is_default: i === 0,
    })),
  );
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (status !== "approved" && variants.length === 0) return setError("Add at least one variant with your price and stock to put it on sale.");
    const bad = variants.map((v, i) => {
      const msg = validateVariant(v, true);
      return msg ? `Variant ${i + 1}: ${msg}` : null;
    }).find(Boolean);
    if (bad) return setError(bad);
    setError(null);
    const body: Body<"ProductFromDeviceIn"> = {
      category_id: category ? Number(category) : null,
      description: description.trim(),
      warranty: warranty.trim() || null,
      status,
      is_featured: featured,
      is_new_arrival: newArrival,
      variants: variants.map(variantToCreateBody),
    };
    const product = await run(() => api<Product>(`/api/admin/catalogue/devices/${device.id}/create-product`, { body }), (p) => `Product “${p.name}” created`);
    if (product) onCreated(product);
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <p className="text-sm text-ink-300">
        Creates a shop product for <b className="text-white">{device.name}</b>. Name, brand, model and headline specs are copied from the catalogue entry.
        Prices and stock are never filled in for you — enter the shop’s own figures.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Category" htmlFor="cp-cat" hint="Defaults to Smartphones.">
          <select id="cp-cat" className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Smartphones (default)</option>
            {(categories.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Listing status" htmlFor="cp-status">
          <select id="cp-status" className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="approved">Catalogue only — not on sale</option>
            <option value="available">On sale</option>
            <option value="out_of_stock">Listed, out of stock</option>
          </select>
        </Field>
        <Field label="Description" htmlFor="cp-desc" className="sm:col-span-2">
          <textarea id="cp-desc" className="field min-h-20" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Warranty" htmlFor="cp-warranty" className="sm:col-span-2">
          <input id="cp-warranty" className="field" value={warranty} onChange={(e) => setWarranty(e.target.value)} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <Toggle checked={newArrival} onChange={setNewArrival} label="New arrival" />
        <Toggle checked={featured} onChange={setFeatured} label="Featured" />
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="label mb-0">Variants — your price and stock</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setVariants([...variants, { ...emptyVariant, is_default: variants.length === 0 }])}>
            <Plus className="size-4" /> Add variant
          </button>
        </div>
        {variants.length === 0 ? (
          <Notice>No variants. The product will be a catalogue-only entry until you add one with a price.</Notice>
        ) : (
          <div className="space-y-4">
            {variants.map((v, i) => (
              <div key={i} className="rounded-2xl border border-white/8 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-sm font-semibold text-white">Variant {i + 1}</p>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setVariants(variants.filter((_, j) => j !== i))}>
                    <Trash2 className="size-4" /> Remove
                  </button>
                </div>
                <VariantFields
                  idPrefix={`cp-${i}`}
                  withStock
                  value={v}
                  onChange={(next) => setVariants(variants.map((x, j) => (j === i ? next : next.is_default && !v.is_default ? { ...x, is_default: false } : x)))}
                />
              </div>
            ))}
          </div>
        )}
      </div>
      {error && <Notice tone="bad">{error}</Notice>}
      <button className="btn btn-gold" disabled={busy}>
        Create product
      </button>
    </form>
  );
}

/* ------------------------------------------------------------------ modal */
export function DeviceModal({ deviceId, onClose, onChanged }: { deviceId: number; onClose: () => void; onChanged: () => void }) {
  const { data: device, error, loading, reload, mutate } = useApi<Device>(`/api/admin/catalogue/devices/${deviceId}`, { auth: true });
  const [created, setCreated] = useState<Product | null>(null);
  const [creating, setCreating] = useState(false);
  const image = device ? mediaUrl(device.image_url ?? device.source_image_url) : null;

  return (
    <Modal open onClose={onClose} title={device?.name ?? "Device"} wide>
      {error ? (
        <ErrorState error={error} retry={reload} />
      ) : loading || !device ? (
        <LoadingBlock label="Loading device…" />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-start gap-4">
            {image && (
              <div className="w-28 shrink-0">
                <div className="aspect-[3/4] overflow-hidden rounded-xl bg-ink-850">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image} alt={device.name} className="size-full object-contain" />
                </div>
                <p className={`mt-1 text-center text-[0.65rem] ${device.image_licensed ? "text-leaf-300" : "text-gold-300"}`}>
                  {device.image_licensed ? "Image cleared for use" : "Source image — not cleared for the site"}
                </p>
              </div>
            )}
            <dl className="grid min-w-0 flex-1 grid-cols-2 gap-3">
              <KeyValue label="Status">
                <StatusBadge status={DEVICE_TONE[device.status]} label={DEVICE_LABELS[device.status] ?? device.status} />
              </KeyValue>
              <KeyValue label="Details verified">{device.verified ? "Yes" : "No"}</KeyValue>
              <KeyValue label="Brand">{device.brand_name}</KeyValue>
              <KeyValue label="Model">{device.model_name}</KeyValue>
              <KeyValue label="Announced">{device.announced ?? "—"}</KeyValue>
              <KeyValue label="Release">{[device.release_status, device.release_date ? dateOnly(device.release_date) : null].filter(Boolean).join(" · ") || "—"}</KeyValue>
              <KeyValue label="Available in India">{device.india_available === true ? "Yes" : device.india_available === false ? "No" : "Not checked"}</KeyValue>
              <KeyValue label="Source">
                {device.source}
                {device.source_url && (
                  <a href={device.source_url} target="_blank" rel="noopener noreferrer" className="ml-2 text-gold-200 hover:underline">
                    open
                  </a>
                )}
              </KeyValue>
              <KeyValue label="First seen">{dateTime(device.first_seen_at)}</KeyValue>
              <KeyValue label="Last synced">{dateTime(device.last_synced_at)}</KeyValue>
              {device.reviewed_at && <KeyValue label="Last reviewed">{dateTime(device.reviewed_at)}</KeyValue>}
            </dl>
          </div>

          <Notice>
            These details came from an outside source and have {device.verified ? "been marked as verified by an admin" : "not been verified yet"}. Check them against
            the brand’s own information before approving.
          </Notice>

          <section>
            <h3 className="mb-2 font-display text-base font-bold text-white">Highlights</h3>
            <SpecList data={device.highlights ?? {}} />
          </section>
          {(device.variants ?? []).length > 0 && (
            <section>
              <h3 className="mb-2 font-display text-base font-bold text-white">Memory options reported by the source</h3>
              <ul className="flex flex-wrap gap-2">
                {(device.variants ?? []).map((v) => (
                  <li key={v.id} className="chip">
                    {v.label}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <details className="rounded-xl border border-white/8 p-3">
            <summary className="cursor-pointer text-sm font-semibold text-white">Full specifications from the source</summary>
            <div className="mt-3">
              <SpecList data={device.specs ?? {}} />
            </div>
          </details>

          <section className="border-t border-white/8 pt-5">
            <h3 className="mb-3 font-display text-base font-bold text-white">Review</h3>
            <ReviewForm
              key={`${device.status}-${device.reviewed_at}`}
              device={device}
              onSaved={(d) => {
                mutate(d);
                onChanged();
              }}
            />
          </section>

          <section className="border-t border-white/8 pt-5">
            <h3 className="mb-3 font-display text-base font-bold text-white">Shop product</h3>
            {created ? (
              <Notice tone="good">
                Product created.{" "}
                <Link href={`/admin/products/${created.id}`} className="font-semibold underline">
                  Open “{created.name}”
                </Link>{" "}
                to add photos or adjust it.
              </Notice>
            ) : device.status !== "approved" ? (
              <p className="text-sm text-ink-300">Approve this device first. Only approved catalogue entries can be turned into shop products.</p>
            ) : creating ? (
              <CreateProductForm
                device={device}
                onCreated={(p) => {
                  setCreated(p);
                  setCreating(false);
                  onChanged();
                }}
              />
            ) : (
              <button className="btn btn-outline" onClick={() => setCreating(true)}>
                <Plus className="size-4" /> Create a product from this device
              </button>
            )}
          </section>
        </div>
      )}
    </Modal>
  );
}

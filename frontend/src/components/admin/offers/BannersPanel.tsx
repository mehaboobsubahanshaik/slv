"use client";

import { useRef, useState, type FormEvent } from "react";
import { Images, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { Field } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, ErrorState, LoadingBlock, Spinner, StatusBadge } from "@/components/ui/States";
import { api, mediaUrl } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { toast } from "@/lib/stores/toast";
import { invalidate, useApi } from "@/lib/useApi";
import { ConfirmDialog, Notice, Toggle, fromLocalInput, parseNumber, toLocalInput, useAction, type Body, type Schemas } from "../shared";

type Banner = Schemas["BannerOut"];

const TYPES = ["image/jpeg", "image/png", "image/webp"];

function BannerModal({ banner, onClose, onSaved }: { banner: Banner | null; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(banner?.title ?? "");
  const [subtitle, setSubtitle] = useState(banner?.subtitle ?? "");
  const [image, setImage] = useState(banner?.image_url ?? "");
  const [link, setLink] = useState(banner?.link_url ?? "");
  const [placement, setPlacement] = useState(banner?.placement ?? "home");
  const [order, setOrder] = useState(String(banner?.sort_order ?? 0));
  const [active, setActive] = useState(banner?.is_active ?? true);
  const [starts, setStarts] = useState(toLocalInput(banner?.starts_at));
  const [ends, setEnds] = useState(toLocalInput(banner?.ends_at));
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const { busy, run } = useAction();
  const preview = mediaUrl(image);

  const upload = async (file?: File) => {
    if (!file) return;
    if (!TYPES.includes(file.type) || file.size > 5 * 1024 * 1024) return toast.error("Choose a JPEG, PNG or WebP image of 5 MB or less.");
    const form = new FormData();
    form.append("file", file);
    setUploading(true);
    const res = await run(() => api<Schemas["UploadOut"]>("/api/admin/uploads", { body: form, query: { folder: "banners" } }), "Image uploaded");
    setUploading(false);
    if (fileInput.current) fileInput.current.value = "";
    if (res?.urls[0]) setImage(res.urls[0]);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const sort = parseNumber(order);
    if (!title.trim()) return setError("Enter the banner title.");
    if (link.trim() && !/^(\/|https?:\/\/)/i.test(link.trim())) return setError("The link must start with / (a page on this site) or http(s)://");
    if (sort !== null && (Number.isNaN(sort) || !Number.isInteger(sort))) return setError("Display order must be a whole number.");
    if (!placement.trim()) return setError("Enter where the banner is shown (for example “home”).");
    const s = fromLocalInput(starts);
    const en = fromLocalInput(ends);
    if (s && en && en <= s) return setError("The end date must be after the start date.");
    setError(null);
    const body: Body<"BannerIn", "title"> = {
      title: title.trim(),
      subtitle: subtitle.trim() || null,
      image_url: image.trim() || null,
      link_url: link.trim() || null,
      placement: placement.trim(),
      sort_order: sort ?? 0,
      is_active: active,
      starts_at: s,
      ends_at: en,
    };
    const saved = await run(
      () => (banner ? api<Banner>(`/api/admin/banners/${banner.id}`, { method: "PUT", body }) : api<Banner>("/api/admin/banners", { body })),
      banner ? "Banner updated" : "Banner created",
    );
    if (saved) {
      invalidate("/api/banners");
      onSaved();
      onClose();
    }
  };

  return (
    <Modal open onClose={onClose} title={banner ? "Edit banner" : "New banner"} wide>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title" htmlFor="bn-title" required className="sm:col-span-2">
            <input id="bn-title" className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
          </Field>
          <Field label="Subtitle" htmlFor="bn-sub" className="sm:col-span-2">
            <input id="bn-sub" className="field" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
          </Field>
          <Field label="Link when tapped" htmlFor="bn-link" hint="For example /offers or /products/…">
            <input id="bn-link" className="field" value={link} onChange={(e) => setLink(e.target.value)} />
          </Field>
          <Field label="Shown on" htmlFor="bn-place" hint="“home” for the home page.">
            <input id="bn-place" className="field" value={placement} onChange={(e) => setPlacement(e.target.value)} maxLength={40} />
          </Field>
          <Field label="Display order" htmlFor="bn-order" hint="Lower numbers come first.">
            <input id="bn-order" className="field" inputMode="numeric" value={order} onChange={(e) => setOrder(e.target.value)} />
          </Field>
          <div className="sm:pt-7">
            <Toggle checked={active} onChange={setActive} label="Active" />
          </div>
          <Field label="Starts" htmlFor="bn-start" hint="Optional.">
            <input id="bn-start" type="datetime-local" className="field" value={starts} onChange={(e) => setStarts(e.target.value)} />
          </Field>
          <Field label="Ends" htmlFor="bn-end" hint="Optional.">
            <input id="bn-end" type="datetime-local" className="field" value={ends} onChange={(e) => setEnds(e.target.value)} />
          </Field>
        </div>
        <div>
          <p className="label">Banner image</p>
          <div className="flex flex-wrap items-start gap-3">
            {preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Banner preview" className="h-24 w-44 rounded-xl border border-white/10 object-cover" />
            )}
            <div className="min-w-0 flex-1 space-y-2">
              <input ref={fileInput} id="bn-file" type="file" accept={TYPES.join(",")} className="sr-only" onChange={(e) => upload(e.target.files?.[0])} disabled={uploading} />
              <label htmlFor="bn-file" className={`btn btn-outline btn-sm ${uploading ? "pointer-events-none opacity-50" : "cursor-pointer"}`}>
                {uploading ? <Spinner className="size-4" /> : <Upload className="size-4" />} Upload image
              </label>
              <input className="field" aria-label="Image address" placeholder="…or paste an image address" value={image} onChange={(e) => setImage(e.target.value)} />
            </div>
          </div>
        </div>
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-gold" disabled={busy || uploading}>
            {banner ? "Save banner" : "Create banner"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function BannersPanel() {
  const { data, error, loading, reload } = useApi<Banner[]>("/api/admin/banners", { auth: true });
  const [editing, setEditing] = useState<Banner | "new" | null>(null);
  const [removing, setRemoving] = useState<Banner | null>(null);
  const { busy, run } = useAction();

  const remove = async () => {
    if (!removing) return;
    const ok = await run(() => api<Schemas["Message"]>(`/api/admin/banners/${removing.id}`, { method: "DELETE" }), "Banner deleted");
    setRemoving(null);
    if (ok) {
      invalidate("/api/banners");
      reload();
    }
  };

  return (
    <div>
      <div className="mb-4 flex justify-end">
        <button className="btn btn-gold" onClick={() => setEditing("new")}>
          <Plus className="size-4" /> New banner
        </button>
      </div>
      {error ? (
        <ErrorState error={error} retry={reload} />
      ) : loading || !data ? (
        <LoadingBlock />
      ) : data.length === 0 ? (
        <EmptyState icon={Images} title="No banners yet" body="Banners announce an offer or a new arrival on the site." />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {data.map((b) => {
            const img = mediaUrl(b.image_url);
            return (
              <li key={b.id} className={`card overflow-hidden ${b.is_active ? "" : "opacity-60"}`}>
                {img && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={img} alt="" className="h-32 w-full object-cover" loading="lazy" />
                )}
                <div className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-display text-base font-bold text-white">{b.title}</p>
                    <StatusBadge status={b.is_active ? "active" : "inactive"} />
                  </div>
                  {b.subtitle && <p className="mt-0.5 text-sm text-ink-300">{b.subtitle}</p>}
                  <p className="mt-2 text-xs text-ink-400">
                    Shown on: {b.placement} · order {b.sort_order}
                    {b.link_url ? ` · links to ${b.link_url}` : ""}
                  </p>
                  {(b.starts_at || b.ends_at) && (
                    <p className="text-xs text-ink-400">
                      {b.starts_at ? `From ${dateTime(b.starts_at)} ` : ""}
                      {b.ends_at ? `until ${dateTime(b.ends_at)}` : ""}
                    </p>
                  )}
                  <div className="mt-3 flex gap-2">
                    <button className="btn btn-ghost btn-sm" onClick={() => setEditing(b)}>
                      <Pencil className="size-4" /> Edit
                    </button>
                    <button className="btn btn-danger btn-sm" onClick={() => setRemoving(b)}>
                      <Trash2 className="size-4" /> Delete
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing && <BannerModal key={editing === "new" ? "new" : editing.id} banner={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={reload} />}
      <ConfirmDialog open={Boolean(removing)} title={`Delete banner “${removing?.title ?? ""}”?`} confirmLabel="Delete banner" danger busy={busy} onConfirm={remove} onClose={() => setRemoving(null)}>
        <p>The banner is deleted permanently and disappears from the site. This cannot be undone. To hide it for now, edit it and switch “Active” off.</p>
      </ConfirmDialog>
    </div>
  );
}

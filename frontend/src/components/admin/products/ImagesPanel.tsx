"use client";

import { useRef, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Link2, Star, Trash2, Upload } from "lucide-react";
import { Field } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/States";
import { api, mediaUrl } from "@/lib/api";
import { toast } from "@/lib/stores/toast";
import { ConfirmDialog, Notice, useAction, type Schemas } from "../shared";

type Image = Schemas["ImageOut"];

const MAX_IMAGES = 12;
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export function ImagesPanel({
  productId,
  productName,
  images,
  canEdit,
  onChange,
}: {
  productId: number;
  productName: string;
  images: Image[];
  canEdit: boolean;
  /** called with the new image list after every change */
  onChange: (images: Image[]) => void;
}) {
  const sorted = [...images].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id);
  const fileInput = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Image | null>(null);
  const { busy, run } = useAction();
  const room = MAX_IMAGES - images.length;

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    if (list.length > room) return toast.error(`A product can have at most ${MAX_IMAGES} photos — there is room for ${room} more.`);
    const bad = list.find((f) => !TYPES.includes(f.type) || f.size > MAX_BYTES);
    if (bad) return toast.error(`“${bad.name}” must be a JPEG, PNG or WebP image of 5 MB or less.`);
    const form = new FormData();
    list.forEach((f) => form.append("files", f));
    const next = await run(
      () => api<Image[]>(`/api/admin/products/${productId}/images`, { body: form }),
      `${list.length} photo${list.length === 1 ? "" : "s"} uploaded`,
    );
    if (fileInput.current) fileInput.current.value = "";
    if (next) onChange(next);
  };

  const addUrl = async (e: FormEvent) => {
    e.preventDefault();
    const value = url.trim();
    if (!/^https?:\/\/\S+$/i.test(value)) return setUrlError("Enter a full image address starting with http:// or https://");
    if (room <= 0) return setUrlError(`A product can have at most ${MAX_IMAGES} photos.`);
    setUrlError(null);
    const next = await run(() => api<Image[]>(`/api/admin/products/${productId}/images/url`, { body: { url: value, alt: productName } }), "Photo added");
    if (next) {
      setUrl("");
      onChange(next);
    }
  };

  const makePrimary = async (img: Image) => {
    const next = await run(() => api<Image[]>(`/api/admin/images/${img.id}`, { method: "PUT", body: { is_primary: true } }), "Main photo changed");
    if (next) onChange(next);
  };

  /** swap display order with the neighbour */
  const move = async (index: number, dir: -1 | 1) => {
    const a = sorted[index];
    const b = sorted[index + dir];
    if (!a || !b) return;
    // re-number the whole list so equal sort_order values can never block a move
    const order = sorted.map((i) => i.id);
    [order[index], order[index + dir]] = [order[index + dir], order[index]];
    const next = await run(async () => {
      let latest: Image[] = images;
      for (const [position, id] of order.entries()) {
        const current = sorted.find((i) => i.id === id);
        if (current && (current.sort_order ?? 0) !== position) {
          latest = await api<Image[]>(`/api/admin/images/${id}`, { method: "PUT", body: { sort_order: position } });
        }
      }
      return latest;
    });
    if (next) onChange(next);
  };

  const remove = async () => {
    if (!removing) return;
    const id = removing.id;
    const ok = await run(() => api<Schemas["Message"]>(`/api/admin/images/${id}`, { method: "DELETE" }), "Photo removed");
    setRemoving(null);
    if (ok) {
      const rest = images.filter((i) => i.id !== id);
      // the server promotes the first remaining photo when the main one is removed
      if (removing.is_primary && rest.length) {
        const first = [...rest].sort((x, y) => (x.sort_order ?? 0) - (y.sort_order ?? 0) || x.id - y.id)[0];
        onChange(rest.map((i) => ({ ...i, is_primary: i.id === first.id })));
      } else onChange(rest);
    }
  };

  return (
    <div className="space-y-4">
      {sorted.length === 0 ? (
        <Notice>No photos yet. The storefront shows a neutral placeholder until the shop adds its own photos.</Notice>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {sorted.map((img, i) => {
            const src = mediaUrl(img.url);
            return (
              <li key={img.id} className={`overflow-hidden rounded-2xl border ${img.is_primary ? "border-gold-400/60" : "border-white/8"}`}>
                <div className="relative aspect-square bg-ink-850">
                  {src && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={src} alt={img.alt ?? productName} className="size-full object-contain" loading="lazy" />
                  )}
                  {img.is_primary && (
                    <span className="absolute left-2 top-2 rounded-md bg-gold-400 px-1.5 py-0.5 text-[0.65rem] font-bold uppercase text-black">Main photo</span>
                  )}
                </div>
                {canEdit && (
                  <div className="flex items-center justify-between gap-1 p-1.5">
                    <span className="flex gap-1">
                      <button className="btn btn-ghost btn-sm px-2" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label="Move earlier">
                        <ArrowUp className="size-4" />
                      </button>
                      <button className="btn btn-ghost btn-sm px-2" disabled={busy || i === sorted.length - 1} onClick={() => move(i, 1)} aria-label="Move later">
                        <ArrowDown className="size-4" />
                      </button>
                    </span>
                    <span className="flex gap-1">
                      {!img.is_primary && (
                        <button className="btn btn-ghost btn-sm px-2" disabled={busy} onClick={() => makePrimary(img)} aria-label="Make this the main photo" title="Make main photo">
                          <Star className="size-4" />
                        </button>
                      )}
                      <button className="btn btn-danger btn-sm px-2" disabled={busy} onClick={() => setRemoving(img)} aria-label="Remove photo">
                        <Trash2 className="size-4" />
                      </button>
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {canEdit && (
        <div className="grid gap-4 border-t border-white/8 pt-4 md:grid-cols-2">
          <div>
            <p className="label">Upload photos</p>
            <input
              ref={fileInput}
              type="file"
              accept={TYPES.join(",")}
              multiple
              className="sr-only"
              id="img-upload"
              onChange={(e) => upload(e.target.files)}
              disabled={busy || room <= 0}
            />
            <label htmlFor="img-upload" className={`btn btn-outline ${busy || room <= 0 ? "pointer-events-none opacity-50" : "cursor-pointer"}`}>
              {busy ? <Spinner className="size-4" /> : <Upload className="size-4" />} Choose images
            </label>
            <p className="mt-1.5 text-xs text-ink-400">
              JPEG, PNG or WebP, up to 5 MB each. {room > 0 ? `Room for ${room} more.` : "The limit of 12 photos is reached."} Use the shop’s own photos or
              images you are licensed to use.
            </p>
          </div>
          <form onSubmit={addUrl} noValidate>
            <Field label="Or add a photo by web address" htmlFor="img-url" error={urlError}>
              <div className="flex gap-2">
                <input id="img-url" className="field" type="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
                <button className="btn btn-ghost shrink-0" disabled={busy || !url.trim()}>
                  <Link2 className="size-4" /> Add
                </button>
              </div>
            </Field>
          </form>
        </div>
      )}

      <ConfirmDialog open={Boolean(removing)} title="Remove this photo?" confirmLabel="Remove photo" danger busy={busy} onConfirm={remove} onClose={() => setRemoving(null)}>
        <p>The photo is removed from the product page. This cannot be undone — you would need to upload it again.</p>
      </ConfirmDialog>
    </div>
  );
}

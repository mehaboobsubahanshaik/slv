"use client";

import { useId, useRef, useState, useSyncExternalStore, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, ImagePlus, Lock, Plus, Store as StoreIcon, Truck, X } from "lucide-react";
import { AddressForm } from "@/components/account/AddressForm";
import { ProfileForm } from "@/components/account/ProfileForm";
import { AddressBlock } from "@/components/support/status";
import { Field } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Section } from "@/components/ui/Page";
import { EmptyState, ErrorState, LoadingBlock, Spinner } from "@/components/ui/States";
import { ApiError, api, mediaUrl } from "@/lib/api";
import { SITE, addressLine } from "@/lib/site";
import { toast } from "@/lib/stores/toast";
import type { Address, Brand, Me, Repair, Schemas, ServiceCategory, Store } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { useAuth } from "@/lib/useAuth";

const MAX_PHOTOS = 6;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const OTHER = "other";

type Errors = Partial<Record<"brand" | "model" | "service" | "issue" | "date" | "address", string>>;

const noSubscribe = () => () => {};

/** Today's date in the visitor's own timezone (known only in the browser). */
function localToday() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function BookingForm() {
  const uid = useId();
  const params = useSearchParams();
  const requestedService = params.get("service") ?? "";
  const { loading: authLoading, signedIn } = useAuth();

  const services = useApi<ServiceCategory[]>("/api/service-categories", { ttl: 300 });
  const brands = useApi<Brand[]>("/api/brands", { ttl: 300 });
  const store = useApi<Store>("/api/store", { ttl: 120 });
  const me = useApi<Me>(signedIn ? "/api/customers/profile" : null, { auth: true });
  const addresses = useApi<Address[]>(signedIn ? "/api/customers/addresses" : null, { auth: true });

  const [brand, setBrand] = useState("");
  const [brandName, setBrandName] = useState("");
  const [model, setModel] = useState("");
  const [service, setService] = useState(requestedService);
  const [issue, setIssue] = useState("");
  const [date, setDate] = useState("");
  const [mode, setMode] = useState<"store_visit" | "pickup_drop">("store_visit");
  const [pickedAddressId, setAddressId] = useState<number | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [addingAddress, setAddingAddress] = useState(false);
  const [booked, setBooked] = useState<Repair | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // the earliest date the calendar allows — a browser-only value, empty while rendering on the server
  const today = useSyncExternalStore(noSubscribe, localToday, () => "");

  // until the customer picks one, the default (or only) saved address is used
  const saved = addresses.data ?? [];
  const addressId = pickedAddressId ?? (saved.find((a) => a.is_default) ?? saved[0])?.id ?? null;

  // a ?service= value that is not one of the shop's services is ignored
  const serviceValue = (services.data ?? []).some((sv) => sv.slug === service) ? service : "";

  const pickupOffered = store.data?.services?.pickup_drop_enabled === true;
  const id = (n: string) => `${uid}-${n}`;
  const loginHref = `/login?next=${encodeURIComponent(`/repairs/book${requestedService ? `?service=${requestedService}` : ""}`)}`;

  const clearError = (key: keyof Errors) => setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  const onFiles = async (ev: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(ev.target.files ?? []);
    ev.target.value = "";
    if (!picked.length) return;
    setPhotoError(null);
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) {
      setPhotoError(`You can attach up to ${MAX_PHOTOS} photos.`);
      return;
    }
    const usable: File[] = [];
    for (const f of picked) {
      if (!PHOTO_TYPES.includes(f.type)) {
        setPhotoError("Only JPEG, PNG or WebP photos can be attached.");
        continue;
      }
      if (f.size > MAX_PHOTO_BYTES) {
        setPhotoError("Each photo must be 5 MB or smaller.");
        continue;
      }
      usable.push(f);
    }
    if (usable.length > room) setPhotoError(`Only ${MAX_PHOTOS} photos can be attached — the extra ones were skipped.`);
    const batch = usable.slice(0, room);
    if (!batch.length) return;
    const body = new FormData();
    batch.forEach((f) => body.append("files", f));
    setUploading(true);
    try {
      const res = await api<Schemas["UploadOut"]>("/api/repairs/photos", { body });
      setPhotos((prev) => [...prev, ...res.urls].slice(0, MAX_PHOTOS));
    } catch (err) {
      setPhotoError(err instanceof ApiError ? err.message : "Could not upload the photos. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e: Errors = {};
    if (!brand) e.brand = "Choose your mobile brand.";
    else if (brand === OTHER && brandName.trim().length < 2) e.brand = "Type the brand name.";
    if (!model.trim()) e.model = "Enter the model, for example the name printed on the box or in Settings.";
    if (!serviceValue) e.service = "Choose the type of repair.";
    if (issue.trim().length < 5) e.issue = "Describe the problem in a few words.";
    if (date && today && date < today) e.date = "Choose today or a later date.";
    if (mode === "pickup_drop" && !addressId) e.address = "Choose a pickup address.";
    setErrors(e);
    setFormError(null);
    if (Object.values(e).some(Boolean)) return;

    const body: Schemas["RepairCreateIn"] = {
      brand_id: brand === OTHER ? null : Number(brand),
      brand_name: brand === OTHER ? brandName.trim() : null,
      model: model.trim(),
      service_category_slug: serviceValue,
      issue_description: issue.trim(),
      photos,
      preferred_date: date || null,
      service_mode: mode,
      address_id: mode === "pickup_drop" ? addressId : null,
    };
    setSubmitting(true);
    try {
      const repair = await api<Repair>("/api/repairs", { body });
      setBooked(repair);
      toast.success("Repair booked");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not book the repair. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  /* ---------------------------------------------------------------- states */

  if (booked) {
    return (
      <div className="card mx-auto max-w-2xl p-6 text-center sm:p-10" role="status">
        <CheckCircle2 className="mx-auto size-14 text-leaf-400" strokeWidth={1.5} />
        <h2 className="mt-4 font-display text-2xl font-extrabold text-white">Your repair is booked</h2>
        <p className="mt-2 text-sm text-ink-300">Keep this ticket number — you will need it to track the repair.</p>
        <p className="mt-4 select-all break-all font-display text-2xl font-extrabold tracking-wide text-gold-200">{booked.ticket_number}</p>
        <p className="mt-4 text-sm text-ink-300">
          {booked.brand_name} {booked.model}
          {booked.service_category ? ` · ${booked.service_category.name}` : ""}
        </p>
        <p className="mt-3 text-sm text-ink-300">
          {booked.service_mode === "pickup_drop"
            ? `The shop will call you on ${booked.customer_phone} to arrange the pickup.`
            : `Please bring the device to ${SITE.legalName}, ${addressLine}. The shop may call you on ${booked.customer_phone}.`}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href={`/account/repairs/${booked.ticket_number}`} className="btn btn-gold">
            View this booking
          </Link>
          <Link href="/account/repairs" className="btn btn-ghost">
            All my repairs
          </Link>
        </div>
      </div>
    );
  }

  if (authLoading) return <LoadingBlock label="Checking your sign-in…" />;

  if (!signedIn) {
    return (
      <EmptyState
        icon={Lock}
        title="Sign in to book a repair"
        body="Bookings are linked to your account so you can follow every status update and approve the estimate."
        action={
          <>
            <Link href={loginHref} className="btn btn-gold">
              Sign in to continue
            </Link>
            <Link href="/repairs" className="btn btn-ghost">
              See repair services
            </Link>
          </>
        }
      />
    );
  }

  if (me.loading) return <LoadingBlock label="Loading your details…" />;
  if (me.error) return <ErrorState error={me.error} retry={me.reload} />;

  if (me.data && !me.data.profile_complete) {
    return (
      <div className="mx-auto max-w-xl">
        <Section title="First, add your mobile number">
          <p className="mb-4 text-sm text-ink-300">
            The shop calls this number about your repair — to confirm the booking, share the estimate and tell you when the
            device is ready.
          </p>
          <ProfileForm me={me.data} onSaved={me.mutate} compact />
        </Section>
      </div>
    );
  }

  const optionsLoading = services.loading || brands.loading;
  const optionsError = services.error ?? brands.error;

  return (
    <>
    <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-6">
        <Section title="Your device">
          {optionsLoading && <LoadingBlock label="Loading brands and services…" className="min-h-24" />}
          {optionsError && (
            <ErrorState
              error={optionsError}
              retry={() => {
                services.reload();
                brands.reload();
              }}
            />
          )}
          {!optionsLoading && !optionsError && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Brand" htmlFor={id("brand")} required error={errors.brand}>
                <select
                  id={id("brand")}
                  className="field"
                  value={brand}
                  onChange={(e) => {
                    setBrand(e.target.value);
                    clearError("brand");
                  }}
                  aria-invalid={Boolean(errors.brand)}
                >
                  <option value="">Select a brand</option>
                  {(brands.data ?? []).filter((b) => b.slug !== "other").map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                  <option value={OTHER}>Other brand</option>
                </select>
                {brand === OTHER && (
                  <input
                    className="field mt-2"
                    placeholder="Type the brand name"
                    aria-label="Brand name"
                    maxLength={100}
                    value={brandName}
                    onChange={(e) => {
                      setBrandName(e.target.value);
                      clearError("brand");
                    }}
                  />
                )}
              </Field>
              <Field label="Model" htmlFor={id("model")} required error={errors.model} hint="As shown in Settings → About phone">
                <input
                  id={id("model")}
                  className="field"
                  maxLength={200}
                  value={model}
                  onChange={(e) => {
                    setModel(e.target.value);
                    clearError("model");
                  }}
                  aria-invalid={Boolean(errors.model)}
                />
              </Field>
              <Field label="Type of repair" htmlFor={id("service")} required error={errors.service} className="sm:col-span-2">
                <select
                  id={id("service")}
                  className="field"
                  value={serviceValue}
                  onChange={(e) => {
                    setService(e.target.value);
                    clearError("service");
                  }}
                  aria-invalid={Boolean(errors.service)}
                >
                  <option value="">Select a service</option>
                  {(services.data ?? []).map((s) => (
                    <option key={s.id} value={s.slug}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="What is the problem?"
                htmlFor={id("issue")}
                required
                error={errors.issue}
                hint="When it started, what you have already tried, and anything else the technician should know."
                className="sm:col-span-2"
              >
                <textarea
                  id={id("issue")}
                  className="field min-h-32"
                  maxLength={4000}
                  value={issue}
                  onChange={(e) => {
                    setIssue(e.target.value);
                    clearError("issue");
                  }}
                  aria-invalid={Boolean(errors.issue)}
                />
              </Field>
            </div>
          )}
        </Section>

        <Section title="Photos of the problem (optional)">
          <p className="mb-3 text-sm text-ink-300">
            Up to {MAX_PHOTOS} photos, JPEG / PNG / WebP, 5 MB each. Photos help the technician prepare before you arrive.
          </p>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photos.map((src, i) => (
              <li key={src} className="relative aspect-square overflow-hidden rounded-xl bg-ink-850">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={mediaUrl(src) ?? src} alt={`Attached photo ${i + 1}`} className="size-full object-cover" />
                <button
                  type="button"
                  onClick={() => setPhotos((prev) => prev.filter((p) => p !== src))}
                  className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-black/70 text-white hover:bg-black"
                  aria-label={`Remove photo ${i + 1}`}
                >
                  <X className="size-4" />
                </button>
              </li>
            ))}
            {photos.length < MAX_PHOTOS && (
              <li>
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  disabled={uploading}
                  className="grid aspect-square w-full place-items-center rounded-xl border border-dashed border-white/20 text-ink-300 transition-colors hover:border-gold-400/60 hover:text-gold-200 disabled:opacity-60"
                >
                  <span className="flex flex-col items-center gap-1.5 text-xs font-semibold">
                    {uploading ? <Spinner className="size-6" /> : <ImagePlus className="size-6" />}
                    {uploading ? "Uploading…" : "Add photos"}
                  </span>
                </button>
              </li>
            )}
          </ul>
          <input
            ref={fileInput}
            type="file"
            accept={PHOTO_TYPES.join(",")}
            multiple
            className="sr-only"
            tabIndex={-1}
            aria-label="Choose photos of the problem"
            onChange={onFiles}
          />
          {photoError && (
            <p className="mt-2 text-xs text-red-300" role="alert">
              {photoError}
            </p>
          )}
        </Section>

        <Section title="How and when">
          <fieldset>
            <legend className="label">How would you like to hand over the device?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${
                  mode === "store_visit" ? "border-gold-400/60 bg-gold-400/8" : "border-white/10 hover:border-white/25"
                }`}
              >
                <input
                  type="radio"
                  name={id("mode")}
                  className="mt-1 accent-[var(--color-gold-400)]"
                  checked={mode === "store_visit"}
                  onChange={() => setMode("store_visit")}
                />
                <span className="text-sm">
                  <span className="flex items-center gap-2 font-semibold text-white">
                    <StoreIcon className="size-4 text-gold-300" /> Visit the shop
                  </span>
                  <span className="mt-1 block text-ink-300">{addressLine}</span>
                </span>
              </label>
              {pickupOffered && (
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${
                    mode === "pickup_drop" ? "border-gold-400/60 bg-gold-400/8" : "border-white/10 hover:border-white/25"
                  }`}
                >
                  <input
                    type="radio"
                    name={id("mode")}
                    className="mt-1 accent-[var(--color-gold-400)]"
                    checked={mode === "pickup_drop"}
                    onChange={() => setMode("pickup_drop")}
                  />
                  <span className="text-sm">
                    <span className="flex items-center gap-2 font-semibold text-white">
                      <Truck className="size-4 text-gold-300" /> Pickup and drop-off
                    </span>
                    <span className="mt-1 block text-ink-300">The shop collects the device from your address and returns it.</span>
                  </span>
                </label>
              )}
            </div>
            {store.data && !pickupOffered && (
              <p className="mt-2 text-xs text-ink-400">Pickup and drop-off is not offered at the moment — please bring the device to the shop.</p>
            )}
          </fieldset>

          {mode === "pickup_drop" && pickupOffered && (
            <div className="mt-5">
              <p className="label">Pickup address</p>
              {addresses.loading && <LoadingBlock label="Loading your addresses…" className="min-h-20" />}
              {addresses.error && <ErrorState error={addresses.error} retry={addresses.reload} />}
              {addresses.data && (
                <div className="space-y-2">
                  {addresses.data.map((a) => (
                    <label
                      key={a.id}
                      className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition-colors ${
                        addressId === a.id ? "border-gold-400/60 bg-gold-400/8" : "border-white/10 hover:border-white/25"
                      }`}
                    >
                      <input
                        type="radio"
                        name={id("address")}
                        className="mt-1 accent-[var(--color-gold-400)]"
                        checked={addressId === a.id}
                        onChange={() => {
                          setAddressId(a.id);
                          clearError("address");
                        }}
                      />
                      <span className="min-w-0">
                        <span className="text-xs font-semibold uppercase tracking-wider text-gold-300">{a.label}</span>
                        <AddressBlock address={a} />
                      </span>
                    </label>
                  ))}
                  {!addresses.data.length && <p className="text-sm text-ink-300">You have no saved addresses yet.</p>}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAddingAddress(true)}>
                    <Plus className="size-4" /> Add a new address
                  </button>
                </div>
              )}
              {errors.address && (
                <p className="mt-1.5 text-xs text-red-300" role="alert">
                  {errors.address}
                </p>
              )}
            </div>
          )}

          <Field
            label="Preferred date (optional)"
            htmlFor={id("date")}
            error={errors.date}
            hint="The shop confirms the actual time with you by phone."
            className="mt-5 max-w-xs"
          >
            <input
              id={id("date")}
              type="date"
              className="field"
              min={today || undefined}
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                clearError("date");
              }}
              aria-invalid={Boolean(errors.date)}
            />
          </Field>
        </Section>
      </div>

      <aside className="space-y-4">
        <div className="card p-5 lg:sticky lg:top-[calc(var(--header-h)+1.5rem)]">
          <h2 className="font-display text-lg font-bold text-white">Before you book</h2>
          <ul className="mt-3 space-y-2.5 text-sm text-ink-300">
            <li>No payment is taken when you book. Charges depend on the model and the fault, so they are quoted after the technician checks the device.</li>
            <li>Nothing is repaired until you approve the estimate.</li>
            <li>Back up your data if the phone still switches on.</li>
          </ul>
          {me.data && (
            <p className="mt-4 rounded-xl border border-white/8 p-3 text-xs text-ink-300">
              The shop will contact <b className="text-white">{me.data.user.name}</b> on{" "}
              <b className="text-white">{me.data.profile?.phone ?? me.data.user.phone}</b>.{" "}
              <Link href="/account" className="font-semibold text-gold-300 hover:text-gold-200">
                Change
              </Link>
            </p>
          )}
          {formError && (
            <p className="mt-4 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200" role="alert">
              {formError}
            </p>
          )}
          {Object.values(errors).some(Boolean) && (
            <p className="mt-4 text-xs text-red-300" role="alert">
              Please fix the highlighted fields.
            </p>
          )}
          <button type="submit" className="btn btn-gold btn-lg mt-4 w-full" disabled={submitting || uploading || optionsLoading}>
            {submitting && <Spinner className="size-4 text-black" />} Book repair
          </button>
        </div>
      </aside>
    </form>

      {/* outside the booking form: the address form is a form of its own */}
      <Modal open={addingAddress} onClose={() => setAddingAddress(false)} title="Add a pickup address" wide>
        {addingAddress && (
          <AddressForm
            onCancel={() => setAddingAddress(false)}
            onSaved={(a) => {
              setAddingAddress(false);
              setAddressId(a.id);
              clearError("address");
              addresses.reload();
            }}
          />
        )}
      </Modal>
    </>
  );
}

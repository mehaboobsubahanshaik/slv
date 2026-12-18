"use client";

import { useId, useState, type FormEvent } from "react";
import { Field } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/States";
import { ApiError, api } from "@/lib/api";
import { cleanMobile, isIndianMobile } from "@/lib/format";
import { toast } from "@/lib/stores/toast";
import type { Address, AddressIn } from "@/lib/types";
import { useAuth } from "@/lib/useAuth";

const LABELS = ["Home", "Work", "Other"] as const;

type FieldKey = "recipient_name" | "phone" | "line1" | "city" | "state" | "pincode";
type Errors = Partial<Record<FieldKey, string>>;

/**
 * Create or edit a saved address. Only the postal details are collected —
 * the map position (and so the delivery distance) is worked out by the
 * server, never taken from the browser.
 */
export function AddressForm({
  initial,
  onSaved,
  onCancel,
}: {
  initial?: Address;
  onSaved: (a: Address) => void;
  onCancel?: () => void;
}) {
  const uid = useId();
  const { user } = useAuth();
  const [f, setF] = useState({
    label: initial?.label ?? "Home",
    recipient_name: initial?.recipient_name ?? user?.name ?? "",
    phone: initial?.phone ?? "",
    line1: initial?.line1 ?? "",
    line2: initial?.line2 ?? "",
    landmark: initial?.landmark ?? "",
    city: initial?.city ?? "Hyderabad",
    state: initial?.state ?? "Telangana",
    pincode: initial?.pincode ?? "",
    is_default: initial?.is_default ?? false,
  });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof typeof f>(key: K, value: (typeof f)[K]) => {
    setF((prev) => ({ ...prev, [key]: value }));
    if (key in errors) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const validate = (): Errors => {
    const e: Errors = {};
    if (f.recipient_name.trim().length < 2) e.recipient_name = "Enter the name of the person receiving the order.";
    if (!isIndianMobile(f.phone)) e.phone = "Enter a valid 10-digit mobile number.";
    if (f.line1.trim().length < 3) e.line1 = "Enter the house / flat number and street.";
    if (f.city.trim().length < 2) e.city = "Enter the city.";
    if (f.state.trim().length < 2) e.state = "Enter the state.";
    if (!/^[1-9]\d{5}$/.test(f.pincode.trim())) e.pincode = "Enter a valid 6-digit PIN code.";
    return e;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    ev.stopPropagation();
    const found = validate();
    setErrors(found);
    setFormError(null);
    if (Object.values(found).some(Boolean)) return;
    const body: AddressIn = {
      label: f.label.trim() || "Home",
      recipient_name: f.recipient_name.trim(),
      phone: cleanMobile(f.phone),
      line1: f.line1.trim(),
      line2: f.line2.trim() || null,
      landmark: f.landmark.trim() || null,
      city: f.city.trim(),
      state: f.state.trim(),
      pincode: f.pincode.trim(),
      is_default: f.is_default,
    };
    setSaving(true);
    try {
      const saved = initial
        ? await api<Address>(`/api/customers/addresses/${initial.id}`, { method: "PUT", body })
        : await api<Address>("/api/customers/addresses", { body });
      toast.success(initial ? "Address updated" : "Address saved");
      onSaved(saved);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not save this address. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const id = (name: string) => `${uid}-${name}`;

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <span className="label" id={id("label")}>
          Address type
        </span>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby={id("label")}>
          {LABELS.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={f.label === l}
              onClick={() => set("label", l)}
              className={`chip ${f.label === l ? "chip-active" : ""}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <Field label="Full name" htmlFor={id("name")} required error={errors.recipient_name}>
        <input
          id={id("name")}
          className="field"
          autoComplete="name"
          maxLength={200}
          value={f.recipient_name}
          onChange={(e) => set("recipient_name", e.target.value)}
          aria-invalid={Boolean(errors.recipient_name)}
        />
      </Field>
      <Field label="Mobile number" htmlFor={id("phone")} required error={errors.phone} hint="10-digit Indian mobile number">
        <input
          id={id("phone")}
          className="field"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={14}
          value={f.phone}
          onChange={(e) => set("phone", e.target.value)}
          aria-invalid={Boolean(errors.phone)}
        />
      </Field>

      <Field label="House / flat no., street" htmlFor={id("line1")} required error={errors.line1} className="sm:col-span-2">
        <input
          id={id("line1")}
          className="field"
          autoComplete="address-line1"
          maxLength={300}
          value={f.line1}
          onChange={(e) => set("line1", e.target.value)}
          aria-invalid={Boolean(errors.line1)}
        />
      </Field>
      <Field label="Area / colony" htmlFor={id("line2")}>
        <input
          id={id("line2")}
          className="field"
          autoComplete="address-line2"
          maxLength={300}
          value={f.line2}
          onChange={(e) => set("line2", e.target.value)}
        />
      </Field>
      <Field label="Landmark" htmlFor={id("landmark")}>
        <input
          id={id("landmark")}
          className="field"
          maxLength={200}
          value={f.landmark}
          onChange={(e) => set("landmark", e.target.value)}
        />
      </Field>

      <Field label="City" htmlFor={id("city")} required error={errors.city}>
        <input
          id={id("city")}
          className="field"
          autoComplete="address-level2"
          maxLength={100}
          value={f.city}
          onChange={(e) => set("city", e.target.value)}
          aria-invalid={Boolean(errors.city)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="State" htmlFor={id("state")} required error={errors.state}>
          <input
            id={id("state")}
            className="field"
            autoComplete="address-level1"
            maxLength={100}
            value={f.state}
            onChange={(e) => set("state", e.target.value)}
            aria-invalid={Boolean(errors.state)}
          />
        </Field>
        <Field label="PIN code" htmlFor={id("pincode")} required error={errors.pincode}>
          <input
            id={id("pincode")}
            className="field"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={6}
            value={f.pincode}
            onChange={(e) => set("pincode", e.target.value.replace(/\D/g, ""))}
            aria-invalid={Boolean(errors.pincode)}
          />
        </Field>
      </div>

      <label className="flex cursor-pointer items-center gap-3 text-sm text-ivory sm:col-span-2">
        <input
          type="checkbox"
          className="size-4 accent-[var(--color-gold-400)]"
          checked={f.is_default}
          disabled={Boolean(initial?.is_default)}
          onChange={(e) => set("is_default", e.target.checked)}
        />
        {initial?.is_default ? "This is your default address" : "Use as my default address"}
      </label>

      {formError && (
        <p className="rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200 sm:col-span-2" role="alert">
          {formError}
        </p>
      )}

      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="submit" className="btn btn-gold" disabled={saving}>
          {saving && <Spinner className="size-4 text-black" />}
          {initial ? "Save changes" : "Save address"}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

"use client";

import { useId, useState, type FormEvent } from "react";
import { Field } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/States";
import { ApiError, api } from "@/lib/api";
import { cleanMobile, isIndianMobile } from "@/lib/format";
import { toast } from "@/lib/stores/toast";
import type { Me } from "@/lib/types";

/**
 * Name, mobile number and contact preferences. A mobile number is required
 * before an order or a repair booking can be placed; marketing messages are
 * strictly opt-in.
 */
export function ProfileForm({ me, onSaved, compact }: { me: Me; onSaved: (me: Me) => void; compact?: boolean }) {
  const uid = useId();
  const [name, setName] = useState(me.user.name ?? "");
  const [phone, setPhone] = useState(me.profile?.phone ?? me.user.phone ?? "");
  const [altPhone, setAltPhone] = useState(me.profile?.alt_phone ?? "");
  const [consent, setConsent] = useState(Boolean(me.profile?.marketing_consent));
  const [errors, setErrors] = useState<{ name?: string; phone?: string; alt?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    ev.stopPropagation();
    const e: typeof errors = {};
    if (name.trim().length < 2) e.name = "Enter your name.";
    if (!isIndianMobile(phone)) e.phone = "Enter a valid 10-digit mobile number.";
    if (altPhone.trim() && !isIndianMobile(altPhone)) e.alt = "Enter a valid 10-digit mobile number, or leave this empty.";
    setErrors(e);
    setFormError(null);
    if (e.name || e.phone || e.alt) return;
    setSaving(true);
    try {
      const saved = await api<Me>("/api/customers/profile", {
        method: "PUT",
        body: {
          name: name.trim(),
          phone: cleanMobile(phone),
          alt_phone: altPhone.trim() ? cleanMobile(altPhone) : null,
          marketing_consent: consent,
        },
      });
      toast.success("Profile saved");
      onSaved(saved);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const id = (n: string) => `${uid}-${n}`;

  return (
    <form onSubmit={submit} noValidate className={`grid gap-4 ${compact ? "" : "sm:grid-cols-2"}`}>
      <Field label="Full name" htmlFor={id("name")} required error={errors.name}>
        <input
          id={id("name")}
          className="field"
          autoComplete="name"
          maxLength={200}
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={Boolean(errors.name)}
        />
      </Field>
      {!compact && (
        <Field label="Email (from your Google account)" htmlFor={id("email")} hint="Used to sign in. It cannot be changed here.">
          <input id={id("email")} className="field opacity-70" value={me.user.email} readOnly disabled />
        </Field>
      )}
      <Field
        label="Mobile number"
        htmlFor={id("phone")}
        required
        error={errors.phone}
        hint="The shop uses this number for order and repair updates."
      >
        <input
          id={id("phone")}
          className="field"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={14}
          placeholder="10-digit mobile number"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          aria-invalid={Boolean(errors.phone)}
        />
      </Field>
      {!compact && (
        <Field label="Alternate number" htmlFor={id("alt")} error={errors.alt} hint="Optional">
          <input
            id={id("alt")}
            className="field"
            type="tel"
            inputMode="numeric"
            maxLength={14}
            value={altPhone}
            onChange={(e) => setAltPhone(e.target.value)}
            aria-invalid={Boolean(errors.alt)}
          />
        </Field>
      )}

      <label className={`flex cursor-pointer items-start gap-3 text-sm text-ink-300 ${compact ? "" : "sm:col-span-2"}`}>
        <input
          type="checkbox"
          className="mt-0.5 size-4 shrink-0 accent-[var(--color-gold-400)]"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        <span>
          Send me offers and new-arrival updates from the shop. This is optional — order and repair updates are sent either
          way, and you can turn this off at any time.
        </span>
      </label>

      {formError && (
        <p className={`rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200 ${compact ? "" : "sm:col-span-2"}`} role="alert">
          {formError}
        </p>
      )}

      <div className={compact ? "" : "sm:col-span-2"}>
        <button type="submit" className="btn btn-gold" disabled={saving}>
          {saving && <Spinner className="size-4 text-black" />}
          {compact ? "Save and continue" : "Save profile"}
        </button>
      </div>
    </form>
  );
}

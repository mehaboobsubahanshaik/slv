"use client";

import { useState, type FormEvent } from "react";
import { MapPin, Plus, Trash2 } from "lucide-react";
import { Field } from "@/components/ui/Field";
import { Spinner, StatusBadge } from "@/components/ui/States";
import { api } from "@/lib/api";
import type { AdminSettings } from "@/lib/types";
import { invalidate } from "@/lib/useApi";
import { ConfirmDialog, Notice, Toggle, parseNumber, useAction } from "../shared";
import { Card, SaveBar, bool, numText, obj, str, useSave, type SectionProps } from "./helpers";

/* ---------------------------------------------------------------- delivery */
type SlabRow = { km: string; charge: string };

function deliveryForm(s: AdminSettings) {
  const d = obj(s.delivery);
  const beyond = obj(d.beyond_last_slab);
  const slabs: SlabRow[] = (Array.isArray(d.slabs) ? d.slabs : []).map((raw) => ({ km: numText(obj(raw).up_to_km), charge: numText(obj(raw).charge) }));
  return {
    enabled: bool(d.enabled, true),
    slabs: slabs.length ? slabs : [{ km: "", charge: "" }],
    mode: beyond.mode === "fixed" ? "fixed" : "manual",
    beyondCharge: numText(beyond.charge),
    note: str(d.note),
  };
}

export function DeliverySection({ settings, onSaved }: SectionProps) {
  const [f, setF] = useState(() => deliveryForm(settings));
  const [error, setError] = useState<string | null>(null);
  const { busy, save } = useSave(onSaved);
  const integrations = obj(settings.integrations);
  const set = <K extends keyof typeof f>(key: K, value: (typeof f)[K]) => setF((cur) => ({ ...cur, [key]: value }));
  const setSlab = (i: number, patch: Partial<SlabRow>) => set("slabs", f.slabs.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const rows = f.slabs.filter((s) => s.km.trim() || s.charge.trim());
    if (rows.length === 0) return setError("Add at least one distance slab.");
    const slabs: { up_to_km: number; charge: number }[] = [];
    for (const [i, row] of rows.entries()) {
      const km = parseNumber(row.km);
      const charge = parseNumber(row.charge);
      if (km === null || Number.isNaN(km) || km <= 0) return setError(`Slab ${i + 1}: enter the distance in km (more than 0).`);
      if (charge === null || Number.isNaN(charge) || charge < 0) return setError(`Slab ${i + 1}: enter the delivery charge (0 for free delivery).`);
      slabs.push({ up_to_km: km, charge });
    }
    slabs.sort((a, b) => a.up_to_km - b.up_to_km);
    if (slabs.some((s, i) => i > 0 && s.up_to_km === slabs[i - 1].up_to_km)) return setError("Two slabs have the same distance. Each slab must end at a different distance.");
    let beyondCharge: number | null = null;
    if (f.mode === "fixed") {
      beyondCharge = parseNumber(f.beyondCharge);
      if (beyondCharge === null || Number.isNaN(beyondCharge) || beyondCharge < 0) return setError("Enter the fixed charge for addresses beyond the last slab.");
    }
    setError(null);
    const saved = await save(
      { delivery: { enabled: f.enabled, slabs, beyond_last_slab: { mode: f.mode, charge: beyondCharge }, note: f.note.trim() || null } },
      "Delivery settings saved",
    );
    if (saved) setF(deliveryForm(saved));
  };

  const last = [...f.slabs].map((s) => parseNumber(s.km)).filter((n): n is number => n !== null && !Number.isNaN(n)).sort((a, b) => a - b).pop();

  return (
    <form onSubmit={submit} noValidate>
      <Card
        title="Home delivery"
        description="Delivery is charged by road distance from the shop to the customer’s address. Each slab sets the charge for addresses up to that distance."
      >
        {!bool(integrations.delivery_provider_ready) && (
          <div className="mb-4">
            <Notice tone="warn">No maps service is set up on the server, so distances cannot be calculated and customers cannot get a delivery quote yet.</Notice>
          </div>
        )}
        <Toggle checked={f.enabled} onChange={(v) => set("enabled", v)} label="Offer home delivery" hint="When off, customers can only choose store pickup." />

        <fieldset className="mt-5">
          <legend className="label">Distance slabs</legend>
          <div className="space-y-2">
            {f.slabs.map((s, i) => (
              <div key={i} className="flex flex-wrap items-end gap-2">
                <label className="min-w-0 flex-1 sm:max-w-44">
                  <span className="mb-1 block text-xs text-ink-400">Up to (km)</span>
                  <input className="field" inputMode="decimal" value={s.km} onChange={(e) => setSlab(i, { km: e.target.value })} aria-label={`Slab ${i + 1} distance in km`} />
                </label>
                <label className="min-w-0 flex-1 sm:max-w-44">
                  <span className="mb-1 block text-xs text-ink-400">Charge (₹)</span>
                  <input className="field" inputMode="decimal" value={s.charge} onChange={(e) => setSlab(i, { charge: e.target.value })} aria-label={`Slab ${i + 1} charge in rupees`} />
                </label>
                <button
                  type="button"
                  className="btn btn-ghost px-3"
                  aria-label={`Remove slab ${i + 1}`}
                  disabled={f.slabs.length === 1}
                  onClick={() => set("slabs", f.slabs.filter((_, j) => j !== i))}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => set("slabs", [...f.slabs, { km: "", charge: "" }])}>
            <Plus className="size-4" /> Add a slab
          </button>
        </fieldset>

        <fieldset className="mt-5">
          <legend className="label">Addresses farther than the last slab{last ? ` (over ${last} km)` : ""}</legend>
          <div className="space-y-2">
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/8 p-3">
              <input type="radio" name="beyond" className="mt-1 size-4 accent-[#e2b857]" checked={f.mode === "manual"} onChange={() => set("mode", "manual")} />
              <span className="text-sm">
                <span className="font-semibold text-white">The shop confirms each one</span>
                <span className="block text-xs text-ink-400">The order is placed without a delivery charge and the shop contacts the customer to agree it.</span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/8 p-3">
              <input type="radio" name="beyond" className="mt-1 size-4 accent-[#e2b857]" checked={f.mode === "fixed"} onChange={() => set("mode", "fixed")} />
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-semibold text-white">Charge a fixed amount</span>
                <span className="block text-xs text-ink-400">Every address beyond the last slab pays the same charge.</span>
                {f.mode === "fixed" && (
                  <input
                    className="field mt-2 max-w-44"
                    inputMode="decimal"
                    placeholder="Charge (₹)"
                    aria-label="Fixed charge beyond the last slab, in rupees"
                    value={f.beyondCharge}
                    onChange={(e) => set("beyondCharge", e.target.value)}
                  />
                )}
              </span>
            </label>
          </div>
        </fieldset>

        <Field label="Note shown to customers" htmlFor="dl-note" hint="Optional. For example delivery days or areas." className="mt-5">
          <textarea id="dl-note" className="field min-h-20" value={f.note} onChange={(e) => set("note", e.target.value)} />
        </Field>
        {error && (
          <div className="mt-3">
            <Notice tone="bad">{error}</Notice>
          </div>
        )}
        <SaveBar busy={busy} label="Save delivery settings" />
      </Card>
    </form>
  );
}

/* ----------------------------------------------------------- shop location */
function originForm(s: AdminSettings) {
  const o = obj(s.origin);
  return { address: str(o.address), lat: numText(o.lat), lng: numText(o.lng) };
}

export function OriginSection({ settings, onSaved }: SectionProps) {
  const origin = obj(settings.origin);
  const saved = originForm(settings);
  const [f, setF] = useState(saved);
  const [error, setError] = useState<string | null>(null);
  const [confirmFind, setConfirmFind] = useState(false);
  const { busy, save } = useSave(onSaved);
  const find = useAction();
  const hasSaved = saved.lat !== "" && saved.lng !== "";
  const verified = bool(origin.origin_verified);
  const providerReady = bool(obj(settings.integrations).delivery_provider_ready);
  const source = str(origin.source);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const lat = parseNumber(f.lat);
    const lng = parseNumber(f.lng);
    if (!f.address.trim()) return setError("Enter the address deliveries start from.");
    if ((lat === null) !== (lng === null)) return setError("Enter both latitude and longitude, or leave both empty.");
    if (lat !== null && lng !== null) {
      if (Number.isNaN(lat) || lat < -90 || lat > 90) return setError("Latitude must be a number between -90 and 90.");
      if (Number.isNaN(lng) || lng < -180 || lng > 180) return setError("Longitude must be a number between -180 and 180.");
    }
    setError(null);
    // Coordinates typed or confirmed here are recorded by the server as the shop's own (verified);
    // clearing them marks the location unverified until it is found again.
    const patch: Record<string, unknown> = { address: f.address.trim(), lat, lng, place_id: null, matched_query: null };
    if (lat === null) patch.source = null;
    const next = await save({ origin: patch }, lat === null ? "Coordinates cleared" : "Shop location saved and confirmed");
    if (next) setF(originForm(next));
  };

  const findFromAddress = async () => {
    setConfirmFind(false);
    if (!f.address.trim()) return setError("Enter the address first.");
    setError(null);
    const next = await find.run(async () => {
      // the lookup uses the address stored on the server, so store the typed one first
      if (f.address.trim() !== saved.address) await api<AdminSettings>("/api/admin/settings", { method: "PUT", body: { origin: { address: f.address.trim() } } });
      return api<AdminSettings>("/api/admin/settings/origin/geocode", { method: "POST" });
    }, "Location found — check it on the map, then save to confirm");
    if (next) {
      invalidate("/api/store");
      onSaved(next);
      setF(originForm(next));
    }
  };

  const lat = parseNumber(f.lat);
  const lng = parseNumber(f.lng);
  const mapHref = lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng) ? `https://www.google.com/maps?q=${lat},${lng}` : null;

  return (
    <form onSubmit={submit} noValidate>
      <Card
        title="Shop location for delivery"
        description="The exact point delivery distances are measured from. Wrong coordinates mean wrong delivery charges, so check the pin on a map before confirming."
      >
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <StatusBadge status={!hasSaved ? "inactive" : verified ? "active" : "pending"} label={!hasSaved ? "No coordinates saved" : verified ? "Confirmed by the shop" : "Not confirmed yet"} />
          {hasSaved && source && <span className="text-xs text-ink-400">Source: {source === "admin" ? "entered by an admin" : source}</span>}
        </div>
        {hasSaved && !verified && (
          <div className="mb-4">
            <Notice tone="warn">
              These coordinates were found automatically{str(origin.matched_query) ? ` by searching for “${str(origin.matched_query)}”` : ""} and have not been checked. Open
              them on the map; if the pin is on the shop, press “Save and confirm”. If not, correct the numbers first.
            </Notice>
          </div>
        )}
        <Field label="Address deliveries start from" htmlFor="or-address" required>
          <textarea id="or-address" className="field min-h-20" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
        </Field>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Latitude" htmlFor="or-lat" hint="For example from the shop’s pin in a maps app.">
            <input id="or-lat" className="field" inputMode="decimal" value={f.lat} onChange={(e) => setF({ ...f, lat: e.target.value })} />
          </Field>
          <Field label="Longitude" htmlFor="or-lng">
            <input id="or-lng" className="field" inputMode="decimal" value={f.lng} onChange={(e) => setF({ ...f, lng: e.target.value })} />
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={find.busy || busy || !providerReady}
            onClick={() => (hasSaved ? setConfirmFind(true) : findFromAddress())}
          >
            {find.busy ? <Spinner className="size-4" /> : <MapPin className="size-4" />} Find coordinates from the address
          </button>
          {mapHref && (
            <a className="btn btn-ghost btn-sm" href={mapHref} target="_blank" rel="noopener noreferrer">
              Check this pin on Google Maps
            </a>
          )}
        </div>
        {!providerReady && <p className="mt-2 text-xs text-ink-400">Finding coordinates automatically needs a maps service on the server. You can still type them in.</p>}
        {error && (
          <div className="mt-3">
            <Notice tone="bad">{error}</Notice>
          </div>
        )}
        <SaveBar busy={busy || find.busy} label={f.lat.trim() || f.lng.trim() ? "Save and confirm location" : "Save"} />
      </Card>
      <ConfirmDialog open={confirmFind} title="Replace the saved coordinates?" confirmLabel="Find and replace" busy={find.busy} onConfirm={findFromAddress} onClose={() => setConfirmFind(false)}>
        <p>
          The saved coordinates ({saved.lat}, {saved.lng}) will be replaced by whatever the maps service finds for this address, and marked “not confirmed” until you check
          and save them.
        </p>
        <p>Delivery charges are calculated from the new point straight away.</p>
      </ConfirmDialog>
    </form>
  );
}

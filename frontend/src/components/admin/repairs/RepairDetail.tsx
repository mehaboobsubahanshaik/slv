"use client";

import { useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import { Field } from "@/components/ui/Field";
import { Section } from "@/components/ui/Page";
import { ErrorState, LoadingBlock, StatusBadge } from "@/components/ui/States";
import { api, mediaUrl } from "@/lib/api";
import { dateOnly, dateTime, money } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { AdminHeader } from "../AdminShell";
import { AddressBlock, KeyValue, Notice, Toggle, blankToNull, parseNumber, useAction, type Body, type Schemas } from "../shared";
import { REPAIR_LABELS, REPAIR_STATUSES, REPAIR_TONE, serviceModeLabel } from "./constants";

type Repair = Schemas["RepairOut"];
type Update = Body<"AdminRepairUpdateIn">;
type Staff = Schemas["AdminUserOut"];

function usePut(repair: Repair, onSaved: (r: Repair) => void) {
  const { busy, run } = useAction();
  const put = async (body: Update, success: string) => {
    const updated = await run(() => api<Repair>(`/api/admin/repairs/${repair.ticket_number}`, { method: "PUT", body }), success);
    if (updated) onSaved(updated);
    return updated;
  };
  return { busy, put };
}

/* ----------------------------------------------------------- status + note */
function StatusForm({ repair, onSaved }: { repair: Repair; onSaved: (r: Repair) => void }) {
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const [visible, setVisible] = useState(true);
  const { busy, put } = usePut(repair, onSaved);
  const blocked = status === "repair_in_progress" && repair.estimate_amount != null && repair.estimate_approved !== true;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!status && !note.trim()) return;
    const body: Update = { note_visible_to_customer: visible };
    if (status) body.status = status;
    if (note.trim()) body.note = note.trim();
    const ok = await put(body, status ? `Status set to “${REPAIR_LABELS[status]}”` : "Note added");
    if (ok) {
      setStatus("");
      setNote("");
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Change status to" htmlFor="rp-status">
        <select id="rp-status" className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Keep “{REPAIR_LABELS[repair.status] ?? repair.status}”</option>
          {REPAIR_STATUSES.filter((s) => s !== repair.status).map((s) => (
            <option key={s} value={s}>
              {REPAIR_LABELS[s]}
            </option>
          ))}
        </select>
      </Field>
      {blocked && (
        <Notice tone="warn">The customer has not approved the estimate yet, so the repair cannot be started. Wait for their approval or share a new estimate.</Notice>
      )}
      <Field label="Update note" htmlFor="rp-note" hint="For example what was found or what happens next.">
        <textarea id="rp-note" className="field min-h-24" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
      </Field>
      <Toggle
        checked={visible}
        onChange={setVisible}
        label="Show this update to the customer"
        hint="Turn off to keep it as an internal staff note."
      />
      <button className="btn btn-gold" disabled={busy || blocked || (!status && !note.trim())}>
        Save update
      </button>
    </form>
  );
}

/* ------------------------------------------------------------- technician */
function TechnicianForm({ repair, onSaved }: { repair: Repair; onSaved: (r: Repair) => void }) {
  const staff = useApi<Staff[]>("/api/admin/technicians", { auth: true });
  const [choice, setChoice] = useState("");
  const [name, setName] = useState("");
  const { busy, put } = usePut(repair, onSaved);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!choice) return;
    if (choice === "other" && !name.trim()) return;
    const body: Update =
      choice === "none"
        ? { technician_id: null, technician_name: null }
        : choice === "other"
          ? { technician_id: null, technician_name: name.trim() }
          : { technician_id: Number(choice) };
    const ok = await put(body, choice === "none" ? "Technician removed" : "Technician assigned");
    if (ok) {
      setChoice("");
      setName("");
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm text-ink-300">
        Currently: <b className="text-white">{repair.technician_name ?? "Unassigned"}</b>
      </p>
      <Field label="Assign to" htmlFor="rp-tech" error={staff.error ? staff.error.message : null}>
        <select id="rp-tech" className="field" value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="">Choose…</option>
          {(staff.data ?? []).map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {t.designation ? ` — ${t.designation}` : ""}
              {t.is_technician ? " (technician)" : ""}
            </option>
          ))}
          <option value="other">Someone else (type a name)</option>
          <option value="none">Unassign</option>
        </select>
      </Field>
      {choice === "other" && (
        <Field label="Technician name" htmlFor="rp-tech-name" required>
          <input id="rp-tech-name" className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
        </Field>
      )}
      <button className="btn btn-outline" disabled={busy || !choice}>
        Save technician
      </button>
    </form>
  );
}

/* --------------------------------------------------------------- estimate */
function EstimateForm({ repair, onSaved }: { repair: Repair; onSaved: (r: Repair) => void }) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState(repair.estimate_note ?? "");
  const [error, setError] = useState<string | null>(null);
  const { busy, put } = usePut(repair, onSaved);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = parseNumber(amount);
    if (value === null || Number.isNaN(value) || value < 0) return setError("Enter the estimated charge in rupees.");
    setError(null);
    const ok = await put({ estimate_amount: value, estimate_note: blankToNull(note) }, "Estimate shared with the customer");
    if (ok) setAmount("");
  };

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-3">
        <KeyValue label="Current estimate">{repair.estimate_amount != null ? money(repair.estimate_amount) : "Not shared yet"}</KeyValue>
        <KeyValue label="Customer decision">
          {repair.estimate_amount == null ? (
            "—"
          ) : repair.estimate_approved === true ? (
            <span className="text-leaf-300">Approved</span>
          ) : repair.estimate_approved === false ? (
            <span className="text-red-300">Declined</span>
          ) : (
            <span className="text-gold-200">Waiting for the customer</span>
          )}
        </KeyValue>
        {repair.estimate_note && (
          <div className="col-span-2">
            <KeyValue label="Estimate note">{repair.estimate_note}</KeyValue>
          </div>
        )}
      </dl>
      <form onSubmit={submit} className="space-y-3 border-t border-white/8 pt-4">
        <p className="text-xs text-ink-300">
          Sharing an estimate notifies the customer and asks them to approve or decline it. A new estimate always needs a fresh decision, even if
          an earlier one was approved.
        </p>
        <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
          <Field label="Estimate (₹)" htmlFor="rp-est" required error={error}>
            <input id="rp-est" className="field" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="What it covers" htmlFor="rp-est-note">
            <input id="rp-est-note" className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="Parts, labour, anything not included" />
          </Field>
        </div>
        <button className="btn btn-gold" disabled={busy}>
          {repair.estimate_amount != null ? "Share revised estimate" : "Share estimate"}
        </button>
      </form>
    </div>
  );
}

/* -------------------------------------------------- diagnosis / completion */
function WorkForm({ repair, onSaved }: { repair: Repair; onSaved: (r: Repair) => void }) {
  const [diagnosis, setDiagnosis] = useState(repair.diagnosis ?? "");
  const [due, setDue] = useState(repair.estimated_completion ?? "");
  const [charge, setCharge] = useState(repair.final_charge != null ? String(repair.final_charge) : "");
  const [error, setError] = useState<string | null>(null);
  const { busy, put } = usePut(repair, onSaved);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const final = parseNumber(charge);
    if (final !== null && (Number.isNaN(final) || final < 0)) return setError("Final charge must be a number.");
    setError(null);
    const body: Update = { estimated_completion: due || null };
    if (diagnosis.trim()) body.diagnosis = diagnosis.trim();
    if (final !== null) body.final_charge = final;
    await put(body, "Repair details saved");
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Diagnosis" htmlFor="rp-diag" hint="What the technician found. Visible to the customer on their repair page.">
        <textarea id="rp-diag" className="field min-h-24" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} maxLength={4000} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Expected completion date" htmlFor="rp-due" hint="Clear the date to remove it.">
          <input id="rp-due" type="date" className="field" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        <Field label="Final charge (₹)" htmlFor="rp-final" hint="Enter once the work is finished." error={error}>
          <input id="rp-final" className="field" inputMode="decimal" value={charge} onChange={(e) => setCharge(e.target.value)} />
        </Field>
      </div>
      <button className="btn btn-outline" disabled={busy}>
        Save details
      </button>
    </form>
  );
}

/* ------------------------------------------------------------------- page */
export function RepairDetail() {
  const { key } = useParams<{ key: string }>();
  const { data: repair, error, loading, reload, mutate } = useApi<Repair>(`/api/admin/repairs/${key}`, { auth: true });

  if (error) return <ErrorState error={error} retry={reload} />;
  if (loading || !repair) return <LoadingBlock label="Loading repair…" />;
  const photos = repair.photos ?? [];
  const updates = [...(repair.updates ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <>
      <AdminHeader
        back={{ href: "/admin/repairs", label: "All repairs" }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            Repair {repair.ticket_number}
            <StatusBadge status={REPAIR_TONE[repair.status]} label={REPAIR_LABELS[repair.status] ?? repair.status} />
          </span>
        }
        description={`${repair.brand_name} ${repair.model} · booked ${dateTime(repair.created_at)}`}
      />
      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          <Section title="Booking">
            <dl className="grid gap-4 sm:grid-cols-2">
              <KeyValue label="Device">
                {repair.brand_name} {repair.model}
              </KeyValue>
              <KeyValue label="Service">{repair.service_category?.name ?? "Not specified"}</KeyValue>
              <KeyValue label="Service type">{serviceModeLabel(repair.service_mode)}</KeyValue>
              <KeyValue label="Preferred date">{dateOnly(repair.preferred_date)}</KeyValue>
              <div className="sm:col-span-2">
                <KeyValue label="Problem described by the customer">
                  <span className="whitespace-pre-wrap">{repair.issue_description}</span>
                </KeyValue>
              </div>
            </dl>
            {photos.length > 0 && (
              <div className="mt-4">
                <p className="label">Photos from the customer</p>
                <ul className="flex flex-wrap gap-2">
                  {photos.map((p) => {
                    const url = mediaUrl(p);
                    return url ? (
                      <li key={p}>
                        <a href={url} target="_blank" rel="noopener noreferrer" className="block size-24 overflow-hidden rounded-xl border border-white/10">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={url} alt="Device photo from the customer" className="size-full object-cover" loading="lazy" />
                        </a>
                      </li>
                    ) : null;
                  })}
                </ul>
              </div>
            )}
          </Section>

          <Section title="Status and updates">
            <StatusForm key={repair.status} repair={repair} onSaved={mutate} />
          </Section>
          <Section title="Estimate">
            <EstimateForm key={`${repair.estimate_amount}-${repair.estimate_note}`} repair={repair} onSaved={mutate} />
          </Section>
          <Section title="Diagnosis and completion">
            <WorkForm key={repair.updated_at} repair={repair} onSaved={mutate} />
          </Section>
        </div>

        <div className="space-y-5">
          <Section title="Customer">
            <dl className="space-y-3">
              <KeyValue label="Name">{repair.customer_name}</KeyValue>
              <KeyValue label="Mobile">
                <a href={`tel:${repair.customer_phone}`} className="text-gold-200 hover:underline">
                  {repair.customer_phone}
                </a>
              </KeyValue>
              {repair.service_mode === "pickup_drop" && (
                <KeyValue label="Pickup address">
                  <AddressBlock address={repair.address} />
                </KeyValue>
              )}
            </dl>
          </Section>
          <Section title="Technician">
            <TechnicianForm repair={repair} onSaved={mutate} />
          </Section>
          <Section title="History">
            {updates.length === 0 ? (
              <p className="text-sm text-ink-300">No updates yet.</p>
            ) : (
              <ol className="space-y-3">
                {updates.map((u) => (
                  <li key={u.id} className="flex gap-3 text-sm">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-leaf-400" />
                    <span className="min-w-0">
                      <span className="block font-semibold text-white">{REPAIR_LABELS[u.status] ?? u.status}</span>
                      {u.note && u.note !== REPAIR_LABELS[u.status] && <span className="block whitespace-pre-wrap text-ink-200">{u.note}</span>}
                      <span className="text-xs text-ink-400">{dateTime(u.created_at)}</span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}

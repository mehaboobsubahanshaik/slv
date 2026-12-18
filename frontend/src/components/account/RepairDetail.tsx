"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ClipboardX, IndianRupee } from "lucide-react";
import {
  AddressBlock,
  ProgressSteps,
  REPAIR_STATUS_LABEL,
  SERVICE_MODE_LABEL,
  StatusPill,
  UpdatesTimeline,
  repairSteps,
} from "@/components/support/status";
import { Modal } from "@/components/ui/Modal";
import { Section } from "@/components/ui/Page";
import { EmptyState, ErrorState, LoadingBlock, Spinner } from "@/components/ui/States";
import { ApiError, api, mediaUrl } from "@/lib/api";
import { dateOnly, dateTime, humanize, money } from "@/lib/format";
import { SITE, telHref } from "@/lib/site";
import { toast } from "@/lib/stores/toast";
import type { Repair } from "@/lib/types";
import { useApi } from "@/lib/useApi";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-ink-400">{label}</dt>
      <dd className="mt-0.5 text-sm text-ivory">{children}</dd>
    </div>
  );
}

export function RepairDetail() {
  const { key } = useParams<{ key: string }>();
  const { data: repair, error, loading, reload, mutate } = useApi<Repair>(`/api/repairs/${encodeURIComponent(key)}`, { auth: true });
  const [note, setNote] = useState("");
  const [responding, setResponding] = useState<"approve" | "decline" | null>(null);
  const [confirmDecline, setConfirmDecline] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const back = (
    <Link href="/account/repairs" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-gold-300 hover:text-gold-200">
      <ArrowLeft className="size-4" /> All repairs
    </Link>
  );

  if (loading) return <LoadingBlock label="Loading your repair…" />;
  if (error) {
    return (
      <>
        {back}
        {error.status === 404 ? (
          <EmptyState
            icon={ClipboardX}
            title="Repair not found"
            body="This repair ticket does not exist, or it belongs to a different account."
            action={
              <Link href="/account/repairs" className="btn btn-outline">
                Back to your repairs
              </Link>
            }
          />
        ) : (
          <ErrorState error={error} retry={reload} />
        )}
      </>
    );
  }
  if (!repair) return null;

  const progress = repairSteps(repair.status);

  const respond = async (approve: boolean) => {
    setResponding(approve ? "approve" : "decline");
    try {
      const updated = await api<Repair>(`/api/repairs/${repair.ticket_number}/estimate-response`, {
        body: { approve, note: note.trim() || null },
      });
      mutate(updated);
      setNote("");
      setConfirmDecline(false);
      toast.success(approve ? "Estimate approved — the repair can begin" : "Estimate declined");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not send your response.");
    } finally {
      setResponding(null);
    }
  };

  const cancel = async () => {
    setCancelling(true);
    try {
      const updated = await api<Repair>(`/api/repairs/${repair.ticket_number}/cancel`, { method: "POST" });
      mutate(updated);
      setCancelOpen(false);
      toast.success("Repair booking cancelled");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not cancel this booking.");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <>
      {back}
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow">Repair ticket</p>
          <h1 className="mt-1 break-all font-display text-2xl font-extrabold text-white sm:text-3xl">{repair.ticket_number}</h1>
          <p className="mt-1.5 text-sm text-ink-300">
            {repair.brand_name} {repair.model}
            {repair.service_category ? ` · ${repair.service_category.name}` : ""}
          </p>
          <div className="mt-3">
            <StatusPill status={repair.status} label={REPAIR_STATUS_LABEL[repair.status]} />
          </div>
        </div>
        {repair.can_cancel && (
          <button className="btn btn-danger" onClick={() => setCancelOpen(true)}>
            Cancel booking
          </button>
        )}
      </header>

      {repair.awaiting_customer_approval && repair.estimate_amount != null && (
        <section className="mb-6 rounded-2xl border border-gold-400/45 bg-gold-400/10 p-4 sm:p-6" aria-labelledby="estimate-title">
          <div className="flex items-start gap-3">
            <span className="hidden size-11 shrink-0 place-items-center rounded-xl bg-gold-400/20 text-gold-200 sm:grid">
              <IndianRupee className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="estimate-title" className="font-display text-lg font-bold text-white">
                The shop has shared an estimate
              </h2>
              <p className="mt-1 font-display text-3xl font-extrabold text-gold-200">{money(repair.estimate_amount)}</p>
              {repair.estimate_note && <p className="mt-2 whitespace-pre-line text-sm text-gold-100/90">{repair.estimate_note}</p>}
              <p className="mt-2 text-sm text-ink-300">
                Work starts only if you approve. If you decline, the device is kept ready for you to collect without the repair.
              </p>
              <label className="label mt-4" htmlFor="estimate-note">
                Message to the shop (optional)
              </label>
              <textarea
                id="estimate-note"
                className="field min-h-20"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <div className="mt-4 flex flex-wrap gap-2">
                <button className="btn btn-gold" onClick={() => respond(true)} disabled={responding !== null}>
                  {responding === "approve" && <Spinner className="size-4 text-black" />} Approve estimate
                </button>
                <button className="btn btn-ghost" onClick={() => setConfirmDecline(true)} disabled={responding !== null}>
                  Decline
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <Section title="Updates from the shop">
            <UpdatesTimeline updates={repair.updates} />
          </Section>

          <Section title="Booking details">
            <dl className="grid gap-4 sm:grid-cols-2">
              <Fact label="Device">
                {repair.brand_name} {repair.model}
              </Fact>
              <Fact label="Service">{repair.service_category?.name ?? "—"}</Fact>
              <Fact label="How">{SERVICE_MODE_LABEL[repair.service_mode] ?? humanize(repair.service_mode)}</Fact>
              <Fact label="Booked on">{dateTime(repair.created_at)}</Fact>
              {repair.preferred_date && <Fact label="Preferred date">{dateOnly(repair.preferred_date)}</Fact>}
              {repair.estimated_completion && <Fact label="Expected to be ready">{dateOnly(repair.estimated_completion)}</Fact>}
              {repair.technician_name && <Fact label="Technician">{repair.technician_name}</Fact>}
              <Fact label="Contact number">{repair.customer_phone}</Fact>
            </dl>
            <div className="mt-4 border-t border-white/8 pt-4">
              <p className="text-xs uppercase tracking-wider text-ink-400">Problem you described</p>
              <p className="mt-1 whitespace-pre-line text-sm text-ivory">{repair.issue_description}</p>
            </div>
            {repair.address && (
              <div className="mt-4 border-t border-white/8 pt-4">
                <p className="text-xs uppercase tracking-wider text-ink-400">Pickup address</p>
                <AddressBlock address={repair.address} className="mt-1" />
              </div>
            )}
            {repair.photos.length > 0 && (
              <div className="mt-4 border-t border-white/8 pt-4">
                <p className="text-xs uppercase tracking-wider text-ink-400">Photos you sent</p>
                <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {repair.photos.map((src, i) => {
                    const url = mediaUrl(src);
                    if (!url) return null;
                    return (
                      <li key={src}>
                        <a href={url} target="_blank" rel="noopener noreferrer" className="block aspect-square overflow-hidden rounded-xl bg-ink-850">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={url} alt={`Photo ${i + 1} of the device`} loading="lazy" className="size-full object-cover" />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </Section>

          {(repair.diagnosis || repair.estimate_amount != null || repair.final_charge != null) && (
            <Section title="Diagnosis and charges">
              <dl className="grid gap-4 sm:grid-cols-2">
                {repair.diagnosis && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs uppercase tracking-wider text-ink-400">Diagnosis</dt>
                    <dd className="mt-0.5 whitespace-pre-line text-sm text-ivory">{repair.diagnosis}</dd>
                  </div>
                )}
                {repair.estimate_amount != null && (
                  <Fact label="Estimate">
                    {money(repair.estimate_amount)}
                    {repair.estimate_approved === true && <span className="ml-2 text-xs font-semibold text-leaf-300">Approved by you</span>}
                    {repair.estimate_approved === false && <span className="ml-2 text-xs font-semibold text-red-300">Declined by you</span>}
                    {repair.estimate_approved == null && <span className="ml-2 text-xs font-semibold text-gold-200">Waiting for your answer</span>}
                  </Fact>
                )}
                {repair.final_charge != null && <Fact label="Final charge">{money(repair.final_charge)}</Fact>}
                {repair.estimate_note && !repair.awaiting_customer_approval && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs uppercase tracking-wider text-ink-400">Estimate note</dt>
                    <dd className="mt-0.5 whitespace-pre-line text-sm text-ivory">{repair.estimate_note}</dd>
                  </div>
                )}
              </dl>
              <p className="mt-4 text-xs text-ink-400">
                If the shop finds something new while repairing, it will tell you before the charge changes.
              </p>
            </Section>
          )}
        </div>

        <div className="space-y-6">
          <Section title="Progress">
            <ProgressSteps steps={progress.steps} current={progress.current} stopped={progress.stopped} />
          </Section>
          <p className="text-xs text-ink-400">
            Questions about this repair? Call the shop on{" "}
            <a className="text-gold-300 hover:text-gold-200" href={telHref(SITE.phones[0])}>
              {SITE.phones[0]}
            </a>{" "}
            and quote the ticket number.
          </p>
        </div>
      </div>

      <Modal open={confirmDecline} onClose={() => responding === null && setConfirmDecline(false)} title="Decline the estimate?">
        <p className="text-sm text-ink-300">
          The shop will not carry out the repair and will keep your device ready for you to collect. Your message, if you wrote
          one, is sent along.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button className="btn btn-danger" onClick={() => respond(false)} disabled={responding !== null}>
            {responding === "decline" && <Spinner className="size-4" />} Decline estimate
          </button>
          <button className="btn btn-ghost" onClick={() => setConfirmDecline(false)} disabled={responding !== null}>
            Go back
          </button>
        </div>
      </Modal>

      <Modal open={cancelOpen} onClose={() => !cancelling && setCancelOpen(false)} title="Cancel this repair booking?">
        <p className="text-sm text-ink-300">
          Ticket <b className="text-white">{repair.ticket_number}</b> will be cancelled. If the shop already has your device,
          please collect it. This cannot be undone.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button className="btn btn-danger" onClick={cancel} disabled={cancelling}>
            {cancelling && <Spinner className="size-4" />} Cancel booking
          </button>
          <button className="btn btn-ghost" onClick={() => setCancelOpen(false)} disabled={cancelling}>
            Keep booking
          </button>
        </div>
      </Modal>
    </>
  );
}

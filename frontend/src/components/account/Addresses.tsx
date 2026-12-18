"use client";

import { useState } from "react";
import { MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { AddressBlock } from "@/components/support/status";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/Page";
import { EmptyState, ErrorState, LoadingBlock, Spinner } from "@/components/ui/States";
import { ApiError, api } from "@/lib/api";
import { toast } from "@/lib/stores/toast";
import type { Address } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { AddressForm } from "./AddressForm";

const MAX_ADDRESSES = 10;

export function Addresses() {
  const { data, error, loading, reload } = useApi<Address[]>("/api/customers/addresses", { auth: true });
  const [editing, setEditing] = useState<Address | "new" | null>(null);
  const [removing, setRemoving] = useState<Address | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const makeDefault = async (a: Address) => {
    setBusy(a.id);
    try {
      await api<Address>(`/api/customers/addresses/${a.id}/default`, { method: "POST" });
      toast.success("Default address updated");
      reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update the default address.");
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(removing.id);
    try {
      await api(`/api/customers/addresses/${removing.id}`, { method: "DELETE" });
      toast.success("Address removed");
      setRemoving(null);
      reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not remove this address.");
    } finally {
      setBusy(null);
    }
  };

  const full = (data?.length ?? 0) >= MAX_ADDRESSES;

  return (
    <>
      <PageHeader
        eyebrow="My account"
        title="Saved addresses"
        description="Used for home delivery and for repair pickup when the shop offers it."
        actions={
          <button className="btn btn-gold" onClick={() => setEditing("new")} disabled={full || loading}>
            <Plus className="size-4" /> Add address
          </button>
        }
      />

      {loading && <LoadingBlock label="Loading your addresses…" />}
      {error && <ErrorState error={error} retry={reload} />}
      {data && !data.length && (
        <EmptyState
          icon={MapPin}
          title="No saved addresses yet"
          body="Add an address so checkout is quicker next time."
          action={
            <button className="btn btn-gold" onClick={() => setEditing("new")}>
              <Plus className="size-4" /> Add address
            </button>
          }
        />
      )}
      {data && data.length > 0 && (
        <>
          <ul className="grid gap-4 md:grid-cols-2">
            {data.map((a) => (
              <li key={a.id} className={`card flex flex-col p-4 sm:p-5 ${a.is_default ? "border-gold-400/45" : ""}`}>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="chip">{a.label}</span>
                  {a.is_default && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-gold-200">
                      <Star className="size-3.5" fill="currentColor" /> Default
                    </span>
                  )}
                </div>
                <AddressBlock address={a} className="flex-1" />
                <div className="mt-4 flex flex-wrap gap-2">
                  <button className="btn btn-ghost btn-sm" onClick={() => setEditing(a)}>
                    <Pencil className="size-3.5" /> Edit
                  </button>
                  {!a.is_default && (
                    <button className="btn btn-ghost btn-sm" onClick={() => makeDefault(a)} disabled={busy === a.id}>
                      {busy === a.id ? <Spinner className="size-3.5" /> : <Star className="size-3.5" />} Make default
                    </button>
                  )}
                  <button className="btn btn-danger btn-sm" onClick={() => setRemoving(a)}>
                    <Trash2 className="size-3.5" /> Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {full && <p className="mt-4 text-sm text-ink-300">You can save up to {MAX_ADDRESSES} addresses. Remove one to add another.</p>}
        </>
      )}

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add an address" : "Edit address"} wide>
        {editing !== null && (
          <AddressForm
            key={editing === "new" ? "new" : editing.id}
            initial={editing === "new" ? undefined : editing}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              reload();
            }}
          />
        )}
      </Modal>

      <Modal open={removing !== null} onClose={() => setRemoving(null)} title="Remove this address?">
        {removing && (
          <>
            <AddressBlock address={removing} />
            <p className="mt-3 text-sm text-ink-300">Orders already placed to this address are not affected.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button className="btn btn-danger" onClick={remove} disabled={busy === removing.id}>
                {busy === removing.id && <Spinner className="size-4" />} Remove address
              </button>
              <button className="btn btn-ghost" onClick={() => setRemoving(null)}>
                Keep it
              </button>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import { Pencil, Plus, Ticket } from "lucide-react";
import { DemoBadge } from "@/components/shop/Price";
import { Field } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, ErrorState, StatusBadge } from "@/components/ui/States";
import { api } from "@/lib/api";
import { dateTime, money } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { ConfirmDialog, Notice, Table, TableSkeleton, Td, Th, Toggle, fromLocalInput, parseNumber, toLocalInput, useAction, type Body, type Schemas } from "../shared";

type Coupon = Schemas["CouponOut"];

function CouponModal({ coupon, onClose, onSaved }: { coupon: Coupon | null; onClose: () => void; onSaved: () => void }) {
  const [code, setCode] = useState(coupon?.code ?? "");
  const [description, setDescription] = useState(coupon?.description ?? "");
  const [type, setType] = useState(coupon?.discount_type ?? "percent");
  const [value, setValue] = useState(coupon ? String(coupon.discount_value) : "");
  const [minOrder, setMinOrder] = useState(coupon ? String(coupon.min_order_amount) : "");
  const [maxDiscount, setMaxDiscount] = useState(coupon?.max_discount != null ? String(coupon.max_discount) : "");
  const [limit, setLimit] = useState(coupon?.usage_limit != null ? String(coupon.usage_limit) : "");
  const [starts, setStarts] = useState(toLocalInput(coupon?.starts_at));
  const [ends, setEnds] = useState(toLocalInput(coupon?.ends_at));
  const [active, setActive] = useState(coupon?.is_active ?? true);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    const v = parseNumber(value);
    const min = parseNumber(minOrder);
    const max = parseNumber(maxDiscount);
    const lim = parseNumber(limit);
    if (c.length < 2 || /\s/.test(c)) return setError("Enter a coupon code of at least 2 characters, without spaces.");
    if (v === null || Number.isNaN(v) || v <= 0) return setError("Enter the discount.");
    if (type === "percent" && v > 90) return setError("A percentage discount cannot be more than 90%.");
    if (min !== null && (Number.isNaN(min) || min < 0)) return setError("Minimum order must be a number.");
    if (max !== null && (Number.isNaN(max) || max <= 0)) return setError("Maximum discount must be more than zero, or left empty.");
    if (lim !== null && (Number.isNaN(lim) || lim < 1 || !Number.isInteger(lim))) return setError("Usage limit must be a whole number of 1 or more, or left empty.");
    const s = fromLocalInput(starts);
    const en = fromLocalInput(ends);
    if (s && en && en <= s) return setError("The end date must be after the start date.");
    setError(null);
    const body: Body<"CouponIn", "code" | "discount_type" | "discount_value"> = {
      code: c,
      description: description.trim() || null,
      discount_type: type,
      discount_value: v,
      min_order_amount: min ?? 0,
      max_discount: type === "percent" ? max : null,
      usage_limit: lim,
      starts_at: s,
      ends_at: en,
      is_active: active,
    };
    const saved = await run(
      () => (coupon ? api<Coupon>(`/api/admin/coupons/${coupon.id}`, { method: "PUT", body }) : api<Coupon>("/api/admin/coupons", { body })),
      coupon ? "Coupon updated" : "Coupon created",
    );
    if (saved) {
      onSaved();
      onClose();
    }
  };

  return (
    <Modal open onClose={onClose} title={coupon ? `Edit coupon ${coupon.code}` : "New coupon"} wide>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Code" htmlFor="cp-code" required hint="What the customer types at checkout.">
            <input id="cp-code" className="field uppercase" value={code} onChange={(e) => setCode(e.target.value)} maxLength={40} />
          </Field>
          <Field label="Description" htmlFor="cp-descr">
            <input id="cp-descr" className="field" value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field label="Discount type" htmlFor="cp-type">
            <select id="cp-type" className="field" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="percent">Percentage off</option>
              <option value="fixed">Fixed amount off (₹)</option>
            </select>
          </Field>
          <Field label={type === "percent" ? "Discount (%)" : "Discount (₹)"} htmlFor="cp-value" required>
            <input id="cp-value" className="field" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
          </Field>
          <Field label="Minimum order (₹)" htmlFor="cp-min" hint="Leave empty for no minimum.">
            <input id="cp-min" className="field" inputMode="decimal" value={minOrder} onChange={(e) => setMinOrder(e.target.value)} />
          </Field>
          {type === "percent" && (
            <Field label="Maximum discount (₹)" htmlFor="cp-max" hint="Leave empty for no cap.">
              <input id="cp-max" className="field" inputMode="decimal" value={maxDiscount} onChange={(e) => setMaxDiscount(e.target.value)} />
            </Field>
          )}
          <Field label="Total uses allowed" htmlFor="cp-limit" hint="Leave empty for unlimited.">
            <input id="cp-limit" className="field" inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} />
          </Field>
          <Field label="Starts" htmlFor="cp-start" hint="Optional.">
            <input id="cp-start" type="datetime-local" className="field" value={starts} onChange={(e) => setStarts(e.target.value)} />
          </Field>
          <Field label="Ends" htmlFor="cp-end" hint="Optional.">
            <input id="cp-end" type="datetime-local" className="field" value={ends} onChange={(e) => setEnds(e.target.value)} />
          </Field>
        </div>
        <Toggle checked={active} onChange={setActive} label="Active" hint="Inactive coupons are refused at checkout." />
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-gold" disabled={busy}>
            {coupon ? "Save coupon" : "Create coupon"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function CouponsPanel() {
  const { data, error, loading, reload } = useApi<Coupon[]>("/api/admin/coupons", { auth: true });
  const [editing, setEditing] = useState<Coupon | "new" | null>(null);
  const [removing, setRemoving] = useState<Coupon | null>(null);
  const { busy, run } = useAction();

  const deactivate = async () => {
    if (!removing) return;
    const ok = await run(() => api<Schemas["Message"]>(`/api/admin/coupons/${removing.id}`, { method: "DELETE" }), "Coupon deactivated");
    setRemoving(null);
    if (ok) reload();
  };

  return (
    <div>
      <div className="mb-4 flex justify-end">
        <button className="btn btn-gold" onClick={() => setEditing("new")}>
          <Plus className="size-4" /> New coupon
        </button>
      </div>
      {error ? (
        <ErrorState error={error} retry={reload} />
      ) : loading || !data ? (
        <TableSkeleton />
      ) : data.length === 0 ? (
        <EmptyState icon={Ticket} title="No coupons yet" body="Create a code customers can enter at checkout for a discount." />
      ) : (
        <Table minWidth={820}>
          <thead>
            <tr>
              <Th>Code</Th>
              <Th>Discount</Th>
              <Th>Conditions</Th>
              <Th>Used</Th>
              <Th>Valid</Th>
              <Th>State</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {data.map((c) => (
              <tr key={c.id} className={c.is_active ? "" : "opacity-60"}>
                <Td>
                  <span className="flex items-center gap-2 font-semibold text-white">
                    {c.code} {c.is_demo && <DemoBadge />}
                  </span>
                  {c.description && <span className="block max-w-56 truncate text-xs text-ink-400">{c.description}</span>}
                </Td>
                <Td className="whitespace-nowrap">{c.discount_type === "percent" ? `${c.discount_value}%` : money(c.discount_value)}</Td>
                <Td className="text-xs text-ink-300">
                  {c.min_order_amount > 0 ? `Orders from ${money(c.min_order_amount)}` : "No minimum"}
                  {c.max_discount != null && <span className="block">Up to {money(c.max_discount)} off</span>}
                </Td>
                <Td className="whitespace-nowrap">
                  {c.used_count}
                  {c.usage_limit != null ? ` / ${c.usage_limit}` : ""}
                </Td>
                <Td className="text-xs text-ink-300">
                  {c.starts_at || c.ends_at ? (
                    <>
                      {c.starts_at && <span className="block">from {dateTime(c.starts_at)}</span>}
                      {c.ends_at && <span className="block">until {dateTime(c.ends_at)}</span>}
                    </>
                  ) : (
                    "Always"
                  )}
                </Td>
                <Td>
                  <StatusBadge status={c.is_active ? "active" : "inactive"} />
                </Td>
                <Td className="text-right">
                  <span className="inline-flex gap-1.5">
                    <button className="btn btn-ghost btn-sm" onClick={() => setEditing(c)}>
                      <Pencil className="size-4" /> Edit
                    </button>
                    {c.is_active && (
                      <button className="btn btn-danger btn-sm" onClick={() => setRemoving(c)}>
                        Deactivate
                      </button>
                    )}
                  </span>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {editing && <CouponModal key={editing === "new" ? "new" : editing.id} coupon={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={reload} />}
      <ConfirmDialog open={Boolean(removing)} title={`Deactivate coupon ${removing?.code ?? ""}?`} confirmLabel="Deactivate" danger busy={busy} onConfirm={deactivate} onClose={() => setRemoving(null)}>
        <p>Customers will no longer be able to use this code. Orders that already used it are not changed. You can switch it back on with “Edit”.</p>
      </ConfirmDialog>
    </div>
  );
}

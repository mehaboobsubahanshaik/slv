"use client";

import { useState, type FormEvent } from "react";
import { ShieldCheck, Users } from "lucide-react";
import { Field } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, ErrorState, Pagination, StatusBadge } from "@/components/ui/States";
import { api } from "@/lib/api";
import { dateOnly, dateTime } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { useAuth } from "@/lib/useAuth";
import { AdminHeader } from "../AdminShell";
import { AdminOnly, ChipTabs, Notice, SearchBox, Table, TableSkeleton, Td, Th, Toggle, useAction, type Body, type Schemas } from "../shared";

type User = Schemas["AdminUserOut"];
type UserPage = Schemas["Page_AdminUserOut_"];

/* -------------------------------------------------------------- customers */
export function CustomersPage() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<UserPage>("/api/admin/customers", { auth: true, query: { q, page, page_size: 25 } });

  return (
    <>
      <AdminHeader title="Customers" description="People who have signed in to the shop with Google." />
      <div className="mb-4 max-w-md">
        <SearchBox
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="Name, email or mobile number"
        />
      </div>
      {error ? (
        <ErrorState error={error} retry={reload} />
      ) : loading || !data ? (
        <TableSkeleton />
      ) : data.items.length === 0 ? (
        <EmptyState icon={Users} title={q ? "No customers match this search" : "No customers yet"} body="Customers appear here after their first sign-in." />
      ) : (
        <>
          <Table minWidth={720}>
            <thead>
              <tr>
                <Th>Customer</Th>
                <Th>Mobile</Th>
                <Th className="text-right">Orders</Th>
                <Th>Joined</Th>
                <Th>Last sign-in</Th>
                <Th>Account</Th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((u) => (
                <tr key={u.id}>
                  <Td>
                    <span className="font-semibold text-white">{u.name}</span>
                    <span className="block text-xs text-ink-400">{u.email}</span>
                  </Td>
                  <Td>
                    {u.phone ? (
                      <a href={`tel:${u.phone}`} className="text-gold-200 hover:underline">
                        {u.phone}
                      </a>
                    ) : (
                      <span className="text-ink-400">Not added</span>
                    )}
                  </Td>
                  <Td className="text-right">{u.orders_count ?? 0}</Td>
                  <Td className="whitespace-nowrap text-ink-200">{dateOnly(u.created_at)}</Td>
                  <Td className="whitespace-nowrap text-xs text-ink-300">{dateTime(u.last_login_at)}</Td>
                  <Td>
                    <StatusBadge status={u.is_active ? "active" : "inactive"} label={u.is_active ? "Active" : "Blocked"} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="mt-3 text-xs text-ink-400">
            {data.total} customer{data.total === 1 ? "" : "s"}
          </p>
          <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
        </>
      )}
    </>
  );
}

/* ----------------------------------------------------------- staff & roles */
const ROLE_TABS = [
  { value: "team", label: "Shop team" },
  { value: "admin", label: "Admins" },
  { value: "staff", label: "Staff" },
  { value: "customer", label: "Customers" },
  { value: "", label: "Everyone" },
] as const;

const ROLE_HELP: Record<string, string> = {
  customer: "Can shop and book repairs. No access to this admin area.",
  staff: "Can manage orders, repairs, reviews and enquiries, and view products and customers.",
  admin: "Full access: products, prices, stock, offers, the device catalogue, settings and other people’s access.",
};

function AccessModal({ user, isSelf, onClose, onSaved }: { user: User; isSelf: boolean; onClose: () => void; onSaved: () => void }) {
  const [role, setRole] = useState(user.role);
  const [designation, setDesignation] = useState(user.designation ?? "");
  const [technician, setTechnician] = useState(user.is_technician ?? false);
  const [active, setActive] = useState(user.is_active);
  const [sure, setSure] = useState(false);
  const { busy, run } = useAction();
  const team = role === "staff" || role === "admin";
  const sensitive = (role === "admin" && user.role !== "admin") || (!active && user.is_active) || (role === "customer" && user.role !== "customer");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (sensitive && !sure) return;
    const body: Body<"RoleUpdateIn", "role"> = {
      role,
      designation: team ? designation.trim() || null : null,
      is_technician: team ? technician : false,
      is_active: active,
    };
    const saved = await run(() => api<User>(`/api/admin/users/${user.id}/role`, { method: "PUT", body }), `Access updated for ${user.name}`);
    if (saved) {
      onSaved();
      onClose();
    }
  };

  return (
    <Modal open onClose={onClose} title={`Access for ${user.name}`}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-ink-300">{user.email}</p>
        {isSelf && <Notice tone="warn">This is your own account. You cannot remove your own admin access or block yourself.</Notice>}
        <Field label="Role" htmlFor="ac-role" hint={ROLE_HELP[role]}>
          <select id="ac-role" className="field" value={role} onChange={(e) => (setRole(e.target.value), setSure(false))} disabled={isSelf}>
            <option value="customer">Customer</option>
            <option value="staff">Staff</option>
            <option value="admin">Admin</option>
          </select>
        </Field>
        {team && (
          <>
            <Field label="Designation" htmlFor="ac-desig" hint="Optional, e.g. Technician or Sales.">
              <input id="ac-desig" className="field" value={designation} onChange={(e) => setDesignation(e.target.value)} maxLength={100} />
            </Field>
            <Toggle checked={technician} onChange={setTechnician} label="Repair technician" hint="Marked as a technician when assigning repairs." />
          </>
        )}
        <Toggle
          checked={active}
          onChange={(v) => (setActive(v), setSure(false))}
          label="Account active"
          hint="Switch off to block this person from signing in."
          disabled={isSelf}
        />
        {sensitive && (
          <Notice tone="warn">
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" className="mt-1 size-4 accent-[#e2b857]" checked={sure} onChange={(e) => setSure(e.target.checked)} />
              <span>
                {role === "admin" && user.role !== "admin" && "I understand this gives full control of the shop, including prices, settings and other people’s access. "}
                {role === "customer" && user.role !== "customer" && "I understand this removes all admin access for this person. "}
                {!active && user.is_active && "I understand this person will no longer be able to sign in."}
              </span>
            </label>
          </Notice>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-gold" disabled={busy || (sensitive && !sure)}>
            Save access
          </button>
        </div>
      </form>
    </Modal>
  );
}

function UsersInner() {
  const { user: me } = useAuth();
  const [tab, setTab] = useState<(typeof ROLE_TABS)[number]["value"]>("team");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<User | null>(null);
  // "Shop team" = admins + staff; the API filters one role at a time, so it is merged from two requests
  const single = useApi<UserPage>(tab === "team" ? null : "/api/admin/users", { auth: true, query: { role: tab, q, page, page_size: 25 } });
  const admins = useApi<UserPage>(tab === "team" ? "/api/admin/users" : null, { auth: true, query: { role: "admin", q, page_size: 100 } });
  const staff = useApi<UserPage>(tab === "team" ? "/api/admin/users" : null, { auth: true, query: { role: "staff", q, page_size: 100 } });

  const team = tab === "team";
  const error = team ? admins.error ?? staff.error : single.error;
  const loading = team ? admins.loading || staff.loading : single.loading;
  const items = team ? [...(admins.data?.items ?? []), ...(staff.data?.items ?? [])] : single.data?.items ?? [];
  const reload = () => {
    single.reload();
    admins.reload();
    staff.reload();
  };

  return (
    <>
      <AdminHeader
        title="Staff & roles"
        description="Who can use this admin area. People sign in with Google first; find them here and give them a staff or admin role."
      />
      <div className="mb-4 space-y-3">
        <ChipTabs
          options={ROLE_TABS}
          value={tab}
          onChange={(v) => {
            setTab(v);
            setPage(1);
          }}
          label="Role"
        />
        <div className="max-w-md">
          <SearchBox
            value={q}
            onChange={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder="Name, email or mobile number"
          />
        </div>
      </div>
      {error ? (
        <ErrorState error={error} retry={reload} />
      ) : loading ? (
        <TableSkeleton />
      ) : items.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="Nobody matches" body="To add a team member, ask them to sign in to the website once, then search for them under “Everyone”." />
      ) : (
        <>
          <Table minWidth={720}>
            <thead>
              <tr>
                <Th>Person</Th>
                <Th>Role</Th>
                <Th>Mobile</Th>
                <Th>Last sign-in</Th>
                <Th>Account</Th>
                <Th className="text-right">Access</Th>
              </tr>
            </thead>
            <tbody>
              {items.map((u) => (
                <tr key={u.id}>
                  <Td>
                    <span className="font-semibold text-white">{u.name}</span>
                    <span className="block text-xs text-ink-400">{u.email}</span>
                  </Td>
                  <Td>
                    <StatusBadge status={u.role === "admin" ? "approved" : u.role === "staff" ? "processing" : "idle"} label={u.role} />
                    {(u.designation || u.is_technician) && (
                      <span className="mt-0.5 block text-xs text-ink-400">{[u.designation, u.is_technician ? "Technician" : null].filter(Boolean).join(" · ")}</span>
                    )}
                  </Td>
                  <Td className="text-ink-200">{u.phone ?? "—"}</Td>
                  <Td className="whitespace-nowrap text-xs text-ink-300">{dateTime(u.last_login_at)}</Td>
                  <Td>
                    <StatusBadge status={u.is_active ? "active" : "inactive"} label={u.is_active ? "Active" : "Blocked"} />
                  </Td>
                  <Td className="text-right">
                    <button className="btn btn-ghost btn-sm" onClick={() => setEditing(u)}>
                      Change
                    </button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          {!team && single.data && <Pagination page={single.data.page} pageSize={single.data.page_size} total={single.data.total} onPage={setPage} />}
          {team && ((admins.data?.total ?? 0) > 100 || (staff.data?.total ?? 0) > 100) && (
            <p className="mt-3 text-xs text-ink-400">Showing the first 100 of each role. Use the “Admins” or “Staff” tab, or search, to see the rest.</p>
          )}
        </>
      )}
      {editing && <AccessModal key={editing.id} user={editing} isSelf={Boolean(me?.email) && me?.email === editing.email} onClose={() => setEditing(null)} onSaved={reload} />}
    </>
  );
}

export function UsersPage() {
  return (
    <AdminOnly>
      <UsersInner />
    </AdminOnly>
  );
}

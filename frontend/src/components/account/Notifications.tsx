"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { PageHeader } from "@/components/ui/Page";
import { EmptyState, ErrorState, LoadingBlock, Spinner } from "@/components/ui/States";
import { ApiError, api } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { toast } from "@/lib/stores/toast";
import type { NotificationList } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Item = NotificationList["items"][number];

/** Where a notification points to, from the references the shop attached to it. */
function linkFor(n: Item): { href: string; label: string } | null {
  const order = n.data?.order_number;
  const ticket = n.data?.ticket_number;
  if (n.audience === "admin") return { href: "/admin", label: "Open admin" };
  if (typeof order === "string" && order) return { href: `/account/orders/${order}`, label: "View order" };
  if (typeof ticket === "string" && ticket) return { href: `/account/repairs/${ticket}`, label: "View repair" };
  return null;
}

export function Notifications() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const { data, error, loading, reload, mutate } = useApi<NotificationList>("/api/notifications", {
    auth: true,
    query: { limit: 60, unread_only: unreadOnly },
  });
  const [busy, setBusy] = useState<number | "all" | null>(null);

  const markRead = async (n: Item) => {
    if (n.is_read || !data) return;
    setBusy(n.id);
    try {
      await api(`/api/notifications/${n.id}/read`, { method: "POST" });
      mutate({
        items: unreadOnly ? data.items.filter((i) => i.id !== n.id) : data.items.map((i) => (i.id === n.id ? { ...i, is_read: true } : i)),
        unread: Math.max(0, data.unread - 1),
      });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update this notification.");
    } finally {
      setBusy(null);
    }
  };

  const markAll = async () => {
    setBusy("all");
    try {
      await api("/api/notifications/read-all", { method: "POST" });
      toast.success("All notifications marked as read");
      reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update your notifications.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="My account"
        title="Notifications"
        description="Order, payment and repair updates from the shop."
        actions={
          <button className="btn btn-outline" onClick={markAll} disabled={busy !== null || !data?.unread}>
            {busy === "all" ? <Spinner className="size-4" /> : <CheckCheck className="size-4" />} Mark all as read
          </button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filter notifications">
        <button className={`chip ${!unreadOnly ? "chip-active" : ""}`} aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>
          All
        </button>
        <button className={`chip ${unreadOnly ? "chip-active" : ""}`} aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>
          Unread{data ? ` (${data.unread})` : ""}
        </button>
      </div>

      {loading && <LoadingBlock label="Loading notifications…" />}
      {error && <ErrorState error={error} retry={reload} />}
      {data && !data.items.length && (
        <EmptyState
          icon={Bell}
          title={unreadOnly ? "You are all caught up" : "No notifications yet"}
          body={unreadOnly ? "There are no unread notifications." : "Updates about your orders and repairs will appear here."}
        />
      )}
      {data && data.items.length > 0 && (
        <ul className="space-y-3">
          {data.items.map((n) => {
            const link = linkFor(n);
            return (
              <li key={n.id} className={`card p-4 ${n.is_read ? "" : "border-gold-400/40"}`}>
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-1.5 size-2.5 shrink-0 rounded-full ${n.is_read ? "bg-ink-500" : "bg-gold-300"}`}
                    aria-label={n.is_read ? "Read" : "Unread"}
                    role="img"
                  />
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm ${n.is_read ? "font-medium text-ivory" : "font-semibold text-white"}`}>
                      {n.title}
                      {n.audience === "admin" && <span className="ml-2 text-xs font-semibold text-leaf-300">Shop alert</span>}
                    </p>
                    {n.body && <p className="mt-1 whitespace-pre-line text-sm text-ink-300">{n.body}</p>}
                    <p className="mt-1.5 text-xs text-ink-400">{dateTime(n.created_at)}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {link && (
                        <Link href={link.href} className="btn btn-ghost btn-sm" onClick={() => void markRead(n)}>
                          {link.label}
                        </Link>
                      )}
                      {!n.is_read && (
                        <button className="btn btn-ghost btn-sm" onClick={() => markRead(n)} disabled={busy === n.id}>
                          {busy === n.id && <Spinner className="size-3.5" />} Mark as read
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

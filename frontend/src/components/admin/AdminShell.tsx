"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgePercent,
  LayoutDashboard,
  MessageSquare,
  Package,
  Radar,
  ScrollText,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Star,
  Tags,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { RequireAuth } from "@/components/ui/RequireAuth";
import { useAuth } from "@/lib/useAuth";

type NavItem = { href: string; label: string; icon: LucideIcon; exact?: boolean; adminOnly?: boolean };

const NAV: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/orders", label: "Orders", icon: ShoppingBag },
  { href: "/admin/repairs", label: "Repairs", icon: Wrench },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/catalogue", label: "Device catalogue", icon: Radar, adminOnly: true },
  { href: "/admin/offers", label: "Offers", icon: BadgePercent, adminOnly: true },
  { href: "/admin/reviews", label: "Reviews", icon: Star },
  { href: "/admin/enquiries", label: "Enquiries", icon: MessageSquare },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/setup", label: "Brands & categories", icon: Tags, adminOnly: true },
  { href: "/admin/users", label: "Staff & roles", icon: ShieldCheck, adminOnly: true },
  { href: "/admin/settings", label: "Settings", icon: Settings, adminOnly: true },
  { href: "/admin/audit-logs", label: "Audit log", icon: ScrollText, adminOnly: true },
];

/** Admin frame: sidebar on desktop, scrollable tab bar on phones and tablets. */
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { isAdmin, isStaff, signedIn, user } = useAuth();
  const items = NAV.filter((n) => isAdmin || !n.adminOnly);
  const active = (n: NavItem) => (n.exact ? pathname === n.href : pathname === n.href || pathname.startsWith(`${n.href}/`));
  const showNav = signedIn && isStaff;

  return (
    <div className="min-h-svh pt-[var(--header-h)]">
      <div className="mx-auto flex w-full max-w-[1560px]">
        {showNav && (
          <aside className="sticky top-[var(--header-h)] hidden h-[calc(100svh-var(--header-h))] w-60 shrink-0 overflow-y-auto border-r border-white/8 px-3 py-5 lg:block">
            <p className="eyebrow px-3">Shop admin</p>
            <p className="mt-1 truncate px-3 text-xs text-ink-400">
              {user?.name ?? "Signed in"} · {isAdmin ? "Admin" : "Staff"}
            </p>
            <nav className="mt-4 space-y-0.5" aria-label="Admin sections">
              {items.map((n) => {
                const on = active(n);
                return (
                  <Link
                    key={n.href}
                    href={n.href}
                    aria-current={on ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      on ? "bg-gold-400/14 text-gold-200" : "text-ivory/80 hover:bg-white/6 hover:text-white"
                    }`}
                  >
                    <n.icon className="size-[1.1rem] shrink-0" />
                    {n.label}
                  </Link>
                );
              })}
            </nav>
          </aside>
        )}
        <div className="min-w-0 flex-1">
          {showNav && (
            <nav
              className="glass no-scrollbar sticky top-[var(--header-h)] z-30 flex gap-1 overflow-x-auto border-x-0 border-t-0 px-2 py-2 lg:hidden"
              aria-label="Admin sections"
            >
              {items.map((n) => {
                const on = active(n);
                return (
                  <Link
                    key={n.href}
                    href={n.href}
                    aria-current={on ? "page" : undefined}
                    className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-colors ${
                      on ? "bg-gold-400/18 text-gold-200" : "text-ivory/75 hover:bg-white/8"
                    }`}
                  >
                    <n.icon className="size-4" />
                    {n.label}
                  </Link>
                );
              })}
            </nav>
          )}
          <div className="px-3 pb-16 pt-5 sm:px-6 lg:px-8 lg:pt-8">
            <RequireAuth role="staff">{children}</RequireAuth>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Page heading used inside the admin frame. */
export function AdminHeader({
  title,
  description,
  actions,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="mb-1.5 inline-block text-xs font-semibold uppercase tracking-widest text-gold-300 hover:text-gold-200">
            ← {back.label}
          </Link>
        )}
        <h1 className="font-display text-xl font-extrabold leading-tight text-white sm:text-2xl lg:text-3xl">{title}</h1>
        {description && <p className="mt-1.5 max-w-3xl text-sm text-ink-300">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { Bell, LayoutDashboard, LogOut, MapPin, Package, ShieldCheck, UserRound, Wrench, type LucideIcon } from "lucide-react";
import { RequireAuth } from "@/components/ui/RequireAuth";
import { useAuth } from "@/lib/useAuth";

const LINKS: { href: string; label: string; icon: LucideIcon; exact?: boolean }[] = [
  { href: "/account", label: "Overview", icon: UserRound, exact: true },
  { href: "/account/orders", label: "Orders", icon: Package },
  { href: "/account/repairs", label: "Repairs", icon: Wrench },
  { href: "/account/addresses", label: "Addresses", icon: MapPin },
  { href: "/account/notifications", label: "Notifications", icon: Bell },
];

function AccountNav() {
  const pathname = usePathname();
  const { user, isStaff } = useAuth();
  const isActive = (href: string, exact?: boolean) => (exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  return (
    <>
      {/* phones and tablets: a tab bar that scrolls sideways */}
      <nav className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 lg:hidden" aria-label="Account sections">
        {LINKS.map((l) => {
          const on = isActive(l.href, l.exact);
          return (
            <Link key={l.href} href={l.href} className={`chip shrink-0 ${on ? "chip-active" : ""}`} aria-current={on ? "page" : undefined}>
              <l.icon className="size-3.5" /> {l.label}
            </Link>
          );
        })}
        {isStaff && (
          <Link href="/admin" className="chip shrink-0 text-leaf-300">
            <ShieldCheck className="size-3.5" /> Admin
          </Link>
        )}
        <button onClick={() => signOut({ callbackUrl: "/" })} className="chip shrink-0">
          <LogOut className="size-3.5" /> Sign out
        </button>
      </nav>

      {/* desktop: side navigation */}
      <aside className="hidden lg:block">
        <div className="card sticky top-[calc(var(--header-h)+1.5rem)] p-3">
          <div className="border-b border-white/8 px-3 pb-3 pt-2">
            <p className="truncate font-display text-base font-bold text-white">{user?.name || "Your account"}</p>
            {user?.email && <p className="truncate text-xs text-ink-300">{user.email}</p>}
          </div>
          <nav className="mt-2 flex flex-col gap-0.5" aria-label="Account sections">
            {LINKS.map((l) => {
              const on = isActive(l.href, l.exact);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={on ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    on ? "bg-gold-400/14 text-gold-200" : "text-ivory/85 hover:bg-white/6 hover:text-white"
                  }`}
                >
                  <l.icon className="size-4" /> {l.label}
                </Link>
              );
            })}
            {isStaff && (
              <Link href="/admin" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-leaf-300 hover:bg-white/6">
                <LayoutDashboard className="size-4" /> Admin dashboard
              </Link>
            )}
            <button
              onClick={() => signOut({ callbackUrl: "/" })}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-ink-300 hover:bg-white/6 hover:text-white"
            >
              <LogOut className="size-4" /> Sign out
            </button>
          </nav>
        </div>
      </aside>
    </>
  );
}

/** Sign-in gate plus the account navigation around every /account page. */
export function AccountFrame({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <div className="lg:grid lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-8">
        <AccountNav />
        <div className="min-w-0">{children}</div>
      </div>
    </RequireAuth>
  );
}

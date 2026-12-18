"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Heart, Menu, MessageCircle, Phone, Search, ShoppingBag, User, X } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { NAV_LINKS, SITE, telHref, whatsappHref } from "@/lib/site";
import { useCart } from "@/lib/stores/cart";
import { useAuth } from "@/lib/useAuth";
import { useHydrated } from "@/lib/useHydrated";

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuth();
  const cartCount = useCart((s) => s.count);
  // The server renders the signed-out header; session and cart are applied only
  // after hydration so the first client render matches the server's HTML.
  const hydrated = useHydrated();
  useEffect(() => {
    useCart.getState().hydrateGuest();
  }, []);
  const signedIn = hydrated && auth.signedIn;
  const isStaff = hydrated && auth.isStaff;
  const user = auth.user;
  const count = hydrated ? cartCount : 0;
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState("");

  const immersive = pathname === "/" || pathname === "/showroom";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    if (!term) return;
    setSearching(false);
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(term)}`);
  };

  const solid = scrolled || !immersive || searching;
  const close = () => setOpen(false);

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-[80] transition-[background-color,border-color,backdrop-filter] duration-300 ${
          solid ? "glass border-x-0 border-t-0" : "border-b border-transparent bg-gradient-to-b from-black/60 to-transparent"
        }`}
      >
        <div className="container-page flex h-[var(--header-h)] items-center gap-3">
          <Link href="/" className="shrink-0" aria-label={`${SITE.brand} — home`}>
            <Logo compact />
          </Link>

          <nav className="ml-2 hidden items-center gap-0.5 lg:flex xl:ml-4 xl:gap-1" aria-label="Main">
            {NAV_LINKS.map((l) => {
              const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium transition-colors ${
                    active ? "bg-white/8 text-gold-200" : "text-ivory/80 hover:text-white"
                  }`}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-1">
            <button
              className="grid size-10 place-items-center rounded-full text-ivory/85 hover:bg-white/8 hover:text-white"
              onClick={() => setSearching((v) => !v)}
              aria-label="Search"
              aria-expanded={searching}
            >
              {searching ? <X className="size-5" /> : <Search className="size-5" />}
            </button>
            <Link
              href="/wishlist"
              className="hidden size-10 place-items-center rounded-full text-ivory/85 hover:bg-white/8 hover:text-white sm:grid"
              aria-label="Wishlist"
            >
              <Heart className="size-5" />
            </Link>
            <Link
              href="/cart"
              className="relative grid size-10 place-items-center rounded-full text-ivory/85 hover:bg-white/8 hover:text-white"
              aria-label={`Cart${count ? `, ${count} items` : ""}`}
            >
              <ShoppingBag className="size-5" />
              {count > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-gold-400 px-1 text-[0.68rem] font-bold leading-5 text-black">
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </Link>
            {isStaff && (
              <Link href="/admin" className="chip hidden border-leaf-400/40 text-leaf-200 lg:inline-flex">
                Admin
              </Link>
            )}
            <Link
              href={signedIn ? "/account" : "/login"}
              className="grid size-10 place-items-center overflow-hidden rounded-full text-ivory/85 hover:bg-white/8 hover:text-white"
              aria-label={signedIn ? "My account" : "Sign in"}
            >
              {signedIn && user?.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.image} alt="" className="size-8 rounded-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <User className="size-5" />
              )}
            </Link>
            <button
              className="grid size-10 place-items-center rounded-full text-ivory/85 hover:bg-white/8 hover:text-white lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="size-5" />
            </button>
          </div>
        </div>

        <AnimatePresence>
          {searching && (
            <motion.form
              onSubmit={submit}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
              role="search"
            >
              <div className="container-page flex gap-2 pb-4">
                <input
                  autoFocus
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  className="field"
                  placeholder="Search phones, covers, chargers, earbuds…"
                  aria-label="Search products"
                />
                <button className="btn btn-gold" type="submit">
                  Search
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </header>

      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[100] lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button className="absolute inset-0 bg-black/70" onClick={close} aria-label="Close menu" />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className="absolute inset-y-0 right-0 flex w-[min(88vw,360px)] flex-col overflow-y-auto border-l border-white/10 bg-ink-900 p-5"
              aria-label="Menu"
            >
              <div className="mb-6 flex items-center justify-between">
                <Logo compact />
                <button onClick={close} className="grid size-10 place-items-center rounded-full hover:bg-white/8" aria-label="Close menu">
                  <X className="size-5" />
                </button>
              </div>
              <nav className="flex flex-col gap-1">
                {[...NAV_LINKS, { href: "/combos", label: "Combo offers" }, { href: "/compare", label: "Compare phones" }, { href: "/wishlist", label: "Wishlist" }, { href: "/track", label: "Track order" }, { href: "/about", label: "About SLV" }, { href: "/contact", label: "Contact" }].map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={close}
                    className={`rounded-xl px-3 py-3 text-base font-medium ${
                      pathname === l.href ? "bg-white/8 text-gold-200" : "text-ivory/90 hover:bg-white/5"
                    }`}
                  >
                    {l.label}
                  </Link>
                ))}
                {isStaff && (
                  <Link href="/admin" onClick={close} className="rounded-xl px-3 py-3 text-base font-medium text-leaf-300 hover:bg-white/5">
                    Admin dashboard
                  </Link>
                )}
              </nav>
              <div className="mt-auto grid grid-cols-2 gap-2 pt-6">
                <a href={telHref(SITE.phones[0])} className="btn btn-outline btn-sm">
                  <Phone className="size-4" /> Call
                </a>
                <a href={whatsappHref("Hi SLV Mobiles, I have an enquiry.")} target="_blank" rel="noopener noreferrer" className="btn btn-leaf btn-sm">
                  <MessageCircle className="size-4" /> WhatsApp
                </a>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

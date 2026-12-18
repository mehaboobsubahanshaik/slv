"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, ChevronDown, MapPin, Phone } from "lucide-react";
import { Preloader } from "@/components/brand/Preloader";
import { heroState, useHeroUI } from "@/components/three/hero/heroState";
import { BRANDS, brandBySlug, type BrandStyle } from "@/lib/brands";
import { SITE, telHref } from "@/lib/site";
import { useQuality } from "@/lib/stores/quality";

const HeroCanvas = dynamic(() => import("@/components/three/hero/HeroCanvas"), { ssr: false });

/** Shown when WebGL is unavailable or the visitor prefers the simple view. */
function PosterFallback() {
  return (
    <div className="absolute inset-0">
      <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_38%,rgba(226,184,87,0.18),transparent_70%),radial-gradient(80%_60%_at_50%_100%,rgba(31,165,106,0.16),transparent_70%)]" />
      <div className="absolute inset-x-0 top-[calc(var(--header-h)+2svh)] mx-auto aspect-[1672/941] w-[min(100%,150svh)] max-w-6xl px-2">
        <Image
          src="/images/hero-poster.webp"
          alt="The SLV shop ambassador presenting the mobile brands available at SLV Mobiles"
          fill
          priority
          sizes="100vw"
          className="object-contain [mask-image:radial-gradient(closest-side,black_82%,transparent)]"
        />
      </div>
    </div>
  );
}

export function Hero() {
  const router = useRouter();
  const wrap = useRef<HTMLElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const webgl = useQuality((s) => s.webgl);
  const prefer2d = useQuality((s) => s.prefer2d);
  const reducedMotion = useQuality((s) => s.reducedMotion);
  const detect = useQuality((s) => s.detect);
  const ready = useHeroUI((s) => s.ready);
  const setReady = useHeroUI((s) => s.setReady);
  const hoveredBrand = useHeroUI((s) => s.hoveredBrand);
  const [active, setActive] = useState(true);
  const [minTime, setMinTime] = useState(false);
  const entering = useRef(false);

  const show3d = webgl === true && !prefer2d;
  const loading = webgl === null || (show3d && !ready) || !minTime;

  useEffect(() => {
    detect();
    heroState.enter = 0;
    heroState.scroll = 0;
    const t = window.setTimeout(() => setMinTime(true), 1300);
    return () => {
      window.clearTimeout(t);
      setReady(false);
    };
  }, [detect, setReady]);

  // Scroll-driven camera: the hero stays pinned while the camera pushes in.
  useEffect(() => {
    if (!wrap.current) return;
    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.to(heroState, {
        scroll: 1,
        ease: "none",
        scrollTrigger: { trigger: wrap.current, start: "top top", end: "bottom bottom", scrub: 0.7 },
      });
      gsap.to(overlay.current, {
        opacity: 0,
        y: -36,
        ease: "none",
        scrollTrigger: { trigger: wrap.current, start: "top top", end: "45% bottom", scrub: 0.4 },
      });
    }, wrap);
    return () => ctx.revert();
  }, []);

  // Tell the scene how much room the headline block needs, so the camera
  // frames the artwork in the space that is actually free.
  useEffect(() => {
    if (!copy.current) return;
    const measure = () => {
      heroState.insetBottom = (copy.current?.offsetHeight ?? 200) + 4;
      heroState.insetTop = 72;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(copy.current);
    return () => ro.disconnect();
  }, []);

  // Stop rendering the scene once it has scrolled away.
  useEffect(() => {
    if (!wrap.current) return;
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { threshold: 0.02 });
    io.observe(wrap.current);
    return () => io.disconnect();
  }, []);

  const enter = useCallback(
    (target = "/showroom") => {
      if (entering.current) return;
      entering.current = true;
      if (!show3d || reducedMotion) {
        router.push(target);
        return;
      }
      window.scrollTo({ top: 0, behavior: "auto" });
      gsap.to(heroState, { enter: 1, duration: 1.5, ease: "power2.in" });
      gsap.to(overlay.current, { opacity: 0, duration: 0.35 });
      gsap.to(veil.current, {
        opacity: 1,
        duration: 0.55,
        delay: 0.95,
        ease: "power1.in",
        onComplete: () => router.push(target),
      });
    },
    [reducedMotion, router, show3d],
  );

  const onSelectBrand = useCallback(
    (brand: BrandStyle) => enter(`/showroom?dept=mobiles&section=${brand.slug}`),
    [enter],
  );

  const hovered = hoveredBrand ? brandBySlug(hoveredBrand) : null;

  return (
    <section ref={wrap} className="relative h-[175svh]" aria-label="Welcome to SLV Mobiles">
      <div className="sticky top-0 h-svh w-full overflow-hidden bg-ink-950">
        {show3d && (
          <div className="absolute inset-0">
            <HeroCanvas active={active} onSelectBrand={onSelectBrand} />
          </div>
        )}
        {webgl !== null && !show3d && <PosterFallback />}

        {/* legibility gradients */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[34%] bg-gradient-to-t from-ink-950 via-ink-950/80 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/60 to-transparent" />

        <div ref={overlay} className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-end">
          <AnimatePresence>
            {hovered && (
              <motion.div
                key={hovered.slug}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                className="glass absolute left-1/2 top-[calc(var(--header-h)+0.75rem)] -translate-x-1/2 rounded-full px-4 py-2 text-sm font-semibold text-gold-200"
              >
                Explore {hovered.name} in Mobile World <ArrowRight className="ml-1 inline size-4" />
              </motion.div>
            )}
          </AnimatePresence>

          <div ref={copy} className="container-page pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 text-center">
            <p className="eyebrow animate-fade-up [animation-delay:1.5s]">{SITE.legalName}</p>
            <h1 className="mx-auto mt-2 max-w-3xl animate-fade-up font-display text-[clamp(1.45rem,3.6vw,2.6rem)] font-extrabold leading-[1.1] tracking-tight text-white [animation-delay:1.6s]">
              Enter the future of <span className="text-gold-gradient">mobile shopping</span>
            </h1>
            <p className="mx-auto mt-2 hidden max-w-xl animate-fade-up text-sm text-ink-300 [animation-delay:1.7s] [@media(min-height:820px)]:block">
              Phones, accessories, gadgets and repairs — walk through the SLV showroom in 3D.
            </p>
            <div className="pointer-events-auto mt-4 flex animate-fade-up flex-wrap items-center justify-center gap-3 [animation-delay:1.8s]">
              <button onClick={() => enter()} className="btn btn-gold btn-lg group">
                ENTER SHOWROOM
                <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" />
              </button>
              <Link href="/products" className="btn btn-ghost btn-lg">
                Browse the shop
              </Link>
            </div>

            {!show3d && webgl !== null && (
              <div className="pointer-events-auto mx-auto mt-4 flex max-w-3xl flex-wrap justify-center gap-2">
                {BRANDS.map((b) => (
                  <Link key={b.slug} href={`/brands/${b.slug}`} className="chip">
                    {b.name}
                  </Link>
                ))}
              </div>
            )}

            <div className="mt-3 flex items-end justify-between gap-4 text-left text-xs text-ink-300">
              <a
                href={SITE.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="pointer-events-auto hidden items-center gap-2 hover:text-gold-200 md:flex"
              >
                <MapPin className="size-4 text-gold-400" />
                {SITE.address.line1}, {SITE.address.area}, {SITE.address.city}
              </a>
              <span className="mx-auto flex flex-col items-center gap-1 text-[0.65rem] uppercase tracking-[0.3em] md:mx-0">
                Scroll
                <ChevronDown className="size-4 animate-bounce text-gold-400" />
              </span>
              <a href={telHref(SITE.phones[0])} className="pointer-events-auto hidden items-center gap-2 hover:text-gold-200 md:flex">
                <Phone className="size-4 text-gold-400" />
                +91 {SITE.phones[0]}
              </a>
            </div>
          </div>
        </div>

        <div ref={veil} className="pointer-events-none absolute inset-0 z-30 bg-ink-950 opacity-0" />
        <AnimatePresence>{loading && <Preloader />}</AnimatePresence>
      </div>
    </section>
  );
}

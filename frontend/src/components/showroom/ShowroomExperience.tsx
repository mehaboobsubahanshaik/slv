"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BadgePercent,
  Box,
  Cable,
  ChevronLeft,
  ChevronRight,
  Gauge,
  LayoutGrid,
  Smartphone,
  Watch,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Preloader } from "@/components/brand/Preloader";
import { gesture } from "@/components/three/showroom/interaction";
import {
  DEPARTMENTS,
  departmentById,
  sectionById,
  sectionHref,
  type DepartmentId,
} from "@/lib/departments";
import { useQuality, type Quality } from "@/lib/stores/quality";
import { DESKTOP_MIN, PANEL_W, SHEET_FRACTION, useShowroom } from "@/lib/stores/showroom";
import { ShowroomPanel } from "./ShowroomPanel";

const ShowroomCanvas = dynamic(() => import("@/components/three/showroom/ShowroomCanvas"), { ssr: false });

const ICONS: Record<DepartmentId, LucideIcon> = {
  repairs: Wrench,
  accessories: Cable,
  mobiles: Smartphone,
  gadgets: Watch,
  offers: BadgePercent,
};

const QUALITY_NEXT: Record<Quality, Quality> = { low: "medium", medium: "high", high: "low" };

function useIsDesktop() {
  const [desktop, setDesktop] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${DESKTOP_MIN}px)`);
    const on = () => setDesktop(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return desktop;
}

/** The same departments as plain links — used without WebGL or by choice. */
function ShowroomFallback({ onTry3d, canTry3d }: { onTry3d: () => void; canTry3d: boolean }) {
  return (
    <div className="h-full overflow-y-auto pt-[calc(var(--header-h)+1.5rem)]">
      <div className="container-page pb-16">
        <p className="eyebrow">Virtual showroom</p>
        <h1 className="mt-2 font-display text-3xl font-extrabold text-white sm:text-4xl">Browse every department</h1>
        <p className="mt-2 max-w-2xl text-ink-300">
          {canTry3d
            ? "You are using the simple view. Everything in the 3D showroom is listed here too."
            : "3D graphics are not available on this device, so here is the same showroom as a simple list."}
        </p>
        {canTry3d && (
          <button onClick={onTry3d} className="btn btn-gold mt-4">
            <Box className="size-4" /> Switch to the 3D showroom
          </button>
        )}
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {DEPARTMENTS.map((d) => {
            const Icon = ICONS[d.id];
            return (
              <section key={d.id} className="card p-5">
                <div className="flex items-center gap-3">
                  <span className="grid size-11 place-items-center rounded-xl bg-gold-400/12 text-gold-300">
                    <Icon className="size-5" />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">{d.name}</h2>
                    <Link href={d.href} className="text-xs font-semibold uppercase tracking-widest text-gold-300 hover:text-gold-200">
                      Open department
                    </Link>
                  </div>
                </div>
                <p className="mt-3 text-sm text-ink-300">{d.blurb}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {d.sections.map((s) => (
                    <Link key={s.id} href={sectionHref(d, s)} className="chip">
                      {s.label}
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ShowroomExperience() {
  const params = useSearchParams();
  const webgl = useQuality((s) => s.webgl);
  const prefer2d = useQuality((s) => s.prefer2d);
  const quality = useQuality((s) => s.quality);
  const detect = useQuality((s) => s.detect);
  const setPrefer2d = useQuality((s) => s.setPrefer2d);
  const setQuality = useQuality((s) => s.setQuality);

  const deptId = useShowroom((s) => s.dept);
  const sectionId = useShowroom((s) => s.section);
  const ready = useShowroom((s) => s.ready);
  const hoverDept = useShowroom((s) => s.hoverDept);
  const hoverSection = useShowroom((s) => s.hoverSection);
  const { goHub, goDept, goSection, back, step } = useShowroom.getState();

  const desktop = useIsDesktop();
  const hydrated = useRef(false);
  const [hint, setHint] = useState(true);
  const drag = useRef({ active: false, x: 0, y: 0, t: 0, pan: 0 });
  const wheelLock = useRef(0);
  const rail = useRef<HTMLDivElement>(null);

  const dept = departmentById(deptId);
  const section = sectionById(dept, sectionId);
  const show3d = webgl === true && !prefer2d;
  const panelOpen = Boolean(dept && section);

  // --- arrive: read ?dept=&section= so links can open a specific shelf -----
  useEffect(() => {
    detect();
    const d = departmentById(params.get("dept"));
    const s = sectionById(d, params.get("section"));
    const st = useShowroom.getState();
    st.setReady(false);
    st.setArrived(false);
    if (d && s) st.goSection(d.id, s.id);
    else if (d) st.goDept(d.id);
    else st.goHub();
    hydrated.current = true;
    const t = window.setTimeout(() => setHint(false), 9000);
    return () => {
      window.clearTimeout(t);
      document.body.style.cursor = "";
    };
    // run once on arrival; later changes are driven from inside the showroom
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- keep the address bar in step so any view can be shared or reloaded --
  useEffect(() => {
    if (!hydrated.current) return;
    const q = new URLSearchParams();
    if (deptId) q.set("dept", deptId);
    if (deptId && sectionId) q.set("section", sectionId);
    const qs = q.toString();
    window.history.replaceState(null, "", qs ? `/showroom?${qs}` : "/showroom");
  }, [deptId, sectionId]);

  // --- keyboard ----------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const st = useShowroom.getState();
      if (e.key === "ArrowRight") st.step(1);
      else if (e.key === "ArrowLeft") st.step(-1);
      else if (e.key === "Escape") st.back();
      else if (e.key === "Home" || e.key === "0") st.goHub();
      else if (/^[1-5]$/.test(e.key)) st.goDept(DEPARTMENTS[Number(e.key) - 1].id);
      else return;
      setHint(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // keep the active chip in view
  useEffect(() => {
    rail.current?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [sectionId, deptId]);

  // --- pointer gestures: drag to look along a department, swipe to move ----
  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    gesture.moved = false;
    drag.current = { active: true, x: e.clientX, y: e.clientY, t: performance.now(), pan: useShowroom.getState().pan };
  }, []);

  const onPointerMove = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d.active) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) gesture.moved = true;
    const st = useShowroom.getState();
    if (gesture.moved && st.dept && !st.section) {
      const perPx = 11 / Math.max(320, window.innerWidth);
      st.setPan(Math.max(-3, Math.min(3, d.pan - dx * perPx)));
    }
  }, []);

  const onPointerUp = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d.active) return;
    d.active = false;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const dt = performance.now() - d.t;
    const st = useShowroom.getState();
    const horizontal = Math.abs(dx) > Math.abs(dy) * 1.3;
    const inDept = Boolean(st.dept && !st.section);
    const swipe = horizontal && (inDept ? Math.abs(dx) > 70 && dt < 380 : Math.abs(dx) > 60);
    if (swipe) {
      st.step(dx < 0 ? 1 : -1);
      setHint(false);
    }
  }, []);

  const onWheel = useCallback((e: WheelEvent<HTMLDivElement>) => {
    const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(delta) < 14) return;
    const now = performance.now();
    if (now < wheelLock.current) return;
    wheelLock.current = now + 950;
    const st = useShowroom.getState();
    if (!st.dept && delta < 0) return;
    st.step(delta > 0 ? 1 : -1);
    setHint(false);
  }, []);

  const hovered =
    hoverDept && hoverSection
      ? sectionById(departmentById(hoverDept), hoverSection)?.label
      : hoverDept
        ? departmentById(hoverDept)?.name
        : null;

  if (webgl !== null && !show3d) {
    return (
      <main className="h-svh bg-ink-950">
        <ShowroomFallback onTry3d={() => setPrefer2d(false)} canTry3d={webgl === true} />
      </main>
    );
  }

  return (
    <main className="relative h-svh w-full overflow-hidden bg-ink-950" aria-label="SLV virtual showroom">
      <h1 className="sr-only">SLV virtual 3D showroom</h1>
      {show3d && (
        <div
          className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
        >
          <ShowroomCanvas />
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/70 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/80 to-transparent" />

      {/* breadcrumb + back */}
      <div className="pointer-events-none absolute left-0 right-0 top-[calc(var(--header-h)+0.5rem)] z-20 flex items-start justify-between gap-2 px-3 sm:px-5">
        <nav className="glass pointer-events-auto flex max-w-[72vw] items-center gap-1 rounded-full py-1 pl-1 pr-3 text-xs sm:text-sm" aria-label="Showroom location">
          <button
            onClick={() => (dept ? back() : undefined)}
            disabled={!dept}
            className="grid size-8 place-items-center rounded-full bg-white/6 text-ivory hover:bg-white/12 disabled:opacity-40"
            aria-label="Go back"
          >
            <ArrowLeft className="size-4" />
          </button>
          <button onClick={goHub} className={`rounded-full px-2 py-1 font-semibold ${dept ? "text-ink-300 hover:text-white" : "text-gold-200"}`}>
            Showroom
          </button>
          {dept && (
            <>
              <ChevronRight className="size-3.5 shrink-0 text-ink-400" />
              <button
                onClick={() => goDept(dept.id)}
                className={`truncate rounded-full px-1 py-1 font-semibold ${section ? "text-ink-300 hover:text-white" : "text-gold-200"}`}
              >
                {dept.short}
              </button>
            </>
          )}
          {section && (
            <>
              <ChevronRight className="size-3.5 shrink-0 text-ink-400" />
              <span className="truncate px-1 font-semibold text-gold-200">{section.label}</span>
            </>
          )}
        </nav>

        <div className={`glass pointer-events-auto flex items-center gap-0.5 rounded-full p-1 text-xs ${panelOpen && desktop ? "lg:mr-[424px]" : ""}`}>
          <button
            onClick={() => setQuality(QUALITY_NEXT[quality])}
            className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 font-semibold text-ivory/90 hover:bg-white/10"
            title="Change 3D quality"
          >
            <Gauge className="size-4 text-gold-300" />
            <span className="hidden capitalize sm:inline">{quality}</span>
          </button>
          <button
            onClick={() => setPrefer2d(true)}
            className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 font-semibold text-ivory/90 hover:bg-white/10"
            title="Switch to the simple list view"
          >
            <LayoutGrid className="size-4 text-gold-300" />
            <span className="hidden sm:inline">Simple view</span>
          </button>
        </div>
      </div>

      {/* what the pointer is over */}
      <AnimatePresence>
        {hovered && (
          <motion.div
            key={hovered}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="glass pointer-events-none absolute left-1/2 top-[calc(var(--header-h)+3.6rem)] z-20 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold text-gold-200"
          >
            {hovered}
          </motion.div>
        )}
      </AnimatePresence>

      {/* previous / next */}
      <div className={`pointer-events-none absolute inset-y-0 left-0 right-0 z-10 hidden items-center justify-between px-3 sm:flex ${panelOpen && desktop ? "lg:right-[424px]" : ""}`}>
        <button onClick={() => step(-1)} className="glass pointer-events-auto grid size-11 place-items-center rounded-full text-ivory hover:text-gold-200" aria-label="Previous">
          <ChevronLeft className="size-5" />
        </button>
        <button onClick={() => step(1)} className="glass pointer-events-auto grid size-11 place-items-center rounded-full text-ivory hover:text-gold-200" aria-label="Next">
          <ChevronRight className="size-5" />
        </button>
      </div>

      {/* bottom: sections of the current department, then the department dock */}
      <div
        className={`absolute inset-x-0 bottom-0 z-20 flex-col items-center gap-2 px-2 pb-[max(0.6rem,env(safe-area-inset-bottom))] ${
          panelOpen && !desktop ? "hidden" : "flex"
        } ${panelOpen && desktop ? "lg:pr-[424px]" : ""}`}
      >
        <AnimatePresence>
          {hint && !dept && ready && (
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none px-4 text-center text-xs text-ivory/80"
            >
              Tap a department to walk in · swipe or use ← → to move · scroll to step forward
            </motion.p>
          )}
        </AnimatePresence>

        {dept && (
          <div ref={rail} className="no-scrollbar flex max-w-full gap-1.5 overflow-x-auto px-1 py-0.5" role="tablist" aria-label={`${dept.name} sections`}>
            {dept.sections.map((s) => {
              const on = s.id === sectionId;
              return (
                <button
                  key={s.id}
                  role="tab"
                  aria-selected={on}
                  aria-current={on ? "true" : undefined}
                  onClick={() => goSection(dept.id, s.id)}
                  className={`chip shrink-0 backdrop-blur ${on ? "chip-active" : "bg-black/55"}`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="glass flex max-w-full items-stretch gap-0.5 overflow-x-auto rounded-2xl p-1 no-scrollbar" role="navigation" aria-label="Departments">
          <button
            onClick={goHub}
            className={`flex min-w-14 flex-col items-center gap-1 rounded-xl px-2.5 py-2 text-[0.65rem] font-semibold transition-colors sm:min-w-20 sm:text-xs ${
              !dept ? "bg-gold-400/18 text-gold-200" : "text-ivory/75 hover:bg-white/8 hover:text-white"
            }`}
            aria-current={!dept ? "page" : undefined}
          >
            <LayoutGrid className="size-5" />
            Hub
          </button>
          {DEPARTMENTS.map((d) => {
            const Icon = ICONS[d.id];
            const on = d.id === deptId;
            return (
              <button
                key={d.id}
                onClick={() => goDept(d.id)}
                className={`flex min-w-14 flex-col items-center gap-1 rounded-xl px-2.5 py-2 text-[0.65rem] font-semibold transition-colors sm:min-w-20 sm:text-xs ${
                  on ? "bg-gold-400/18 text-gold-200" : "text-ivory/75 hover:bg-white/8 hover:text-white"
                }`}
                aria-current={on ? "page" : undefined}
              >
                <Icon className="size-5" />
                {d.short}
              </button>
            );
          })}
        </div>
      </div>

      {/* product / service panel: side drawer on desktop, bottom sheet on phones */}
      <AnimatePresence>
        {dept && section && (
          <motion.aside
            key="panel"
            initial={desktop ? { x: PANEL_W + 40, opacity: 0 } : { y: "100%" }}
            animate={desktop ? { x: 0, opacity: 1 } : { y: 0 }}
            exit={desktop ? { x: PANEL_W + 40, opacity: 0 } : { y: "100%" }}
            transition={{ type: "spring", damping: 32, stiffness: 300 }}
            className={
              desktop
                ? "glass absolute bottom-4 right-4 top-[calc(var(--header-h)+0.75rem)] z-30 overflow-hidden rounded-3xl"
                : "glass absolute inset-x-0 bottom-0 z-30 overflow-hidden rounded-t-3xl border-x-0 border-b-0 pb-[env(safe-area-inset-bottom)]"
            }
            style={desktop ? { width: PANEL_W } : { height: `${SHEET_FRACTION * 100}svh` }}
            aria-label={`${section.label} — ${dept.name}`}
          >
            {!desktop && <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-white/25" />}
            <ShowroomPanel dept={dept} section={section} />
          </motion.aside>
        )}
      </AnimatePresence>

      <AnimatePresence>{(webgl === null || !ready) && <Preloader note="Opening the showroom" />}</AnimatePresence>
    </main>
  );
}

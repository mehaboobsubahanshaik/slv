import { create } from "zustand";

export type Quality = "low" | "medium" | "high";

type QualityState = {
  /** null until detection has run in the browser */
  webgl: boolean | null;
  quality: Quality;
  reducedMotion: boolean;
  /** visitor chose the conventional (non-3D) view */
  prefer2d: boolean;
  detect: () => void;
  setQuality: (q: Quality) => void;
  stepDown: () => void;
  setPrefer2d: (v: boolean) => void;
};

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function guessQuality(): Quality {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency ?? 4;
  const mem = nav.deviceMemory ?? 4;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 500;
  if (cores <= 4 || mem <= 3) return "low";
  if (coarse || small || cores <= 6 || mem <= 4) return "medium";
  return "high";
}

export const useQuality = create<QualityState>((set, get) => ({
  webgl: null,
  quality: "medium",
  reducedMotion: false,
  prefer2d: false,
  detect: () => {
    if (get().webgl !== null) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let prefer2d = false;
    try {
      prefer2d = localStorage.getItem("slv:prefer2d") === "1";
    } catch {
      /* storage blocked */
    }
    set({ webgl: hasWebGL(), quality: guessQuality(), reducedMotion, prefer2d });
  },
  setQuality: (quality) => set({ quality }),
  stepDown: () => {
    const q = get().quality;
    if (q === "high") set({ quality: "medium" });
    else if (q === "medium") set({ quality: "low" });
  },
  setPrefer2d: (prefer2d) => {
    try {
      localStorage.setItem("slv:prefer2d", prefer2d ? "1" : "0");
    } catch {
      /* storage blocked */
    }
    set({ prefer2d });
  },
}));

export const dprFor = (q: Quality): [number, number] =>
  q === "high" ? [1, 2] : q === "medium" ? [1, 1.5] : [0.8, 1.1];

import { create } from "zustand";

/**
 * Values the hero scene reads every frame. Kept outside React so scroll and
 * the "enter showroom" tween never trigger re-renders.
 */
export const heroState = {
  /** 0 → 1 as the visitor scrolls through the pinned hero */
  scroll: 0,
  /** 0 → 1 while the camera flies through the portal */
  enter: 0,
  /** pixels reserved for the header (top) and the headline block (bottom) */
  insetTop: 72,
  insetBottom: 220,
};

type HeroUI = {
  hoveredBrand: string | null;
  ready: boolean;
  setHoveredBrand: (slug: string | null) => void;
  setReady: (v: boolean) => void;
};

export const useHeroUI = create<HeroUI>((set) => ({
  hoveredBrand: null,
  ready: false,
  setHoveredBrand: (hoveredBrand) => set({ hoveredBrand }),
  setReady: (ready) => set({ ready }),
}));

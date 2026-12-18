import { create } from "zustand";
import { ApiError, api, getAuthToken } from "@/lib/api";
import { toast } from "@/lib/stores/toast";
import type { Wishlist } from "@/lib/types";

/** Wishlist (server-side, needs sign-in) and the compare tray (this browser). */
type ListsState = {
  wishlistIds: number[];
  compareIds: number[];
  loadWishlist: () => Promise<void>;
  toggleWishlist: (productId: number) => Promise<void>;
  hydrateCompare: () => void;
  toggleCompare: (productId: number) => void;
  clearCompare: () => void;
  reset: () => void;
};

const COMPARE_KEY = "slv:compare";
export const COMPARE_MAX = 4;

function saveCompare(ids: number[]) {
  try {
    localStorage.setItem(COMPARE_KEY, JSON.stringify(ids));
  } catch {
    /* storage blocked */
  }
}

export const useLists = create<ListsState>((set, get) => ({
  wishlistIds: [],
  compareIds: [],

  loadWishlist: async () => {
    if (!getAuthToken()) return;
    try {
      const w = await api<Wishlist>("/api/wishlist");
      set({ wishlistIds: w.product_ids ?? [] });
    } catch {
      /* non-critical */
    }
  },

  toggleWishlist: async (productId) => {
    if (!getAuthToken()) {
      toast.info("Sign in to save items to your wishlist.");
      return;
    }
    const has = get().wishlistIds.includes(productId);
    // optimistic
    set({ wishlistIds: has ? get().wishlistIds.filter((i) => i !== productId) : [...get().wishlistIds, productId] });
    try {
      const w = has
        ? await api<Wishlist>(`/api/wishlist/items/${productId}`, { method: "DELETE" })
        : await api<Wishlist>("/api/wishlist/items", { body: { product_id: productId } });
      set({ wishlistIds: w.product_ids ?? [] });
      toast.success(has ? "Removed from wishlist" : "Saved to wishlist");
    } catch (err) {
      set({ wishlistIds: has ? [...get().wishlistIds, productId] : get().wishlistIds.filter((i) => i !== productId) });
      toast.error(err instanceof ApiError ? err.message : "Could not update your wishlist.");
    }
  },

  hydrateCompare: () => {
    try {
      const raw = localStorage.getItem(COMPARE_KEY);
      const ids = raw ? JSON.parse(raw) : [];
      if (Array.isArray(ids)) set({ compareIds: ids.filter((n) => Number.isInteger(n)).slice(0, COMPARE_MAX) });
    } catch {
      /* ignore */
    }
  },

  toggleCompare: (productId) => {
    const ids = get().compareIds;
    if (ids.includes(productId)) {
      const next = ids.filter((i) => i !== productId);
      saveCompare(next);
      set({ compareIds: next });
      return;
    }
    if (ids.length >= COMPARE_MAX) {
      toast.info(`You can compare up to ${COMPARE_MAX} products at a time.`);
      return;
    }
    const next = [...ids, productId];
    saveCompare(next);
    set({ compareIds: next });
    toast.success("Added to compare");
  },

  clearCompare: () => {
    saveCompare([]);
    set({ compareIds: [] });
  },

  reset: () => set({ wishlistIds: [] }),
}));

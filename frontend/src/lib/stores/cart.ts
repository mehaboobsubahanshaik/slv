import { create } from "zustand";
import { ApiError, api, getAuthToken } from "@/lib/api";
import { toast } from "@/lib/stores/toast";
import type { Cart, ProductListItem, Variant } from "@/lib/types";

/**
 * Cart state.
 *  - Signed-in customers: the cart lives on the server (`cart`) and every
 *    change goes through the API, which owns prices, stock and totals.
 *  - Guests: items are kept in this browser (`guest`) with a display snapshot
 *    and merged into the server cart at sign-in. Guest totals are indicative;
 *    checkout always uses the server's figures.
 */
export type GuestItem = {
  variant_id: number;
  quantity: number;
  product_slug: string;
  product_name: string;
  variant_label: string;
  image_url: string | null;
  unit_price: number;
  is_demo: boolean;
};

type CartState = {
  cart: Cart | null;
  guest: GuestItem[];
  count: number;
  loading: boolean;
  busy: boolean;
  hydrateGuest: () => void;
  load: () => Promise<void>;
  syncAfterSignIn: () => Promise<void>;
  reset: () => void;
  add: (product: Pick<ProductListItem, "slug" | "name" | "image_url" | "is_demo">, variant: Pick<Variant, "id" | "label" | "price">, quantity?: number) => Promise<boolean>;
  addCombo: (comboId: number) => Promise<boolean>;
  setQuantity: (key: number, quantity: number) => Promise<void>;
  remove: (key: number) => Promise<void>;
  applyCoupon: (code: string) => Promise<boolean>;
  removeCoupon: () => Promise<void>;
};

const GUEST_KEY = "slv:guest-cart";

function readGuest(): GuestItem[] {
  try {
    const raw = localStorage.getItem(GUEST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function writeGuest(items: GuestItem[]) {
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify(items));
  } catch {
    /* storage blocked */
  }
}
const guestCount = (items: GuestItem[]) => items.reduce((n, i) => n + i.quantity, 0);
const fail = (err: unknown, fallback: string) => toast.error(err instanceof ApiError ? err.message : fallback);

export const useCart = create<CartState>((set, get) => ({
  cart: null,
  guest: [],
  count: 0,
  loading: false,
  busy: false,

  hydrateGuest: () => {
    const guest = readGuest();
    set({ guest, count: get().cart ? get().cart!.item_count : guestCount(guest) });
  },

  load: async () => {
    if (!getAuthToken()) return;
    set({ loading: true });
    try {
      const cart = await api<Cart>("/api/cart");
      set({ cart, count: cart.item_count });
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) fail(err, "Could not load your cart.");
    } finally {
      set({ loading: false });
    }
  },

  syncAfterSignIn: async () => {
    const guest = readGuest();
    if (guest.length) {
      try {
        const cart = await api<Cart>("/api/cart/merge", {
          body: { items: guest.map((g) => ({ variant_id: g.variant_id, quantity: g.quantity })) },
        });
        writeGuest([]);
        set({ cart, guest: [], count: cart.item_count });
        return;
      } catch {
        /* fall through to a plain load; guest items stay for the next try */
      }
    }
    await get().load();
  },

  reset: () => {
    const guest = readGuest();
    set({ cart: null, guest, count: guestCount(guest) });
  },

  add: async (product, variant, quantity = 1) => {
    if (getAuthToken()) {
      set({ busy: true });
      try {
        const cart = await api<Cart>("/api/cart/items", { body: { variant_id: variant.id, quantity } });
        set({ cart, count: cart.item_count });
        toast.success(`${product.name} added to cart`);
        return true;
      } catch (err) {
        fail(err, "Could not add this item.");
        return false;
      } finally {
        set({ busy: false });
      }
    }
    const guest = [...get().guest];
    const hit = guest.find((g) => g.variant_id === variant.id);
    if (hit) hit.quantity = Math.min(hit.quantity + quantity, 10);
    else
      guest.push({
        variant_id: variant.id,
        quantity,
        product_slug: product.slug,
        product_name: product.name,
        variant_label: variant.label,
        image_url: product.image_url ?? null,
        unit_price: variant.price,
        is_demo: product.is_demo,
      });
    writeGuest(guest);
    set({ guest, count: guestCount(guest) });
    toast.success(`${product.name} added to cart`);
    return true;
  },

  addCombo: async (comboId) => {
    if (!getAuthToken()) {
      toast.info("Please sign in to add a combo offer to your cart.");
      return false;
    }
    set({ busy: true });
    try {
      const cart = await api<Cart>(`/api/cart/combos/${comboId}`, { method: "POST" });
      set({ cart, count: cart.item_count });
      toast.success("Combo added to cart");
      return true;
    } catch (err) {
      fail(err, "Could not add this combo.");
      return false;
    } finally {
      set({ busy: false });
    }
  },

  setQuantity: async (key, quantity) => {
    if (getAuthToken()) {
      set({ busy: true });
      try {
        const cart = await api<Cart>(`/api/cart/items/${key}`, { method: "PUT", body: { quantity } });
        set({ cart, count: cart.item_count });
      } catch (err) {
        fail(err, "Could not update the quantity.");
      } finally {
        set({ busy: false });
      }
      return;
    }
    const guest = get()
      .guest.map((g) => (g.variant_id === key ? { ...g, quantity } : g))
      .filter((g) => g.quantity > 0);
    writeGuest(guest);
    set({ guest, count: guestCount(guest) });
  },

  remove: async (key) => {
    if (getAuthToken()) {
      set({ busy: true });
      try {
        const cart = await api<Cart>(`/api/cart/items/${key}`, { method: "DELETE" });
        set({ cart, count: cart.item_count });
      } catch (err) {
        fail(err, "Could not remove this item.");
      } finally {
        set({ busy: false });
      }
      return;
    }
    const guest = get().guest.filter((g) => g.variant_id !== key);
    writeGuest(guest);
    set({ guest, count: guestCount(guest) });
  },

  applyCoupon: async (code) => {
    set({ busy: true });
    try {
      const cart = await api<Cart>("/api/cart/coupon", { body: { code } });
      set({ cart, count: cart.item_count });
      if (cart.coupon && !cart.coupon.valid) {
        toast.error(cart.coupon.message || "This coupon cannot be applied.");
        return false;
      }
      toast.success("Coupon applied");
      return true;
    } catch (err) {
      fail(err, "This coupon cannot be applied.");
      return false;
    } finally {
      set({ busy: false });
    }
  },

  removeCoupon: async () => {
    set({ busy: true });
    try {
      const cart = await api<Cart>("/api/cart/coupon", { method: "DELETE" });
      set({ cart, count: cart.item_count });
    } catch (err) {
      fail(err, "Could not remove the coupon.");
    } finally {
      set({ busy: false });
    }
  },
}));

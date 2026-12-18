/** Mirrors backend ProductStatus / Department (app/models/enums.py). */
export const PRODUCT_STATUSES = ["approved", "available", "out_of_stock", "discontinued", "awaiting_verification", "discovered"] as const;

export const PRODUCT_STATUS_LABELS: Record<string, string> = {
  discovered: "Discovered (hidden)",
  awaiting_verification: "Awaiting verification (hidden)",
  approved: "Catalogue only — not on sale",
  available: "On sale",
  out_of_stock: "Out of stock",
  discontinued: "Discontinued (hidden)",
};

export const PRODUCT_STATUS_SHORT: Record<string, string> = {
  discovered: "Discovered",
  awaiting_verification: "Awaiting verification",
  approved: "Catalogue only",
  available: "On sale",
  out_of_stock: "Out of stock",
  discontinued: "Discontinued",
};

export const DEPARTMENTS = [
  { value: "mobiles", label: "Mobiles" },
  { value: "accessories", label: "Accessories" },
  { value: "gadgets", label: "Gadgets" },
] as const;

export const SORTS = [
  { value: "latest", label: "Newest first" },
  { value: "popular", label: "Most sold" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
] as const;

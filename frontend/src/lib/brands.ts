/**
 * Mobile brands SLV deals in (from the shop signage and the owner's brief).
 * Colours are only used to tint the 3D plaques and phone bodies; names are
 * rendered as plain text — no third-party logo artwork is bundled.
 */
export type BrandStyle = {
  slug: string;
  name: string;
  /** label printed on the 3D plaque */
  label: string;
  plaque: string;
  plaqueText: string;
  phone: string;
  /** font style hint for the plaque text */
  face?: "wide" | "mono" | "light";
};

export const BRANDS: BrandStyle[] = [
  { slug: "apple", name: "Apple", label: "iPhone", plaque: "#101012", plaqueText: "#ffffff", phone: "#8d86ad", face: "light" },
  { slug: "samsung", name: "Samsung", label: "SAMSUNG", plaque: "#1530b8", plaqueText: "#ffffff", phone: "#7a6fc0", face: "wide" },
  { slug: "nothing", name: "Nothing", label: "NOTHING", plaque: "#0c0c0d", plaqueText: "#f2f2f2", phone: "#d9dadd", face: "mono" },
  { slug: "oppo", name: "Oppo", label: "oppo", plaque: "#0b7a3b", plaqueText: "#ffffff", phone: "#2f9a78", face: "light" },
  { slug: "vivo", name: "Vivo", label: "vivo", plaque: "#2b5bff", plaqueText: "#ffffff", phone: "#5aa5ee", face: "light" },
  { slug: "xiaomi", name: "Xiaomi", label: "Xiaomi", plaque: "#ff6a00", plaqueText: "#ffffff", phone: "#e6e2da" },
  { slug: "iqoo", name: "iQOO", label: "iQOO", plaque: "#f2c300", plaqueText: "#111111", phone: "#f1c40f", face: "wide" },
  { slug: "realme", name: "Realme", label: "realme", plaque: "#f5c400", plaqueText: "#141414", phone: "#c8cee0" },
  { slug: "redmi", name: "Redmi", label: "Redmi", plaque: "#e0181f", plaqueText: "#ffffff", phone: "#27b08e" },
  { slug: "oneplus", name: "OnePlus", label: "ONEPLUS", plaque: "#e3001f", plaqueText: "#ffffff", phone: "#23262e", face: "wide" },
  { slug: "motorola", name: "Motorola", label: "motorola", plaque: "#1a4fd8", plaqueText: "#ffffff", phone: "#2f63cc", face: "light" },
  { slug: "google-pixel", name: "Google Pixel", label: "Pixel", plaque: "#f4f5f7", plaqueText: "#2b2f36", phone: "#cfd8dc" },
  { slug: "infinix", name: "Infinix", label: "Infinix", plaque: "#159a2c", plaqueText: "#ffffff", phone: "#1f3d30" },
  { slug: "lenovo", name: "Lenovo", label: "Lenovo", plaque: "#e1251b", plaqueText: "#ffffff", phone: "#3b4150" },
];

export const brandBySlug = (slug: string) => BRANDS.find((b) => b.slug === slug);

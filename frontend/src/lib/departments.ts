import { BRANDS } from "./brands";

/**
 * The virtual showroom: five departments arranged in a fan around a central
 * hub. Each department ("bay") owns a set of sections the visitor can walk up
 * to. Section positions are in the bay's local frame:
 *   x → right (as seen from the hub), y → up, z → out from the back wall.
 */
export type DepartmentId = "mobiles" | "accessories" | "gadgets" | "repairs" | "offers";

export type SectionKind = "brand" | "category" | "service" | "collection";

export type Section = {
  id: string;
  label: string;
  kind: SectionKind;
  pos: [number, number, number];
  /** which procedural 3D prop represents this section */
  prop?: string;
};

export type Department = {
  id: DepartmentId;
  name: string;
  short: string;
  blurb: string;
  /** direction of the bay from the hub, degrees (0 = straight ahead) */
  theta: number;
  accent: string;
  /** the conventional (2D) page for the same content */
  href: string;
  sections: Section[];
};

/** distance from the hub centre to each bay's back wall */
export const BAY_RADIUS = 13;
export const BAY_WIDTH = 9;

const row = (count: number, spacing: number) =>
  Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * spacing);

const mobileSections: Section[] = BRANDS.map((b, i) => {
  const back = i < 7;
  const xs = row(7, 1.2);
  return {
    id: b.slug,
    label: b.name,
    kind: "brand" as const,
    pos: [xs[i % 7], back ? 0.42 : 0, back ? 1.15 : 2.75],
  };
});

const accessoryNames: [string, string, string][] = [
  ["mobile-covers", "Mobile Covers", "covers"],
  ["screen-protectors", "Screen Protectors", "glass"],
  ["camera-lens-protectors", "Camera Lens Protectors", "lens"],
  ["front-back-skins", "Front & Back Skins", "skins"],
  ["uv-screen-protectors", "UV Screen Protectors", "uv"],
  ["charging-cables", "Charging Cables", "cables"],
  ["adapters", "Adapters", "adapters"],
  ["fast-chargers", "Fast Chargers", "chargers"],
  ["power-banks", "Power Banks", "powerbanks"],
  ["wireless-chargers", "Wireless Chargers", "wireless"],
  ["otg-devices", "OTG Devices", "otg"],
];

export const SHELF_COLS = [-3.15, -1.05, 1.05, 3.15];
export const SHELF_ROWS = [3.35, 2.1, 0.85];

const accessorySections: Section[] = accessoryNames.map(([id, label, prop], i) => ({
  id,
  label,
  kind: "category" as const,
  prop,
  pos: [SHELF_COLS[i % 4], SHELF_ROWS[Math.floor(i / 4)], 0.45],
}));

const gadgetNames: [string, string, string][] = [
  ["smartwatches", "Smartwatches", "watch"],
  ["fitness-bands", "Fitness Bands", "band"],
  ["bluetooth-earbuds", "Bluetooth Earbuds", "earbuds"],
  ["headphones", "Headphones", "headphones"],
  ["bluetooth-speakers", "Bluetooth Speakers", "speaker"],
  ["selfie-sticks", "Selfie Sticks", "selfie"],
  ["tripods", "Tripods", "tripod"],
  ["ring-lights", "Ring Lights", "ringlight"],
  ["gaming-accessories", "Gaming Accessories", "gamepad"],
  ["microphones", "Microphones", "mic"],
  ["portable-gadgets", "Portable Gadgets", "portable"],
];

const gadgetSections: Section[] = gadgetNames.map(([id, label, prop], i) => {
  const back = i < 6;
  const xs = back ? row(6, 1.4) : row(5, 1.4);
  return {
    id,
    label,
    kind: "category" as const,
    prop,
    pos: [xs[back ? i : i - 6], back ? 0.42 : 0, back ? 1.15 : 2.75],
  };
});

const serviceNames: [string, string][] = [
  ["screen-replacement", "Screen Replacement"],
  ["battery-replacement", "Battery Replacement"],
  ["charging-port-repair", "Charging Port Repair"],
  ["speaker-microphone-repair", "Speaker & Mic Repair"],
  ["camera-repair", "Camera Repair"],
  ["software-troubleshooting", "Software & Troubleshooting"],
  ["water-damage-assessment", "Water Damage Assessment"],
  ["mobile-diagnostics", "Mobile Diagnostics"],
  ["general-servicing", "General Servicing"],
];

const serviceSections: Section[] = serviceNames.map(([id, label], i) => ({
  id,
  label,
  kind: "service" as const,
  pos: [[-2.75, 0, 2.75][i % 3], [3.85, 3.13, 2.41][Math.floor(i / 3)], 0.25],
}));

const offerSections: Section[] = [
  { id: "new-arrivals", label: "New Arrivals", kind: "collection", prop: "new", pos: [-3.15, 0, 2.3] },
  { id: "best-sellers", label: "Best Sellers", kind: "collection", prop: "star", pos: [-1.05, 0, 2.3] },
  { id: "special-offers", label: "Special Offers", kind: "collection", prop: "percent", pos: [1.05, 0, 2.3] },
  { id: "combos", label: "Combo Offers", kind: "collection", prop: "combo", pos: [3.15, 0, 2.3] },
];

export const DEPARTMENTS: Department[] = [
  {
    id: "repairs",
    name: "Repair & Services Centre",
    short: "Repairs",
    blurb: "Screen, battery, charging, camera and software repairs — book a visit or track your device.",
    theta: -90,
    accent: "#3fcf8e",
    href: "/repairs",
    sections: serviceSections,
  },
  {
    id: "accessories",
    name: "Accessories World",
    short: "Accessories",
    blurb: "Covers, screen protectors, skins, cables, chargers and power banks.",
    theta: -45,
    accent: "#e2b857",
    href: "/accessories",
    sections: accessorySections,
  },
  {
    id: "mobiles",
    name: "Mobile World",
    short: "Mobiles",
    blurb: "Walk the brand wall — every phone brand SLV deals in, side by side.",
    theta: 0,
    accent: "#f6e3a6",
    href: "/mobiles",
    sections: mobileSections,
  },
  {
    id: "gadgets",
    name: "Gadget World",
    short: "Gadgets",
    blurb: "Smartwatches, earbuds, speakers, tripods, ring lights and more.",
    theta: 45,
    accent: "#7fe0b0",
    href: "/gadgets",
    sections: gadgetSections,
  },
  {
    id: "offers",
    name: "Offers & New Arrivals",
    short: "Offers",
    blurb: "Latest launches, best sellers, special offers and combo deals.",
    theta: 90,
    accent: "#ffcf5c",
    href: "/offers",
    sections: offerSections,
  },
];

export const departmentById = (id: string | null | undefined) =>
  DEPARTMENTS.find((d) => d.id === id);

export const sectionById = (dept: Department | undefined, id: string | null | undefined) =>
  dept?.sections.find((s) => s.id === id);

/** The conventional page that shows the same content as a showroom section. */
export function sectionHref(dept: Department, section: Section) {
  switch (section.kind) {
    case "brand":
      return `/brands/${section.id}`;
    case "category":
      return `${dept.href}?category=${section.id}`;
    case "service":
      return `/repairs/book?service=${section.id}`;
    case "collection":
      return section.id === "special-offers" ? "/offers" : `/${section.id}`;
  }
}

/**
 * Business facts for SLV. Everything here comes from the shop's own signage,
 * visiting card and the owner's brief — nothing is invented. Values the admin
 * can change (hours, policies, delivery slabs) are loaded from the API instead.
 */
export const SITE = {
  brand: "SLV and pro by Ramana",
  shortName: "SLV Mobiles",
  legalName: "Sri Lakshmi Venkateshwara Mobile Services Centre",
  tagline: "Enter the future of mobile shopping",
  blurb:
    "Mobile sales, accessories, gadgets and repairs — step inside the SLV virtual showroom.",
  address: {
    line1: "R.N.S. Colony, Near Bus Stop",
    area: "Boduppal",
    city: "Hyderabad",
    state: "Telangana",
    country: "India",
  },
  phones: ["7893246940", "7075945454"],
  mapsUrl: "https://maps.app.goo.gl/yn9ffUK4e1r7xDo27?g_st=aw",
  whatsappNumber: "917893246940",
} as const;

export const addressLine = `${SITE.address.line1}, ${SITE.address.area}, ${SITE.address.city}, ${SITE.address.state}`;

export const telHref = (phone: string) => `tel:+91${phone}`;

export const whatsappHref = (message?: string) =>
  `https://wa.me/${SITE.whatsappNumber}${
    message ? `?text=${encodeURIComponent(message)}` : ""
  }`;

export const NAV_LINKS = [
  { href: "/showroom", label: "3D Showroom" },
  { href: "/products", label: "Shop" },
  { href: "/mobiles", label: "Mobiles" },
  { href: "/accessories", label: "Accessories" },
  { href: "/gadgets", label: "Gadgets" },
  { href: "/repairs", label: "Repairs" },
  { href: "/offers", label: "Offers" },
] as const;

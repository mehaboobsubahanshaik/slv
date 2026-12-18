import { money } from "@/lib/format";

export function Price({
  price,
  mrp,
  discount,
  size = "md",
}: {
  price?: number | null;
  mrp?: number | null;
  discount?: number | null;
  size?: "sm" | "md" | "lg";
}) {
  if (price === null || price === undefined) {
    return <span className="text-sm text-ink-300">Price on enquiry</span>;
  }
  const big = size === "lg" ? "text-3xl" : size === "sm" ? "text-base" : "text-lg";
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className={`font-display font-bold text-white ${big}`}>{money(price)}</span>
      {mrp && mrp > price ? <s className="text-sm text-ink-400">{money(mrp)}</s> : null}
      {discount && discount > 0 ? <span className="text-xs font-bold text-leaf-400">{discount}% off</span> : null}
    </span>
  );
}

export function DemoBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`rounded-md border border-gold-400/50 bg-gold-400/15 px-1.5 py-0.5 text-[0.6rem] font-bold uppercase tracking-widest text-gold-200 ${className}`}
      title="Sample item for demonstration — not actual SLV stock or pricing"
    >
      Demo
    </span>
  );
}

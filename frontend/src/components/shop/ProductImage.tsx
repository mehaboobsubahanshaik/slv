import { Cable, Smartphone, Watch } from "lucide-react";
import { mediaUrl } from "@/lib/api";

type Props = {
  src?: string | null;
  alt: string;
  department?: string;
  brand?: string | null;
  className?: string;
};

/**
 * Product photo, or a neutral placeholder tile when the shop has not uploaded
 * one yet (no stock photography is invented for products).
 */
export function ProductImage({ src, alt, department, brand, className = "" }: Props) {
  const url = mediaUrl(src);
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt={alt} loading="lazy" decoding="async" className={`size-full object-contain ${className}`} />
    );
  }
  const Icon = department === "accessories" ? Cable : department === "gadgets" ? Watch : Smartphone;
  return (
    <div
      className={`relative grid size-full place-items-center overflow-hidden bg-[radial-gradient(120%_90%_at_30%_10%,rgba(226,184,87,0.16),transparent_55%),radial-gradient(90%_80%_at_80%_100%,rgba(31,165,106,0.18),transparent_60%)] ${className}`}
      role="img"
      aria-label={`${alt} — photo not yet added`}
    >
      <Icon className="size-[34%] text-gold-300/70" strokeWidth={1.1} />
      {brand && (
        <span className="absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap text-[0.6rem] font-semibold uppercase tracking-[0.2em] text-ink-300">
          {brand}
        </span>
      )}
    </div>
  );
}

import { SITE } from "@/lib/site";

/**
 * The SLV diamond, redrawn as a vector from the mark on the shop's visiting
 * card and counter board: white diamond, blue chevron above the letters,
 * orange and blue chevrons below.
 */
export function LogoMark({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="SLV logo"
    >
      <path d="M32 2.5 61.5 32 32 61.5 2.5 32Z" fill="#fdfdfb" stroke="#e2b857" strokeWidth="2" strokeLinejoin="round" />
      <path d="M32 9 46.5 23.5h-29Z" fill="#2f5fb3" />
      <path d="M32 15 40.5 23.5h-17Z" fill="#fdfdfb" />
      <text
        x="32"
        y="38.2"
        textAnchor="middle"
        fontFamily="var(--font-sora), Arial, sans-serif"
        fontWeight="800"
        fontStyle="italic"
        fontSize="14.5"
        letterSpacing="0.4"
        fill="#34446f"
      >
        SLV
      </text>
      <path d="M17.5 42.5h29L32 57Z" fill="#f08a24" />
      <path d="M23.5 42.5h17L32 51Z" fill="#fdfdfb" />
      <path d="M27.2 42.5h9.6L32 47.3Z" fill="#2f5fb3" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={compact ? 34 : 40} />
      <span className="flex flex-col leading-none">
        <span className="font-display text-[1.15rem] font-extrabold tracking-wide text-white">
          SLV <span className="text-gold-gradient">MOBILES</span>
        </span>
        {!compact && (
          <span className="mt-1 text-[0.62rem] font-semibold uppercase tracking-[0.22em] text-ink-300">
            and pro by Ramana
          </span>
        )}
      </span>
      <span className="sr-only">{SITE.brand}</span>
    </span>
  );
}

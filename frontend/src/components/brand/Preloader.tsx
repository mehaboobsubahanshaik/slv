"use client";

import { motion } from "framer-motion";
import { LogoMark } from "./Logo";

/** SLV logo entrance shown while a 3D scene loads. */
export function Preloader({ note }: { note?: string }) {
  return (
    <motion.div
      className="absolute inset-0 z-40 grid place-items-center bg-ink-950"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.7, ease: "easeInOut" } }}
    >
      <div className="flex flex-col items-center">
        <div className="relative grid place-items-center">
          <span className="absolute size-28 animate-pulse-ring rounded-full border border-gold-400/60" />
          <span className="absolute size-28 animate-pulse-ring rounded-full border border-leaf-400/40 [animation-delay:0.9s]" />
          <motion.div
            initial={{ scale: 0.4, rotate: -90, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          >
            <LogoMark size={92} />
          </motion.div>
        </div>
        <motion.p
          className="mt-8 font-display text-2xl font-extrabold tracking-[0.18em] text-white"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.6 }}
        >
          SLV <span className="text-gold-gradient">MOBILES</span>
        </motion.p>
        <motion.p
          className="mt-2 text-[0.7rem] font-semibold uppercase tracking-[0.34em] text-ink-300"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6, duration: 0.6 }}
        >
          {note ?? "and pro by Ramana"}
        </motion.p>
        <div className="mt-8 h-px w-40 overflow-hidden bg-white/10">
          <div className="h-full w-1/2 animate-shimmer bg-gradient-to-r from-transparent via-gold-300 to-transparent bg-[length:200%_100%]" />
        </div>
      </div>
    </motion.div>
  );
}

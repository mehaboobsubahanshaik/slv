"use client";

import Link from "next/link";
import {
  Activity,
  BatteryCharging,
  Camera,
  ChevronRight,
  Cpu,
  Droplets,
  Plug,
  Smartphone,
  Volume2,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { ErrorState } from "@/components/ui/States";
import type { ServiceCategory } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const ICONS: Record<string, LucideIcon> = {
  "screen-replacement": Smartphone,
  "battery-replacement": BatteryCharging,
  "charging-port-repair": Plug,
  "speaker-microphone-repair": Volume2,
  "camera-repair": Camera,
  "software-troubleshooting": Cpu,
  "water-damage-assessment": Droplets,
  "mobile-diagnostics": Activity,
  "general-servicing": Wrench,
};

/** The repair services the shop has switched on, straight from the admin's list. */
export function ServiceGrid() {
  const { data, error, loading, reload } = useApi<ServiceCategory[]>("/api/service-categories", { ttl: 300 });

  if (loading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="card flex items-center gap-4 p-4">
            <div className="skeleton size-12 shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-4 w-3/5" />
              <div className="skeleton h-3 w-2/5" />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (error) return <ErrorState error={error} retry={reload} />;
  if (!data?.length) {
    return (
      <p className="card p-6 text-sm text-ink-300">
        The list of repair services has not been published yet. Please call the shop to ask about your repair.
      </p>
    );
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {data.map((s) => {
        const Icon = ICONS[s.slug] ?? Wrench;
        return (
          <li key={s.id}>
            <Link
              href={`/repairs/book?service=${s.slug}`}
              className="card group flex h-full items-start gap-4 p-4 transition-colors hover:border-leaf-400/50"
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-leaf-500/12 text-leaf-300">
                <Icon className="size-6" strokeWidth={1.6} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-white">{s.name}</span>
                {s.description && <span className="mt-1 block text-sm text-ink-300">{s.description}</span>}
                <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-widest text-gold-300 group-hover:text-gold-200">
                  Book this <ChevronRight className="size-3.5" />
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

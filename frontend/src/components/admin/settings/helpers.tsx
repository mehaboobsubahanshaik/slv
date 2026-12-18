"use client";

import type { ReactNode } from "react";
import { api } from "@/lib/api";
import type { AdminSettings } from "@/lib/types";
import { invalidate } from "@/lib/useApi";
import { useAction, type Body } from "../shared";

export type SectionProps = { settings: AdminSettings; onSaved: (next: AdminSettings) => void };
export type SettingsPatch = Body<"SettingsUpdateIn">;

/* The settings API returns free-form objects, so every value is read defensively. */
export const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
export const bool = (v: unknown, fallback = false): boolean => (typeof v === "boolean" ? v : fallback);
export const numText = (v: unknown): string => (typeof v === "number" && Number.isFinite(v) ? String(v) : typeof v === "string" ? v : "");
export const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Saves one or more setting groups; the backend merges each group key by key. */
export function useSave(onSaved: (next: AdminSettings) => void) {
  const { busy, run } = useAction();
  const save = async (patch: SettingsPatch, message: string) => {
    const saved = await run(() => api<AdminSettings>("/api/admin/settings", { method: "PUT", body: patch }), message);
    if (saved) {
      invalidate("/api/store"); // the public pages read these values
      onSaved(saved);
    }
    return saved;
  };
  return { busy, save };
}

export function Card({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="card p-4 sm:p-6">
      <h2 className="font-display text-lg font-bold text-white">{title}</h2>
      {description && <p className="mt-1 max-w-3xl text-sm text-ink-300">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function SaveBar({ busy, label = "Save changes" }: { busy: boolean; label?: string }) {
  return (
    <div className="mt-5 flex justify-end border-t border-white/8 pt-4">
      <button className="btn btn-gold" disabled={busy}>
        {busy ? "Saving…" : label}
      </button>
    </div>
  );
}

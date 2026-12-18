"use client";

import { useId, useState } from "react";
import { ErrorState } from "@/components/ui/States";
import { money } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { ChipTabs, type Schemas } from "./shared";

type Report = Schemas["RevenueReportOut"];

const RANGES = [
  { value: "7", label: "7 days" },
  { value: "14", label: "14 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
] as const;

const W = 720;
const H = 240;
const PAD = { top: 16, right: 12, bottom: 30, left: 12 };

const shortDate = (iso: string) => {
  const [, m, d] = iso.split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${Number(d)} ${months[Number(m) - 1] ?? ""}`;
};

/** Paid revenue per day as a bar chart drawn in SVG, with a data table for screen readers. */
export function RevenueChart() {
  const [days, setDays] = useState<(typeof RANGES)[number]["value"]>("14");
  const [focus, setFocus] = useState<number | null>(null);
  const titleId = useId();
  const { data, error, loading, reload } = useApi<Report>("/api/admin/reports/revenue", { query: { days }, auth: true });

  const series = data?.series ?? [];
  const max = Math.max(1, ...series.map((p) => p.revenue));
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const step = series.length ? innerW / series.length : innerW;
  const barW = Math.max(2, Math.min(34, step * 0.66));
  const labelEvery = Math.max(1, Math.ceil(series.length / 8));
  const active = focus !== null ? series[focus] : null;

  return (
    <section className="card p-4 sm:p-6" aria-labelledby={titleId}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={titleId} className="font-display text-lg font-bold text-white">
            Revenue
          </h2>
          <p className="mt-0.5 text-xs text-ink-300">Payments received per day (India time). Refunds are not deducted here.</p>
        </div>
        <ChipTabs options={RANGES} value={days} onChange={setDays} label="Revenue period" />
      </div>

      {error ? (
        <div className="mt-4">
          <ErrorState error={error} retry={reload} />
        </div>
      ) : loading ? (
        <div className="skeleton mt-4 h-56 w-full" role="status" aria-label="Loading revenue" />
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <p>
              <span className="font-display text-2xl font-bold text-white">{money(data?.total_revenue ?? 0)}</span>
              <span className="ml-2 text-xs text-ink-300">in the last {data?.days} days</span>
            </p>
            <p className="text-sm text-ink-300">
              <b className="text-white">{data?.total_orders ?? 0}</b> paid order{data?.total_orders === 1 ? "" : "s"}
            </p>
            <p className="ml-auto min-h-5 text-sm text-gold-200" aria-live="polite">
              {active ? `${shortDate(active.date)}: ${money(active.revenue)} · ${active.orders} order${active.orders === 1 ? "" : "s"}` : ""}
            </p>
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-auto w-full" role="img" aria-label={`Bar chart of daily revenue for the last ${data?.days} days`}>
            {[0, 0.5, 1].map((f) => (
              <line
                key={f}
                x1={PAD.left}
                x2={W - PAD.right}
                y1={PAD.top + innerH * (1 - f)}
                y2={PAD.top + innerH * (1 - f)}
                stroke="rgba(255,255,255,0.08)"
                strokeDasharray={f === 0 ? undefined : "3 5"}
              />
            ))}
            {series.map((p, i) => {
              const h = (p.revenue / max) * innerH;
              const x = PAD.left + step * i + (step - barW) / 2;
              const on = focus === i;
              return (
                <g key={p.date}>
                  <rect
                    x={x}
                    y={PAD.top + innerH - Math.max(h, p.revenue > 0 ? 2 : 0)}
                    width={barW}
                    height={Math.max(h, p.revenue > 0 ? 2 : 0)}
                    rx={Math.min(4, barW / 2)}
                    fill={on ? "#f6e3a6" : "#e2b857"}
                    opacity={on ? 1 : 0.85}
                  />
                  {/* generous invisible hit area so thin bars are easy to point at */}
                  <rect
                    x={PAD.left + step * i}
                    y={PAD.top}
                    width={step}
                    height={innerH}
                    fill="transparent"
                    tabIndex={0}
                    aria-label={`${shortDate(p.date)}: ${money(p.revenue)}, ${p.orders} orders`}
                    onMouseEnter={() => setFocus(i)}
                    onMouseLeave={() => setFocus(null)}
                    onFocus={() => setFocus(i)}
                    onBlur={() => setFocus(null)}
                  />
                  {i % labelEvery === 0 && (
                    <text x={PAD.left + step * i + step / 2} y={H - 8} textAnchor="middle" fontSize="11" fill="#9a9aa6">
                      {shortDate(p.date)}
                    </text>
                  )}
                </g>
              );
            })}
            <text x={PAD.left} y={PAD.top - 4} fontSize="11" fill="#9a9aa6">
              {money(max > 1 ? max : 0)}
            </text>
          </svg>
          {data && data.total_revenue === 0 && (
            <p className="mt-1 text-center text-xs text-ink-400">No payments were recorded in this period.</p>
          )}

          <table className="sr-only">
            <caption>Daily revenue</caption>
            <thead>
              <tr>
                <th>Date</th>
                <th>Revenue</th>
                <th>Orders</th>
              </tr>
            </thead>
            <tbody>
              {series.map((p) => (
                <tr key={p.date}>
                  <td>{p.date}</td>
                  <td>{money(p.revenue)}</td>
                  <td>{p.orders}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

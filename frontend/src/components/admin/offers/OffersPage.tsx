"use client";

import { useState } from "react";
import { AdminHeader } from "../AdminShell";
import { AdminOnly, ChipTabs } from "../shared";
import { BannersPanel } from "./BannersPanel";
import { BroadcastPanel } from "./BroadcastPanel";
import { CombosPanel } from "./CombosPanel";
import { CouponsPanel } from "./CouponsPanel";

const TABS = [
  { value: "combos", label: "Combo offers" },
  { value: "coupons", label: "Coupons" },
  { value: "banners", label: "Banners" },
  { value: "broadcast", label: "Notify customers" },
] as const;

export function OffersPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]["value"]>("combos");
  return (
    <AdminOnly>
      <AdminHeader title="Offers" description="Combo bundles, coupon codes, site banners and offer notifications." />
      <div className="mb-5">
        <ChipTabs options={TABS} value={tab} onChange={setTab} label="Offer type" />
      </div>
      {tab === "combos" && <CombosPanel />}
      {tab === "coupons" && <CouponsPanel />}
      {tab === "banners" && <BannersPanel />}
      {tab === "broadcast" && <BroadcastPanel />}
    </AdminOnly>
  );
}

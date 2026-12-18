"use client";

import { useState } from "react";
import { ErrorState, LoadingBlock } from "@/components/ui/States";
import type { AdminSettings } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { AdminHeader } from "../AdminShell";
import { AdminOnly, ChipTabs } from "../shared";
import { DeliverySection, OriginSection } from "./DeliverySections";
import { ConnectionsSection, FaqsSection, PaymentsServicesSection, PoliciesSection, StoreInfoSection } from "./StoreSections";

const TABS = [
  { value: "shop", label: "Shop details" },
  { value: "delivery", label: "Delivery" },
  { value: "payments", label: "Payments & services" },
  { value: "policies", label: "Policies" },
  { value: "faqs", label: "FAQs" },
  { value: "connections", label: "Connections" },
] as const;

function Settings() {
  const { data, error, loading, reload, mutate } = useApi<AdminSettings>("/api/admin/settings", { auth: true });
  const [tab, setTab] = useState<(typeof TABS)[number]["value"]>("shop");

  return (
    <>
      <AdminHeader title="Settings" description="Shop details, delivery charges, payment options, policies and FAQs. Each section is saved on its own." />
      {error ? (
        <ErrorState error={error} retry={reload} />
      ) : loading || !data ? (
        <LoadingBlock label="Loading settings…" />
      ) : (
        <>
          <div className="mb-5">
            <ChipTabs options={TABS} value={tab} onChange={setTab} label="Settings section" />
          </div>
          {/* every section stays mounted so unsaved typing survives switching tabs */}
          <div hidden={tab !== "shop"}>
            <StoreInfoSection settings={data} onSaved={mutate} />
          </div>
          <div hidden={tab !== "delivery"} className="space-y-5">
            <DeliverySection settings={data} onSaved={mutate} />
            <OriginSection settings={data} onSaved={mutate} />
          </div>
          <div hidden={tab !== "payments"}>
            <PaymentsServicesSection settings={data} onSaved={mutate} />
          </div>
          <div hidden={tab !== "policies"}>
            <PoliciesSection settings={data} onSaved={mutate} />
          </div>
          <div hidden={tab !== "faqs"}>
            <FaqsSection settings={data} onSaved={mutate} />
          </div>
          <div hidden={tab !== "connections"}>
            <ConnectionsSection settings={data} />
          </div>
        </>
      )}
    </>
  );
}

export function SettingsPage() {
  return (
    <AdminOnly>
      <Settings />
    </AdminOnly>
  );
}

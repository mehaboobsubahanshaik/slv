import type { Metadata } from "next";
import { PolicyView } from "@/components/support/ShopInfo";
import { PageHeader, PageShell } from "@/components/ui/Page";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPolicyPage() {
  return (
    <PageShell narrow>
      <PageHeader eyebrow="Policies" title="Privacy policy" description="How the shop handles the details you share with it." />
      <PolicyView parts={[{ key: "privacy", title: "Privacy policy" }]} />
    </PageShell>
  );
}

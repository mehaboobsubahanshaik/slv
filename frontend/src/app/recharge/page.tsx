import type { Metadata } from "next";
import { Info } from "lucide-react";
import { RechargeForm } from "@/components/support/forms";
import { PageHeader, PageShell, Section } from "@/components/ui/Page";

export const metadata: Metadata = {
  title: "Recharge enquiry",
  description: "Send a mobile recharge request to SLV Mobiles. The shop contacts you to complete it — no payment is taken online.",
};

export default function RechargePage() {
  return (
    <PageShell narrow>
      <PageHeader
        eyebrow="Recharge"
        title="Recharge enquiry"
        description="Tell the shop which number and operator you need recharged. The shop contacts you and completes it in person or by phone."
      />
      <div className="mb-5 flex items-start gap-3 rounded-2xl border border-gold-400/40 bg-gold-400/10 p-4 text-sm text-gold-100" role="note">
        <Info className="mt-0.5 size-5 shrink-0 text-gold-300" />
        <p>
          <b className="font-semibold text-white">This is a request, not an online recharge.</b> Nothing is recharged and no
          money is collected through this website. The number is recharged only after the shop has spoken to you.
        </p>
      </div>
      <Section>
        <RechargeForm />
      </Section>
    </PageShell>
  );
}

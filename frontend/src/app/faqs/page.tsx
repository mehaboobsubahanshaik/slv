import type { Metadata } from "next";
import Link from "next/link";
import { FaqList } from "@/components/support/ShopInfo";
import { PageHeader, PageShell } from "@/components/ui/Page";

export const metadata: Metadata = {
  title: "FAQs",
  description: "Answers from SLV Mobiles to common questions about orders, delivery, repairs and payments.",
};

export default function FaqsPage() {
  return (
    <PageShell narrow>
      <PageHeader
        eyebrow="Help"
        title="Frequently asked questions"
        description="Answers written by the shop."
        actions={
          <Link href="/contact" className="btn btn-outline">
            Ask a question
          </Link>
        }
      />
      <FaqList />
    </PageShell>
  );
}

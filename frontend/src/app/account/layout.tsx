import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { AccountFrame } from "@/components/account/AccountFrame";
import { PageShell } from "@/components/ui/Page";
import { LoadingBlock } from "@/components/ui/States";

export const metadata: Metadata = {
  title: "My account",
  robots: { index: false, follow: false },
};

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <PageShell>
      {/* the frame reads the current path and the session, so it renders on the client */}
      <Suspense fallback={<LoadingBlock label="Loading your account…" />}>
        <AccountFrame>{children}</AccountFrame>
      </Suspense>
    </PageShell>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginCard } from "@/components/auth/LoginCard";
import { PageShell } from "@/components/ui/Page";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <PageShell narrow>
      <Suspense fallback={<div className="skeleton mx-auto h-80 max-w-md" />}>
        <LoginCard />
      </Suspense>
    </PageShell>
  );
}

import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/AdminShell";
import { LoadingBlock } from "@/components/ui/States";

export const metadata: Metadata = {
  title: "Shop admin",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  // The shell reads the current path (and pages read params), so it sits in a
  // Suspense boundary: required for prerendering routes with dynamic segments.
  return (
    <Suspense fallback={<LoadingBlock className="min-h-svh" label="Opening the admin area…" />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}

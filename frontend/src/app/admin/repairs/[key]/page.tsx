import { Suspense } from "react";
import { RepairDetail } from "@/components/admin/repairs/RepairDetail";
import { LoadingBlock } from "@/components/ui/States";

// Staff-only page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export default function AdminRepairPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading repair…" />}>
      <RepairDetail />
    </Suspense>
  );
}

import { Suspense } from "react";
import { CataloguePage } from "@/components/admin/catalogue/CataloguePage";
import { LoadingBlock } from "@/components/ui/States";

// Staff-only page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export default function AdminCataloguePage() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <CataloguePage />
    </Suspense>
  );
}

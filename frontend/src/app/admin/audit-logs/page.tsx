import { AuditLogsPage } from "@/components/admin/system/AuditLogsPage";

// Staff-only page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export default function Page() {
  return <AuditLogsPage />;
}

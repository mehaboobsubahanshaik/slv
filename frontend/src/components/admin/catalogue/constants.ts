/** Mirrors backend DeviceStatus. "On hold" in the UI is the awaiting_verification status. */
export const DEVICE_STATUSES = ["discovered", "awaiting_verification", "approved", "rejected"] as const;

export const DEVICE_LABELS: Record<string, string> = {
  discovered: "Discovered",
  awaiting_verification: "Awaiting verification",
  approved: "Approved",
  rejected: "Rejected",
};

/** tone keys understood by StatusBadge */
export const DEVICE_TONE: Record<string, string> = {
  discovered: "discovered",
  awaiting_verification: "awaiting_verification",
  approved: "approved",
  rejected: "rejected",
};

export const SYNC_TONE: Record<string, string> = {
  success: "success",
  partial: "pending",
  failed: "failed",
  not_configured: "inactive",
};

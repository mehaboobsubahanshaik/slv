/** Mirrors backend RepairStatus / STATUS_LABELS (app/api/routes/repairs.py). */
export const REPAIR_STATUSES = [
  "booking_received",
  "device_received",
  "diagnosis_in_progress",
  "estimate_shared",
  "customer_approval_pending",
  "repair_in_progress",
  "repair_completed",
  "ready_for_pickup",
  "delivered",
  "cancelled",
] as const;

export const REPAIR_LABELS: Record<string, string> = {
  booking_received: "Booking received",
  device_received: "Device received",
  diagnosis_in_progress: "Diagnosis in progress",
  estimate_shared: "Estimate shared",
  customer_approval_pending: "Customer approval pending",
  repair_in_progress: "Repair in progress",
  repair_completed: "Repair completed",
  ready_for_pickup: "Ready for pickup",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const REPAIR_TONE: Record<string, string> = {
  booking_received: "pending",
  device_received: "processing",
  diagnosis_in_progress: "processing",
  estimate_shared: "pending",
  customer_approval_pending: "pending",
  repair_in_progress: "processing",
  repair_completed: "confirmed",
  ready_for_pickup: "ready_for_pickup",
  delivered: "delivered",
  cancelled: "cancelled",
};

export const serviceModeLabel = (m: string) => (m === "pickup_drop" ? "Pickup & drop" : m === "store_visit" ? "Store visit" : m);

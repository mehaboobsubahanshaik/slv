/** Values mirror backend/app/models/enums.py and services/orders.py (STAFF_SETTABLE). */
export const ORDER_STATUSES = [
  "pending_payment",
  "placed",
  "confirmed",
  "packed",
  "dispatched",
  "out_for_delivery",
  "ready_for_pickup",
  "delivered",
  "cancelled",
  "refunded",
] as const;

export const ORDER_OPEN = ["placed", "confirmed", "packed", "dispatched", "out_for_delivery", "ready_for_pickup"] as const;

const STAFF_SETTABLE = ["placed", "confirmed", "packed", "dispatched", "out_for_delivery", "ready_for_pickup", "delivered", "cancelled"] as const;

export const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded", "cancelled"] as const;
export const DELIVERY_STATUSES = ["pending", "assigned", "dispatched", "out_for_delivery", "delivered", "failed", "cancelled"] as const;

export const ORDER_LABELS: Record<string, string> = {
  pending_payment: "Awaiting payment",
  placed: "Placed",
  confirmed: "Confirmed",
  packed: "Packed",
  dispatched: "Dispatched",
  out_for_delivery: "Out for delivery",
  ready_for_pickup: "Ready for pickup",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export const paymentMethodLabel = (m: string) => (m === "cod" ? "Pay at store / on delivery" : m === "online" ? "Online payment" : m);
export const fulfilmentLabel = (f: string) => (f === "store_pickup" ? "Store pickup" : f === "delivery" ? "Home delivery" : f);

/** Statuses the backend will accept next for this order (same rules as order_service.set_status). */
export function nextStatuses(order: { status: string; fulfilment: string }): string[] {
  if (order.status === "cancelled" || order.status === "refunded") return [];
  if (order.status === "pending_payment") return ["placed", "cancelled"];
  return STAFF_SETTABLE.filter((s) => {
    if (s === order.status) return false;
    if (s === "cancelled" && order.status === "delivered") return false; // delivered orders are refunded, not cancelled
    if ((s === "dispatched" || s === "out_for_delivery") && order.fulfilment !== "delivery") return false;
    if (s === "ready_for_pickup" && order.fulfilment !== "store_pickup") return false;
    return true;
  });
}

from enum import StrEnum


class Role(StrEnum):
    customer = "customer"
    staff = "staff"
    admin = "admin"


class Department(StrEnum):
    mobiles = "mobiles"
    accessories = "accessories"
    gadgets = "gadgets"


class ProductStatus(StrEnum):
    discovered = "discovered"
    awaiting_verification = "awaiting_verification"
    approved = "approved"          # approved catalogue entry, not (yet) on sale
    available = "available"        # on sale
    out_of_stock = "out_of_stock"
    discontinued = "discontinued"


PUBLIC_PRODUCT_STATUSES = (
    ProductStatus.approved.value,
    ProductStatus.available.value,
    ProductStatus.out_of_stock.value,
)


class DeviceStatus(StrEnum):
    discovered = "discovered"
    awaiting_verification = "awaiting_verification"
    approved = "approved"
    rejected = "rejected"


class OrderStatus(StrEnum):
    pending_payment = "pending_payment"
    placed = "placed"
    confirmed = "confirmed"
    packed = "packed"
    dispatched = "dispatched"
    out_for_delivery = "out_for_delivery"
    ready_for_pickup = "ready_for_pickup"
    delivered = "delivered"
    cancelled = "cancelled"
    refunded = "refunded"


ORDER_OPEN_STATUSES = (
    OrderStatus.pending_payment.value,
    OrderStatus.placed.value,
    OrderStatus.confirmed.value,
    OrderStatus.packed.value,
    OrderStatus.dispatched.value,
    OrderStatus.out_for_delivery.value,
    OrderStatus.ready_for_pickup.value,
)
ORDER_CUSTOMER_CANCELLABLE = (
    OrderStatus.pending_payment.value,
    OrderStatus.placed.value,
    OrderStatus.confirmed.value,
)


class PaymentStatus(StrEnum):
    pending = "pending"
    paid = "paid"
    failed = "failed"
    refunded = "refunded"
    cancelled = "cancelled"  # order cancelled / expired before any money was taken


class PaymentMethod(StrEnum):
    online = "online"
    cod = "cod"


class Fulfilment(StrEnum):
    delivery = "delivery"
    store_pickup = "store_pickup"


class DeliveryStatus(StrEnum):
    pending = "pending"
    assigned = "assigned"
    dispatched = "dispatched"
    out_for_delivery = "out_for_delivery"
    delivered = "delivered"
    failed = "failed"
    cancelled = "cancelled"


class RepairStatus(StrEnum):
    booking_received = "booking_received"
    device_received = "device_received"
    diagnosis_in_progress = "diagnosis_in_progress"
    estimate_shared = "estimate_shared"
    customer_approval_pending = "customer_approval_pending"
    repair_in_progress = "repair_in_progress"
    repair_completed = "repair_completed"
    ready_for_pickup = "ready_for_pickup"
    delivered = "delivered"
    cancelled = "cancelled"


REPAIR_CLOSED_STATUSES = (RepairStatus.delivered.value, RepairStatus.cancelled.value)


class ServiceMode(StrEnum):
    store_visit = "store_visit"
    pickup_drop = "pickup_drop"


class DiscountType(StrEnum):
    percent = "percent"
    fixed = "fixed"


class SyncStatus(StrEnum):
    success = "success"
    partial = "partial"
    failed = "failed"
    not_configured = "not_configured"


class EnquiryType(StrEnum):
    contact = "contact"
    feedback = "feedback"
    recharge = "recharge"
    product = "product"
    delivery = "delivery"

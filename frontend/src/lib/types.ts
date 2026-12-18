import type { components } from "./api-types";

/** Friendly names for the backend schemas (generated from backend/openapi.json). */
type S = components["schemas"];

export type Store = S["StoreOut"];
export type Brand = S["BrandOut"];
export type Category = S["CategoryOut"];
export type ServiceCategory = S["ServiceCategoryOut"];
export type ProductListItem = S["ProductListItem"];
export type ProductDetail = S["ProductDetail"];
export type Variant = S["VariantOut"];
export type ProductPage = S["Page_ProductListItem_"];
export type Cart = S["CartOut"];
export type CartItem = S["CartItemOut"];
export type Combo = S["ComboOut"];
export type Wishlist = S["WishlistOut"];
export type Me = S["MeOut"];
export type User = S["UserOut"];
export type Address = S["AddressOut"];
export type AddressIn = S["AddressIn"];
export type DeliveryQuote = S["DeliveryQuoteOut"];
export type OrderPreview = S["OrderPreviewOut"];
export type Order = S["OrderOut"];
export type OrderSummary = S["OrderSummaryOut"];
export type OrderTrack = S["OrderTrackOut"];
export type PaymentCreate = S["PaymentCreateOut"];
export type Repair = S["RepairOut"];
export type RepairTrack = S["RepairTrackOut"];
export type NotificationList = S["NotificationListOut"];
export type Device = S["DeviceOut"];
export type DeviceDetail = S["DeviceDetailOut"];
export type ProductCompare = S["ProductCompareOut"];
export type Review = S["ReviewOut"];
export type Dashboard = S["DashboardOut"];
export type AdminProduct = S["AdminProductOut"];
export type AdminVariant = S["AdminVariantOut"];
export type AdminSettings = S["SettingsOut"];
export type SyncLog = S["SyncLogOut"];
export type Enquiry = S["EnquiryOut"];
export type Coupon = S["CouponOut"];
export type AdminUser = S["AdminUserOut"];
export type AuditLog = S["AuditLogOut"];
export type Banner = S["BannerOut"];
export type Schemas = S;

export type Paged<T> = { items: T[]; total: number; page: number; page_size: number };

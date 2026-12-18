"""Import every model so Base.metadata is complete (Alembic autogenerate + create_all)."""
from app.models.base import Base  # noqa: F401
from app.models.catalogue import (  # noqa: F401
    Brand,
    CatalogueSyncLog,
    Category,
    DeviceSpecification,
    DeviceVariant,
    GlobalDevice,
    ServiceCategory,
)
from app.models.commerce import (  # noqa: F401
    Banner,
    Cart,
    CartItem,
    Combo,
    ComboItem,
    Coupon,
    Wishlist,
    WishlistItem,
)
from app.models.misc import AuditLog, Enquiry, Notification, StoreSetting  # noqa: F401
from app.models.order import Delivery, Order, OrderItem, Payment, Refund  # noqa: F401
from app.models.product import (  # noqa: F401
    Inventory,
    PriceHistory,
    Product,
    ProductImage,
    ProductSource,
    ProductVariant,
    Review,
)
from app.models.repair import RepairRequest, RepairUpdate  # noqa: F401
from app.models.user import AdminUser, CustomerAddress, CustomerProfile, User  # noqa: F401

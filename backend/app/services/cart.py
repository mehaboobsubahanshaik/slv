"""Server-side cart: every total is computed here from database prices, never from client input."""
from dataclasses import dataclass, field
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.utils import money, now_utc
from app.models.commerce import Cart, CartItem, Combo, Coupon
from app.models.enums import DiscountType, ProductStatus
from app.models.product import Product, ProductVariant
from app.models.user import User

ZERO = Decimal("0.00")
MAX_QTY_PER_LINE = 20


@dataclass
class Line:
    item: CartItem
    variant: ProductVariant
    product: Product
    quantity: int
    unit_price: Decimal
    mrp: Decimal
    line_total: Decimal
    available: bool
    issue: str | None


@dataclass
class CouponResult:
    code: str
    valid: bool
    discount: Decimal
    message: str
    coupon: Coupon | None = None


@dataclass
class ComboResult:
    combo: Combo
    sets: int
    discount: Decimal


@dataclass
class CartComputation:
    cart: Cart | None
    lines: list[Line] = field(default_factory=list)
    subtotal: Decimal = ZERO
    mrp_total: Decimal = ZERO
    combo_discount: Decimal = ZERO
    combos: list[ComboResult] = field(default_factory=list)
    coupon: CouponResult | None = None
    coupon_discount: Decimal = ZERO

    @property
    def total_before_delivery(self) -> Decimal:
        return max(ZERO, self.subtotal - self.combo_discount - self.coupon_discount)

    @property
    def has_issues(self) -> bool:
        return any(l.issue for l in self.lines)

    @property
    def item_count(self) -> int:
        return sum(l.quantity for l in self.lines)


def preload_products(db: Session, product_ids: set[int]) -> None:
    """Bring products (with variants / images) into the identity map in one go to avoid N+1 lazy loads."""
    if product_ids:
        db.scalars(select(Product).where(Product.id.in_(product_ids))).unique().all()


def get_cart(db: Session, user: User, create: bool = False) -> Cart | None:
    cart = db.scalars(select(Cart).where(Cart.user_id == user.id)).unique().first()
    if cart is None and create:
        cart = Cart(user_id=user.id)
        db.add(cart)
        db.flush()
    return cart


def line_issue(variant: ProductVariant, product: Product, quantity: int) -> str | None:
    if product.status == ProductStatus.out_of_stock.value and variant.is_active:
        return "Out of stock"
    if not product.purchasable or not variant.is_active:
        return "This item is no longer available for purchase"
    if variant.stock <= 0:
        return "Out of stock"
    if quantity > variant.stock:
        return f"Only {variant.stock} left in stock"
    return None


def combo_base_and_discount(combo: Combo, sets: int = 1) -> tuple[Decimal, Decimal]:
    base = sum((ci.variant.price * ci.quantity for ci in combo.items), ZERO) * sets
    if combo.discount_type == DiscountType.percent.value:
        discount = money(base * combo.discount_value / Decimal(100))
    else:
        discount = money(min(combo.discount_value * sets, base))
    return money(base), discount


def evaluate_coupon(db: Session, code: str | None, amount: Decimal, lock: bool = False) -> CouponResult | None:
    if not code:
        return None
    code = code.strip().upper()
    stmt = select(Coupon).where(Coupon.code == code)
    if lock:
        stmt = stmt.with_for_update()
    coupon = db.scalars(stmt).first()
    now = now_utc()
    if coupon is None or not coupon.is_active:
        return CouponResult(code, False, ZERO, "This coupon code is not valid")
    if coupon.starts_at and coupon.starts_at > now:
        return CouponResult(code, False, ZERO, "This coupon is not active yet", coupon)
    if coupon.ends_at and coupon.ends_at < now:
        return CouponResult(code, False, ZERO, "This coupon has expired", coupon)
    if coupon.usage_limit is not None and coupon.used_count >= coupon.usage_limit:
        return CouponResult(code, False, ZERO, "This coupon has reached its usage limit", coupon)
    if amount < coupon.min_order_amount:
        return CouponResult(
            code, False, ZERO, f"Add items worth ₹{coupon.min_order_amount:.0f} or more to use this coupon", coupon
        )
    if coupon.discount_type == DiscountType.percent.value:
        discount = amount * coupon.discount_value / Decimal(100)
        if coupon.max_discount is not None:
            discount = min(discount, coupon.max_discount)
    else:
        discount = coupon.discount_value
    discount = money(min(discount, amount))
    return CouponResult(code, True, discount, f"Coupon applied — you save ₹{discount:.2f}", coupon)


def compute(db: Session, cart: Cart | None, lock_coupon: bool = False) -> CartComputation:
    comp = CartComputation(cart=cart)
    if cart is None or not cart.items:
        return comp
    preload_products(db, {i.variant.product_id for i in cart.items})

    for item in cart.items:
        variant = item.variant
        product = variant.product
        issue = line_issue(variant, product, item.quantity)
        comp.lines.append(
            Line(
                item=item,
                variant=variant,
                product=product,
                quantity=item.quantity,
                unit_price=variant.price,
                mrp=variant.mrp,
                line_total=money(variant.price * item.quantity),
                available=issue is None,
                issue=issue,
            )
        )
    comp.subtotal = money(sum((l.line_total for l in comp.lines), ZERO))
    comp.mrp_total = money(sum((l.mrp * l.quantity for l in comp.lines), ZERO))

    # Combo discounts: a combo applies once per complete set of its items carrying that combo tag.
    combo_ids = {l.item.combo_id for l in comp.lines if l.item.combo_id}
    if combo_ids:
        combos = db.scalars(select(Combo).where(Combo.id.in_(combo_ids))).unique().all()
        for combo in combos:
            if not combo.is_live or not combo.items:
                continue
            tagged = {l.variant.id: l.quantity for l in comp.lines if l.item.combo_id == combo.id}
            sets = min((tagged.get(ci.variant_id, 0) // ci.quantity for ci in combo.items), default=0)
            if sets < 1:
                continue
            _, discount = combo_base_and_discount(combo, sets)
            if discount > ZERO:
                comp.combos.append(ComboResult(combo=combo, sets=sets, discount=discount))
        comp.combo_discount = money(sum((c.discount for c in comp.combos), ZERO))

    if cart.coupon_code:
        comp.coupon = evaluate_coupon(db, cart.coupon_code, comp.subtotal - comp.combo_discount, lock=lock_coupon)
        if comp.coupon and comp.coupon.valid:
            comp.coupon_discount = comp.coupon.discount
    return comp


def to_out(comp: CartComputation) -> dict:
    items = []
    for l in comp.lines:
        p, v = l.product, l.variant
        items.append(
            {
                "id": l.item.id,
                "variant_id": v.id,
                "product_id": p.id,
                "product_slug": p.slug,
                "product_name": p.name,
                "brand_name": p.brand.name if p.brand else None,
                "department": p.department,
                "variant_label": v.label,
                "sku": v.sku,
                "image_url": p.image_url,
                "unit_price": float(l.unit_price),
                "mrp": float(l.mrp),
                "quantity": l.quantity,
                "line_total": float(l.line_total),
                "stock": v.stock,
                "available": l.available,
                "combo_id": l.item.combo_id,
                "is_demo": p.is_demo,
                "issue": l.issue,
            }
        )
    return {
        "id": comp.cart.id if comp.cart else None,
        "items": items,
        "item_count": comp.item_count,
        "subtotal": float(comp.subtotal),
        "mrp_total": float(comp.mrp_total),
        "savings": float(max(ZERO, comp.mrp_total - comp.subtotal) + comp.combo_discount + comp.coupon_discount),
        "combo_discount": float(comp.combo_discount),
        "combos": [
            {"combo_id": c.combo.id, "name": c.combo.name, "sets": c.sets, "discount": float(c.discount)}
            for c in comp.combos
        ],
        "coupon": (
            {
                "code": comp.coupon.code,
                "valid": comp.coupon.valid,
                "discount": float(comp.coupon.discount),
                "message": comp.coupon.message,
            }
            if comp.coupon
            else None
        ),
        "coupon_discount": float(comp.coupon_discount),
        "total_before_delivery": float(comp.total_before_delivery),
        "has_issues": comp.has_issues,
    }


def add_item(db: Session, cart: Cart, variant: ProductVariant, quantity: int, combo_id: int | None = None) -> CartItem:
    existing = next(
        (i for i in cart.items if i.variant_id == variant.id and i.combo_id == combo_id), None
    )
    if existing:
        existing.quantity = min(MAX_QTY_PER_LINE, existing.quantity + quantity)
        return existing
    item = CartItem(cart_id=cart.id, variant_id=variant.id, quantity=min(MAX_QTY_PER_LINE, quantity), combo_id=combo_id)
    item.variant = variant
    cart.items.append(item)
    return item


def combo_out(combo: Combo) -> dict:
    base, discount = combo_base_and_discount(combo, 1)
    items = []
    available = combo.is_live
    for ci in combo.items:
        v = ci.variant
        p = v.product
        ok = p.purchasable and v.is_active and v.stock >= ci.quantity
        available = available and ok
        items.append(
            {
                "variant_id": v.id,
                "product_id": p.id,
                "product_slug": p.slug,
                "product_name": p.name,
                "variant_label": v.label,
                "image_url": p.image_url,
                "quantity": ci.quantity,
                "unit_price": float(v.price),
                "in_stock": ok,
            }
        )
    return {
        "id": combo.id,
        "name": combo.name,
        "slug": combo.slug,
        "description": combo.description,
        "discount_type": combo.discount_type,
        "discount_value": float(combo.discount_value),
        "items": items,
        "original_total": float(base),
        "combo_price": float(base - discount),
        "savings": float(discount),
        "available": bool(available and items),
        "is_active": combo.is_active,
        "is_demo": combo.is_demo,
        "starts_at": combo.starts_at,
        "ends_at": combo.ends_at,
    }

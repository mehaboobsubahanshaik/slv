from fastapi import APIRouter, File, HTTPException, Query, Request, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.routes.products import build_listing, get_product_or_404, rating_summary
from app.core.deps import AdminUserDep, DbSession, StaffUser
from app.core.utils import money, now_utc, random_code, slugify
from app.models.catalogue import Brand, Category, ServiceCategory
from app.models.enums import ProductStatus
from app.models.product import (
    Inventory,
    PriceHistory,
    Product,
    ProductImage,
    ProductSource,
    ProductVariant,
)
from app.schemas.catalogue import (
    BrandIn,
    BrandOut,
    CategoryIn,
    CategoryOut,
    ServiceCategoryIn,
    ServiceCategoryOut,
)
from app.schemas.common import Message, Page
from app.schemas.product import (
    AdminProductOut,
    AdminVariantOut,
    ImageOut,
    ImageUpdateIn,
    ImageUrlIn,
    InventoryIn,
    ProductIn,
    ProductUpdateIn,
    VariantIn,
    VariantUpdateIn,
)
from app.schemas.repair import UploadOut
from app.services import audit, storage

router = APIRouter(prefix="/api/admin", tags=["admin: products"])


# ------------------------------------------------------------------ helpers
def unique_slug(db: Session, model, base: str, exclude_id: int | None = None) -> str:
    base = slugify(base)[:200]
    candidate, n = base, 2
    while True:
        stmt = select(model.id).where(model.slug == candidate)
        if exclude_id is not None:
            stmt = stmt.where(model.id != exclude_id)
        if db.scalar(stmt) is None:
            return candidate
        candidate = f"{base}-{n}"
        n += 1


def admin_product_out(db: Session, product: Product) -> AdminProductOut:
    out = AdminProductOut.model_validate(product)
    out.variants = [AdminVariantOut.model_validate(v) for v in product.variants]
    out.rating = rating_summary(db, product.id)
    return out


def _check_refs(db: Session, brand_id: int | None, category_id: int | None, department: str | None) -> None:
    if brand_id is not None and db.get(Brand, brand_id) is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Brand not found")
    if category_id is not None:
        category = db.get(Category, category_id)
        if category is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Category not found")
        if department and category.department != department:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, f"Category '{category.name}' belongs to {category.department}"
            )


def _new_variant(db: Session, product: Product, data: VariantIn, actor_id: int | None) -> ProductVariant:
    sku = (data.sku or "").strip() or f"SLV-{product.id}-{random_code(5)}"
    if db.scalar(select(ProductVariant.id).where(ProductVariant.sku == sku)) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, f"SKU '{sku}' is already in use")
    variant = ProductVariant(
        sku=sku, colour=data.colour, ram=data.ram, storage=data.storage, mrp=money(data.mrp),
        price=money(data.price), is_default=data.is_default, is_active=data.is_active,
    )
    variant.inventory = Inventory(quantity=data.stock, low_stock_threshold=data.low_stock_threshold)
    product.variants.append(variant)
    db.flush()
    db.add(PriceHistory(variant_id=variant.id, mrp=variant.mrp, price=variant.price, changed_by=actor_id))
    return variant


def _single_default(product: Product, keep: ProductVariant | None = None) -> None:
    active = [v for v in product.variants if v.is_active]
    if keep is not None and keep.is_default:
        for v in product.variants:
            if v is not keep:
                v.is_default = False
    elif active and not any(v.is_default for v in active):
        active[0].is_default = True


def _guard_sellable(product: Product) -> None:
    """A product may only be 'available' when it has at least one active, priced variant."""
    if product.status in (ProductStatus.available.value, ProductStatus.out_of_stock.value):
        if not product.active_variants:
            raise HTTPException(
                status.HTTP_409_CONFLICT, "Add at least one variant with a price before putting this product on sale"
            )
        if product.status == ProductStatus.available.value and product.total_stock <= 0:
            product.status = ProductStatus.out_of_stock.value
        elif product.status == ProductStatus.out_of_stock.value and product.total_stock > 0:
            product.status = ProductStatus.available.value


# ------------------------------------------------------------------ products
@router.get("/products", response_model=Page[AdminProductOut])
def admin_list_products(
    user: StaffUser,
    db: DbSession,
    status_filter: str | None = Query(None, alias="status"),
    department: str | None = None,
    brand: str | None = None,
    category: str | None = None,
    q: str | None = None,
    is_demo: bool | None = None,
    include_archived: bool = False,
    sort: str = "latest",
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
):
    statuses = [s.strip() for s in status_filter.split(",")] if status_filter else None
    items, total = build_listing(
        db, statuses=statuses, include_archived=include_archived, department=department, brand=brand,
        category=category, q=q, is_demo=is_demo, sort=sort, page=page, page_size=page_size,
    )
    out = []
    for p in items:
        row = AdminProductOut.model_validate(p)
        row.variants = [AdminVariantOut.model_validate(v) for v in p.variants]
        out.append(row)
    return Page[AdminProductOut](items=out, total=total, page=page, page_size=page_size)


@router.post("/products", response_model=AdminProductOut, status_code=status.HTTP_201_CREATED)
def admin_create_product(payload: ProductIn, request: Request, user: AdminUserDep, db: DbSession):
    _check_refs(db, payload.brand_id, payload.category_id, payload.department)
    product = Product(
        name=payload.name.strip(),
        slug=unique_slug(db, Product, payload.slug or payload.name),
        brand_id=payload.brand_id,
        category_id=payload.category_id,
        department=payload.department,
        model=payload.model,
        description=payload.description,
        specs=payload.specs,
        warranty=payload.warranty,
        status=payload.status,
        is_featured=payload.is_featured,
        is_new_arrival=payload.is_new_arrival,
        global_device_id=payload.global_device_id,
    )
    db.add(product)
    db.flush()
    for variant_in in payload.variants:
        _new_variant(db, product, variant_in, user.id)
    _single_default(product)
    for index, url in enumerate(payload.image_urls):
        product.images.append(ProductImage(url=url, sort_order=index, is_primary=index == 0))
    product.sources.append(ProductSource(source_type="admin", source_name=user.email, verified=True, last_checked_at=now_utc()))
    _guard_sellable(product)
    audit.record(db, user, "product.create", "product", product.id, {"name": product.name, "status": product.status}, request)
    db.commit()
    db.refresh(product)
    return admin_product_out(db, product)


@router.get("/products/{product_id}", response_model=AdminProductOut)
def admin_get_product(product_id: int, user: StaffUser, db: DbSession):
    return admin_product_out(db, get_product_or_404(db, str(product_id), public_only=False))


@router.put("/products/{product_id}", response_model=AdminProductOut)
def admin_update_product(product_id: int, payload: ProductUpdateIn, request: Request, user: AdminUserDep, db: DbSession):
    product = get_product_or_404(db, str(product_id), public_only=False)
    data = payload.model_dump(exclude_unset=True)
    _check_refs(db, data.get("brand_id"), data.get("category_id"), data.get("department") or product.department)
    if "slug" in data and data["slug"]:
        data["slug"] = unique_slug(db, Product, data["slug"], exclude_id=product.id)
    else:
        data.pop("slug", None)
    for key, value in data.items():
        if key in ("name", "description", "specs", "department", "status") and value is None:
            continue
        setattr(product, key, value)
    if data.get("status") and data["status"] != ProductStatus.discontinued.value:
        product.archived_at = None
    _guard_sellable(product)
    audit.record(db, user, "product.update", "product", product.id, {"fields": sorted(data)}, request)
    db.commit()
    db.refresh(product)
    return admin_product_out(db, product)


@router.delete("/products/{product_id}", response_model=Message,
               summary="Archive a product (never hard-deleted, so past orders keep their references)")
def admin_archive_product(product_id: int, request: Request, user: AdminUserDep, db: DbSession):
    product = get_product_or_404(db, str(product_id), public_only=False)
    product.status = ProductStatus.discontinued.value
    product.archived_at = now_utc()
    audit.record(db, user, "product.archive", "product", product.id, {"name": product.name}, request)
    db.commit()
    return Message(message="Product archived")


# ------------------------------------------------------------------ variants & inventory
@router.post("/products/{product_id}/variants", response_model=AdminProductOut, status_code=status.HTTP_201_CREATED)
def admin_add_variant(product_id: int, payload: VariantIn, request: Request, user: AdminUserDep, db: DbSession):
    product = get_product_or_404(db, str(product_id), public_only=False)
    variant = _new_variant(db, product, payload, user.id)
    _single_default(product, keep=variant)
    product.sync_stock_status()
    audit.record(db, user, "variant.create", "product_variant", variant.id, {"sku": variant.sku}, request)
    db.commit()
    return admin_product_out(db, product)


def _variant_or_404(db: Session, variant_id: int) -> ProductVariant:
    variant = db.get(ProductVariant, variant_id)
    if variant is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Variant not found")
    return variant


@router.put("/variants/{variant_id}", response_model=AdminProductOut)
def admin_update_variant(variant_id: int, payload: VariantUpdateIn, request: Request, user: AdminUserDep, db: DbSession):
    variant = _variant_or_404(db, variant_id)
    product = get_product_or_404(db, str(variant.product_id), public_only=False)
    data = payload.model_dump(exclude_unset=True)
    new_mrp = money(data["mrp"]) if data.get("mrp") is not None else variant.mrp
    new_price = money(data["price"]) if data.get("price") is not None else variant.price
    if new_price > new_mrp:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Selling price cannot be higher than MRP")
    if data.get("sku") and data["sku"] != variant.sku:
        if db.scalar(select(ProductVariant.id).where(ProductVariant.sku == data["sku"])) is not None:
            raise HTTPException(status.HTTP_409_CONFLICT, f"SKU '{data['sku']}' is already in use")
        variant.sku = data["sku"]
    for key in ("colour", "ram", "storage"):
        if key in data:
            setattr(variant, key, data[key])
    if (new_mrp, new_price) != (variant.mrp, variant.price):
        variant.mrp, variant.price = new_mrp, new_price
        db.add(PriceHistory(variant_id=variant.id, mrp=new_mrp, price=new_price, changed_by=user.id))
    if data.get("is_active") is not None:
        variant.is_active = data["is_active"]
    if data.get("is_default") is not None:
        variant.is_default = data["is_default"]
    _single_default(product, keep=variant if variant.is_default else None)
    if not product.active_variants and product.status == ProductStatus.available.value:
        product.status = ProductStatus.approved.value
    product.sync_stock_status()
    audit.record(db, user, "variant.update", "product_variant", variant.id, {"fields": sorted(data)}, request)
    db.commit()
    return admin_product_out(db, product)


@router.delete("/variants/{variant_id}", response_model=AdminProductOut, summary="Deactivate a variant")
def admin_remove_variant(variant_id: int, request: Request, user: AdminUserDep, db: DbSession):
    variant = _variant_or_404(db, variant_id)
    product = get_product_or_404(db, str(variant.product_id), public_only=False)
    variant.is_active = False
    variant.is_default = False
    _single_default(product)
    if not product.active_variants and product.status in (
        ProductStatus.available.value, ProductStatus.out_of_stock.value
    ):
        product.status = ProductStatus.approved.value
    product.sync_stock_status()
    audit.record(db, user, "variant.deactivate", "product_variant", variant.id, {"sku": variant.sku}, request)
    db.commit()
    return admin_product_out(db, product)


@router.put("/variants/{variant_id}/inventory", response_model=AdminProductOut,
            summary="Set or adjust stock (row-locked so concurrent orders stay consistent)")
def admin_update_inventory(variant_id: int, payload: InventoryIn, request: Request, user: AdminUserDep, db: DbSession):
    variant = _variant_or_404(db, variant_id)
    inventory = db.scalars(
        select(Inventory).where(Inventory.variant_id == variant.id).with_for_update()
        .execution_options(populate_existing=True)
    ).first()
    if inventory is None:
        inventory = Inventory(variant_id=variant.id, quantity=0)
        variant.inventory = inventory
    before = inventory.quantity
    if payload.quantity is not None:
        inventory.quantity = payload.quantity
    if payload.adjust_by is not None:
        if inventory.quantity + payload.adjust_by < 0:
            raise HTTPException(status.HTTP_409_CONFLICT, "Stock cannot go below zero")
        inventory.quantity += payload.adjust_by
    if payload.low_stock_threshold is not None:
        inventory.low_stock_threshold = payload.low_stock_threshold
    product = get_product_or_404(db, str(variant.product_id), public_only=False)
    product.sync_stock_status()
    audit.record(
        db, user, "inventory.update", "product_variant", variant.id,
        {"sku": variant.sku, "from": before, "to": inventory.quantity}, request,
    )
    db.commit()
    return admin_product_out(db, product)


# ------------------------------------------------------------------ images / uploads
@router.post("/uploads", response_model=UploadOut, summary="Upload an image (JPEG/PNG/WebP ≤ 5 MB)")
def admin_upload(user: StaffUser, file: UploadFile = File(...), folder: str = Query("misc")):
    return UploadOut(urls=[storage.save_image(file, folder)])


@router.post("/products/{product_id}/images", response_model=list[ImageOut], status_code=status.HTTP_201_CREATED)
def admin_upload_product_images(
    product_id: int, request: Request, user: AdminUserDep, db: DbSession, files: list[UploadFile] = File(...)
):
    product = get_product_or_404(db, str(product_id), public_only=False)
    if len(product.images) + len(files) > 12:
        raise HTTPException(status.HTTP_409_CONFLICT, "A product can have at most 12 images")
    start = max((i.sort_order for i in product.images), default=-1) + 1
    for offset, upload in enumerate(files):
        url = storage.save_image(upload, "products")
        product.images.append(
            ProductImage(url=url, alt=product.name, sort_order=start + offset, is_primary=not product.images)
        )
    audit.record(db, user, "product.images.add", "product", product.id, {"count": len(files)}, request)
    db.commit()
    db.refresh(product)
    return product.images


@router.post("/products/{product_id}/images/url", response_model=list[ImageOut], status_code=status.HTTP_201_CREATED,
             summary="Attach an already-hosted image by URL")
def admin_add_product_image_url(product_id: int, payload: ImageUrlIn, request: Request, user: AdminUserDep, db: DbSession):
    product = get_product_or_404(db, str(product_id), public_only=False)
    if not payload.url.lower().startswith(("https://", "http://")):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Image URL must start with http(s)://")
    if payload.is_primary:
        for img in product.images:
            img.is_primary = False
    start = max((i.sort_order for i in product.images), default=-1) + 1
    product.images.append(
        ProductImage(url=payload.url, alt=payload.alt or product.name, sort_order=start,
                     is_primary=payload.is_primary or not product.images)
    )
    audit.record(db, user, "product.images.add", "product", product.id, {"url": payload.url}, request)
    db.commit()
    db.refresh(product)
    return product.images


@router.put("/images/{image_id}", response_model=list[ImageOut])
def admin_update_image(image_id: int, payload: ImageUpdateIn, user: AdminUserDep, db: DbSession):
    image = db.get(ProductImage, image_id)
    if image is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Image not found")
    product = get_product_or_404(db, str(image.product_id), public_only=False)
    if payload.alt is not None:
        image.alt = payload.alt
    if payload.sort_order is not None:
        image.sort_order = payload.sort_order
    if payload.is_primary:
        for img in product.images:
            img.is_primary = img.id == image.id
    db.commit()
    db.refresh(product)
    return product.images


@router.delete("/images/{image_id}", response_model=Message)
def admin_delete_image(image_id: int, request: Request, user: AdminUserDep, db: DbSession):
    image = db.get(ProductImage, image_id)
    if image is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Image not found")
    product = get_product_or_404(db, str(image.product_id), public_only=False)
    was_primary = image.is_primary
    product.images.remove(image)
    if was_primary and product.images:
        product.images[0].is_primary = True
    audit.record(db, user, "product.images.remove", "product", product.id, {"image_id": image_id}, request)
    db.commit()
    return Message(message="Image removed")


# ------------------------------------------------------------------ brands / categories / service categories
def _crud_save(db, user, request, obj, model, payload, entity: str, is_new: bool):
    data = payload.model_dump()
    slug_source = data.pop("slug") or data["name"]
    for key, value in data.items():
        setattr(obj, key, value)
    if is_new or slugify(slug_source) != obj.slug:
        obj.slug = unique_slug(db, model, slug_source, exclude_id=None if is_new else obj.id)
    if is_new:
        db.add(obj)
    db.flush()
    audit.record(db, user, f"{entity}.{'create' if is_new else 'update'}", entity, obj.id, {"name": obj.name}, request)
    db.commit()
    db.refresh(obj)
    return obj


def _name_taken(db, model, name: str, exclude_id: int | None = None) -> bool:
    stmt = select(model.id).where(func.lower(model.name) == name.strip().lower())
    if exclude_id is not None:
        stmt = stmt.where(model.id != exclude_id)
    return db.scalar(stmt) is not None


@router.post("/brands", response_model=BrandOut, status_code=status.HTTP_201_CREATED, tags=["admin: catalogue setup"])
def admin_create_brand(payload: BrandIn, request: Request, user: AdminUserDep, db: DbSession):
    if _name_taken(db, Brand, payload.name):
        raise HTTPException(status.HTTP_409_CONFLICT, "A brand with this name already exists")
    return _crud_save(db, user, request, Brand(), Brand, payload, "brand", True)


@router.put("/brands/{brand_id}", response_model=BrandOut, tags=["admin: catalogue setup"])
def admin_update_brand(brand_id: int, payload: BrandIn, request: Request, user: AdminUserDep, db: DbSession):
    brand = db.get(Brand, brand_id)
    if brand is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Brand not found")
    if _name_taken(db, Brand, payload.name, brand_id):
        raise HTTPException(status.HTTP_409_CONFLICT, "A brand with this name already exists")
    return _crud_save(db, user, request, brand, Brand, payload, "brand", False)


@router.delete("/brands/{brand_id}", response_model=Message, tags=["admin: catalogue setup"],
               summary="Deactivate a brand (kept for existing products)")
def admin_delete_brand(brand_id: int, request: Request, user: AdminUserDep, db: DbSession):
    brand = db.get(Brand, brand_id)
    if brand is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Brand not found")
    brand.is_active = False
    audit.record(db, user, "brand.deactivate", "brand", brand.id, {"name": brand.name}, request)
    db.commit()
    return Message(message="Brand deactivated")


@router.post("/categories", response_model=CategoryOut, status_code=status.HTTP_201_CREATED, tags=["admin: catalogue setup"])
def admin_create_category(payload: CategoryIn, request: Request, user: AdminUserDep, db: DbSession):
    return _crud_save(db, user, request, Category(), Category, payload, "category", True)


@router.put("/categories/{category_id}", response_model=CategoryOut, tags=["admin: catalogue setup"])
def admin_update_category(category_id: int, payload: CategoryIn, request: Request, user: AdminUserDep, db: DbSession):
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Category not found")
    if payload.parent_id == category_id:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "A category cannot be its own parent")
    return _crud_save(db, user, request, category, Category, payload, "category", False)


@router.delete("/categories/{category_id}", response_model=Message, tags=["admin: catalogue setup"],
               summary="Deactivate a category")
def admin_delete_category(category_id: int, request: Request, user: AdminUserDep, db: DbSession):
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Category not found")
    category.is_active = False
    audit.record(db, user, "category.deactivate", "category", category.id, {"name": category.name}, request)
    db.commit()
    return Message(message="Category deactivated")


@router.get("/service-categories", response_model=list[ServiceCategoryOut], tags=["admin: catalogue setup"])
def admin_list_service_categories(user: StaffUser, db: DbSession):
    return db.scalars(select(ServiceCategory).order_by(ServiceCategory.sort_order, ServiceCategory.name)).all()


@router.post("/service-categories", response_model=ServiceCategoryOut, status_code=status.HTTP_201_CREATED,
             tags=["admin: catalogue setup"])
def admin_create_service_category(payload: ServiceCategoryIn, request: Request, user: AdminUserDep, db: DbSession):
    if _name_taken(db, ServiceCategory, payload.name):
        raise HTTPException(status.HTTP_409_CONFLICT, "A service with this name already exists")
    return _crud_save(db, user, request, ServiceCategory(), ServiceCategory, payload, "service_category", True)


@router.put("/service-categories/{category_id}", response_model=ServiceCategoryOut, tags=["admin: catalogue setup"])
def admin_update_service_category(
    category_id: int, payload: ServiceCategoryIn, request: Request, user: AdminUserDep, db: DbSession
):
    category = db.get(ServiceCategory, category_id)
    if category is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Service category not found")
    if _name_taken(db, ServiceCategory, payload.name, category_id):
        raise HTTPException(status.HTTP_409_CONFLICT, "A service with this name already exists")
    return _crud_save(db, user, request, category, ServiceCategory, payload, "service_category", False)

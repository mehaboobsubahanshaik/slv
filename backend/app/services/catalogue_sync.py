"""Automatic device discovery.

A discovered model is only a catalogue entry (`global_devices`, status `discovered`, unverified).
It never becomes a purchasable product on its own: an admin reviews it, approves it, and then
creates a product with the shop's real price and stock.
"""
import hashlib
import json
import logging
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.utils import model_key, now_utc
from app.models.catalogue import (
    Brand,
    CatalogueSyncLog,
    DeviceSpecification,
    DeviceVariant,
    GlobalDevice,
)
from app.models.enums import DeviceStatus, SyncStatus
from app.services import notifications
from app.services.gsmarena import (
    DeviceDetails,
    DeviceProvider,
    ProviderError,
    ProviderNotConfigured,
    get_provider,
)

log = logging.getLogger("slv.catalogue")
REFRESH_AFTER = timedelta(days=7)

# Source brand -> SLV brand slug, plus sub-brands that the source files under a parent brand.
BRAND_ALIASES = {"google": "google-pixel", "apple": "apple", "mi": "xiaomi"}
SUB_BRAND_PREFIXES = {"redmi": "redmi", "iqoo": "iqoo", "poco": "other"}


def split_model(brand: str, full_name: str) -> str:
    """'Apple iPhone 15 Pro' -> 'iPhone 15 Pro' (model without the leading brand)."""
    name = full_name.strip()
    if brand and name.lower().startswith(brand.lower() + " "):
        return name[len(brand) + 1:].strip()
    return name


def match_brand(db: Session, brand_name: str, model_name: str) -> Brand | None:
    brands = {b.slug: b for b in db.scalars(select(Brand)).all()}
    first_word = model_key(model_name.split(" ")[0]) if model_name else ""
    if first_word in SUB_BRAND_PREFIXES and SUB_BRAND_PREFIXES[first_word] in brands:
        return brands[SUB_BRAND_PREFIXES[first_word]]
    key = model_key(brand_name)
    slug = BRAND_ALIASES.get(key, key)
    if slug in brands:
        return brands[slug]
    for b in brands.values():
        if model_key(b.name) == key:
            return b
    return None


def specs_checksum(details: DeviceDetails) -> str:
    blob = json.dumps(
        {"h": details.highlights, "s": details.specs, "a": details.announced, "st": details.release_status},
        sort_keys=True,
        default=str,
    )
    return hashlib.sha256(blob.encode()).hexdigest()


def _variant_label(ram: float, storage: float) -> str:
    storage_text = f"{storage / 1024:g}TB" if storage >= 1024 else f"{storage:g}GB"
    return f"{ram:g}GB / {storage_text}"


def upsert_device(db: Session, details: DeviceDetails, source: str) -> tuple[GlobalDevice, str]:
    """Insert or update one device. Returns (device, 'added' | 'updated' | 'unchanged')."""
    model_name = split_model(details.brand, details.name)
    b_key, m_key = model_key(details.brand), model_key(model_name)
    if not b_key or not m_key:
        raise ProviderError(f"device {details.source_id} has no usable brand/model")

    device = db.scalars(
        select(GlobalDevice).where(GlobalDevice.source == source, GlobalDevice.source_id == details.source_id)
    ).unique().first()
    if device is None:
        device = db.scalars(
            select(GlobalDevice).where(GlobalDevice.brand_key == b_key, GlobalDevice.model_key == m_key)
        ).unique().first()

    checksum = specs_checksum(details)
    now = now_utc()
    outcome = "unchanged"
    if device is None:
        brand = match_brand(db, details.brand, model_name)
        device = GlobalDevice(
            brand_id=brand.id if brand else None,
            brand_name=details.brand,
            brand_key=b_key,
            model_name=model_name,
            model_key=m_key,
            status=DeviceStatus.discovered.value,
            verified=False,          # everything from an external source starts unverified
            india_available=None,    # unknown until the shop checks the manufacturer's India site
            image_licensed=False,
            source=source,
            source_id=details.source_id,
            first_seen_at=now,
        )
        db.add(device)
        outcome = "added"

    device.device_type = details.device_type
    device.announced = details.announced
    device.release_status = details.release_status
    device.release_date = details.release_date
    device.source_url = details.url
    device.source_image_url = details.image
    device.last_synced_at = now
    if device.source_id is None:
        device.source, device.source_id = source, details.source_id

    spec = device.specification
    if spec is None:
        spec = DeviceSpecification()
        device.specification = spec
    if spec.checksum != checksum:
        if outcome != "added":
            outcome = "updated"
        spec.highlights = details.highlights
        spec.specs = details.specs
        spec.chipset = details.chipset
        spec.os = details.os
        spec.display_inches = details.display_inches
        spec.battery_mah = details.battery_mah
        spec.main_camera_mp = details.main_camera_mp
        spec.selfie_camera_mp = details.selfie_camera_mp
        spec.checksum = checksum
        spec.source = source
        spec.fetched_at = now
        existing = {(v.ram_gb, v.storage_gb) for v in device.variants}
        for ram, storage in details.memory_variants:
            if (ram, storage) not in existing:
                device.variants.append(DeviceVariant(ram_gb=ram, storage_gb=storage, label=_variant_label(ram, storage)))
    db.flush()
    return device, outcome


def run_sync(
    db: Session,
    trigger: str = "manual",
    provider: DeviceProvider | None = None,
    triggered_by: int | None = None,
    max_details: int | None = None,
) -> CatalogueSyncLog:
    provider = provider or get_provider()
    budget = max_details if max_details is not None else settings.CATALOGUE_SYNC_MAX_DETAILS
    entry = CatalogueSyncLog(
        source=provider.name, trigger=trigger, status=SyncStatus.failed.value, started_at=now_utc(),
        triggered_by=triggered_by, errors=[],
    )
    db.add(entry)
    db.flush()

    if not provider.is_configured():
        entry.status = SyncStatus.not_configured.value
        entry.message = "Catalogue source is not configured (set GSMARENA_API_KEY). Nothing was fetched."
        entry.finished_at = now_utc()
        db.commit()
        return entry

    errors: list[str] = []
    added: list[str] = []
    updated = 0
    try:
        latest = provider.fetch_latest()
    except ProviderNotConfigured as exc:
        entry.status = SyncStatus.not_configured.value
        entry.message = str(exc)
        entry.finished_at = now_utc()
        db.commit()
        return entry
    except ProviderError as exc:
        entry.status = SyncStatus.failed.value
        entry.message = f"Could not fetch latest devices: {exc}"
        entry.errors = [str(exc)]
        entry.finished_at = now_utc()
        db.commit()
        return entry

    entry.devices_seen = len(latest)
    known = {
        d.source_id: d
        for d in db.scalars(
            select(GlobalDevice).where(
                GlobalDevice.source == provider.name,
                GlobalDevice.source_id.in_([s.source_id for s in latest] or [""]),
            )
        ).unique().all()
    }
    stale_before = now_utc() - REFRESH_AFTER
    new_ids = [s.source_id for s in latest if s.source_id not in known]
    stale_ids = [
        s.source_id for s in latest
        if s.source_id in known and (known[s.source_id].last_synced_at is None
                                     or known[s.source_id].last_synced_at < stale_before)
    ]
    queue = (new_ids + stale_ids)[: max(0, budget)]
    skipped = len(new_ids) + len(stale_ids) - len(queue)

    for source_id in queue:
        try:
            details = provider.fetch_details(source_id)
            with db.begin_nested():
                device, outcome = upsert_device(db, details, provider.name)
            if outcome == "added":
                added.append(device.name)
            elif outcome == "updated":
                updated += 1
        except ProviderError as exc:
            errors.append(f"{source_id}: {exc}")
        except Exception as exc:  # keep going; one bad record must not abort the run
            log.exception("sync failed for device %s", source_id)
            errors.append(f"{source_id}: unexpected error ({type(exc).__name__})")

    entry.devices_added = len(added)
    entry.devices_updated = updated
    entry.errors = errors
    entry.status = (
        SyncStatus.success.value if not errors
        else SyncStatus.partial.value if (added or updated or len(errors) < len(queue))
        else SyncStatus.failed.value
    )
    parts = [f"{len(latest)} seen", f"{len(added)} new", f"{updated} updated"]
    if skipped:
        parts.append(f"{skipped} deferred to the next run (detail budget {budget})")
    if errors:
        parts.append(f"{len(errors)} error(s)")
    entry.message = ", ".join(parts)
    entry.finished_at = now_utc()

    if added:
        preview = ", ".join(added[:5]) + ("…" if len(added) > 5 else "")
        notifications.notify_admins(
            db, "catalogue_new_devices", f"{len(added)} new device(s) discovered",
            f"{preview}. Review and approve them in Catalogue management — they are not on sale.",
            {"sync_log_id": entry.id, "count": len(added)},
        )
    db.commit()
    return entry


def run_scheduled_sync() -> None:
    """Entry point for APScheduler (owns its own session)."""
    from app.core.db import SessionLocal

    if not settings.CATALOGUE_SYNC_ENABLED:
        return
    db = SessionLocal()
    try:
        entry = run_sync(db, trigger="scheduled")
        log.info("catalogue sync: %s — %s", entry.status, entry.message)
    except Exception:
        db.rollback()
        log.exception("scheduled catalogue sync crashed")
    finally:
        db.close()

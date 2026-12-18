"""Admin-configurable business settings stored as key / JSON rows in store_settings."""
import copy
from typing import Any

from sqlalchemy.orm import Session

from app.models.misc import StoreSetting

# Facts below come from the shop's own signage / visiting card. Nothing else is assumed:
# opening hours, policies and FAQs stay empty until the shop fills them in from the admin panel.
DEFAULTS: dict[str, Any] = {
    "store_info": {
        "business_name": "Sri Lakshmi Venkateshwara Mobile Services Centre",
        "brand_name": "SLV and pro by Ramana",
        "address": "R.N.S. Colony, Near Bus Stop, Boduppal, Hyderabad, Telangana, India",
        "phones": ["7893246940", "7075945454"],
        "whatsapp": None,  # not confirmed which number is on WhatsApp — set from admin settings
        "email": None,
        "maps_url": "https://maps.app.goo.gl/yn9ffUK4e1r7xDo27?g_st=aw",
        "hours": None,
    },
    # Example slabs from the project brief — initial values only, editable by admin.
    "delivery": {
        "enabled": True,
        "slabs": [
            {"up_to_km": 3, "charge": 30},
            {"up_to_km": 5, "charge": 50},
            {"up_to_km": 10, "charge": 80},
        ],
        # mode: "manual" (shop approves each such order) or "fixed" (charge below applies)
        "beyond_last_slab": {"mode": "manual", "charge": None},
        "note": None,
    },
    "origin": {
        "address": "R.N.S. Colony, Near Bus Stop, Boduppal, Hyderabad, Telangana, India",
        "lat": None,
        "lng": None,
        "place_id": None,
        "origin_verified": False,
        "source": None,
        "matched_query": None,
    },
    "payments": {"cod_enabled": True},
    "services": {"pickup_drop_enabled": False, "recharge_enquiry_enabled": True},
    "policies": {
        "privacy": "",
        "terms": "",
        "shipping": "",
        "cancellation": "",
        "returns_refunds": "",
        "warranty": "",
    },
    "faqs": [],
}

SETTING_KEYS = tuple(DEFAULTS.keys())


def get_setting(db: Session, key: str) -> Any:
    if key not in DEFAULTS:
        raise KeyError(key)
    row = db.get(StoreSetting, key)
    default = copy.deepcopy(DEFAULTS[key])
    if row is None:
        return default
    if isinstance(default, dict) and isinstance(row.value, dict):
        default.update(row.value)  # newly added default keys appear automatically
        return default
    return row.value


def get_all(db: Session) -> dict[str, Any]:
    rows = {r.key: r.value for r in db.query(StoreSetting).all()}
    out: dict[str, Any] = {}
    for key, default in DEFAULTS.items():
        value = copy.deepcopy(default)
        stored = rows.get(key)
        if stored is not None:
            if isinstance(value, dict) and isinstance(stored, dict):
                value.update(stored)
            else:
                value = stored
        out[key] = value
    return out


def set_setting(db: Session, key: str, value: Any, user_id: int | None = None) -> Any:
    if key not in DEFAULTS:
        raise KeyError(key)
    row = db.get(StoreSetting, key)
    if row is None:
        row = StoreSetting(key=key, value=value, updated_by=user_id)
        db.add(row)
    else:
        row.value = value
        row.updated_by = user_id
    db.flush()
    return value


def merge_setting(db: Session, key: str, patch: dict, user_id: int | None = None) -> Any:
    current = get_setting(db, key)
    if isinstance(current, dict):
        current.update(patch)
        return set_setting(db, key, current, user_id)
    return set_setting(db, key, patch, user_id)

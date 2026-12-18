"""Device-catalogue providers.

`ApiShGsmArenaProvider` talks to the API.SH GSMArena API (https://api.sh/gsmarena-api).
Endpoint paths, parameters and response fields below follow the provider's published OpenAPI
document (https://api.sh/openapi/gsmarena.json):

    base URL  https://api.api.sh           auth header  x-api-key: <key>
    GET /gsmarena/v1/latest                -> {latest: [...], in_stores: [...]}   (id, name, url, image)
    GET /gsmarena/v1/phone?id=             -> full specification sheet
    GET /gsmarena/v1/search?q=&brand=      -> {results: [...]}
    GET /gsmarena/v1/brands                -> {brands: [...]}
    GET /gsmarena/v1/brand?brand=&page=    -> {devices: [...], next_page}
    GET /gsmarena/v1/compare?ids=a,b[,c]

Each successful call costs API credits, so the sync job caps how many detail sheets it pulls.
"""
import logging
import re
from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Any, Protocol

import httpx

from app.core.config import settings

log = logging.getLogger("slv.gsmarena")
SOURCE_NAME = "api.sh-gsmarena"
HTTP_TIMEOUT = 30.0


class ProviderError(Exception):
    pass


class ProviderNotConfigured(ProviderError):
    pass


@dataclass
class DeviceSummary:
    source_id: str
    name: str
    url: str | None = None
    image: str | None = None
    brand: str | None = None
    in_stores: bool = False


@dataclass
class DeviceDetails:
    source_id: str
    name: str
    brand: str
    url: str | None = None
    image: str | None = None
    announced: str | None = None
    release_status: str | None = None
    release_date: date | None = None
    device_type: str | None = None
    highlights: dict[str, Any] = field(default_factory=dict)
    specs: dict[str, Any] = field(default_factory=dict)
    chipset: str | None = None
    os: str | None = None
    display_inches: float | None = None
    battery_mah: int | None = None
    main_camera_mp: float | None = None
    selfie_camera_mp: float | None = None
    memory_variants: list[tuple[float, float]] = field(default_factory=list)  # (ram_gb, storage_gb)


class DeviceProvider(Protocol):
    name: str

    def is_configured(self) -> bool: ...
    def fetch_latest(self) -> list[DeviceSummary]: ...
    def fetch_details(self, source_id: str) -> DeviceDetails: ...
    def search(self, query: str, brand: str | None = None, limit: int = 20) -> list[DeviceSummary]: ...


# --------------------------------------------------------------------------- parsing helpers
_MONTHS = {m: i for i, m in enumerate(
    ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
     "november", "december"], start=1)}


def parse_release_date(status_text: str | None) -> date | None:
    """'Available. Released 2023, September 22' -> date(2023, 9, 22). Unknown formats return None."""
    if not status_text:
        return None
    m = re.search(r"Released\s+(\d{4}),\s*([A-Za-z]+)\s*(\d{1,2})?", status_text)
    if not m:
        return None
    month = _MONTHS.get(m.group(2).lower())
    if not month:
        return None
    try:
        return date(int(m.group(1)), month, int(m.group(3) or 1))
    except ValueError:
        return None


def parse_memory_variants(internal: str | None) -> list[tuple[float, float]]:
    """'256GB 8GB RAM, 1TB 12GB RAM' -> [(8, 256), (12, 1024)]"""
    out: list[tuple[float, float]] = []
    for storage, unit, ram in re.findall(r"(\d+(?:\.\d+)?)\s*(GB|TB|MB)\s+(\d+(?:\.\d+)?)\s*GB\s*RAM", internal or "", re.I):
        size = float(storage) * {"gb": 1, "tb": 1024, "mb": 1 / 1024}[unit.lower()]
        pair = (float(ram), size)
        if pair not in out:
            out.append(pair)
    return out


def guess_device_type(name: str) -> str | None:
    lowered = name.lower()
    if re.search(r"\bwatch\b|\bband\b", lowered):
        return "wearable"
    if re.search(r"\btab\b|\bpad\b|\btablet\b", lowered):
        return "tablet"
    return "phone"


def _to_float(value: Any) -> float | None:
    try:
        return float(value) if value is not None and value != "" else None
    except (TypeError, ValueError):
        return None


def _clean_specs(specs: Any) -> dict[str, Any]:
    """Keep the grouped sheet, minus foreign store prices and lab scores (they are not SLV data)."""
    if not isinstance(specs, dict):
        return {}
    cleaned: dict[str, Any] = {}
    for group, rows in specs.items():
        if group in ("Our Tests", "Tests"):
            continue
        if isinstance(rows, dict):
            rows = {k: v for k, v in rows.items() if k.lower() not in ("price",)}
        cleaned[group] = rows
    return cleaned


def details_from_payload(data: dict[str, Any]) -> DeviceDetails:
    spec_keys = data.get("spec_keys") or {}
    highlights = dict(data.get("highlights") or {})
    status_text = data.get("status") or spec_keys.get("status")
    battery = data.get("battery_mah")
    if battery is None:
        battery = highlights.get("battery")
    try:
        battery_int = int(float(battery)) if battery not in (None, "") else None
    except (TypeError, ValueError):
        battery_int = None
    chipset = data.get("chipset") if isinstance(data.get("chipset"), str) else None
    name = str(data.get("name") or "").strip()
    brand = str(data.get("brand") or "").strip() or (name.split(" ")[0] if name else "")
    return DeviceDetails(
        source_id=str(data.get("id")),
        name=name,
        brand=brand,
        url=data.get("url"),
        image=data.get("image"),
        announced=data.get("announced") or spec_keys.get("year"),
        release_status=status_text,
        release_date=parse_release_date(status_text),
        device_type=guess_device_type(name),
        highlights=highlights,
        specs=_clean_specs(data.get("specs")),
        chipset=chipset or highlights.get("chipset") or spec_keys.get("chipset"),
        os=spec_keys.get("os") or highlights.get("os"),
        display_inches=_to_float(data.get("display_inches")),
        battery_mah=battery_int,
        main_camera_mp=_to_float(data.get("main_camera_mp")) or _to_float(highlights.get("camera_mp")),
        selfie_camera_mp=_to_float(data.get("selfie_camera_mp")),
        memory_variants=parse_memory_variants(spec_keys.get("internalmemory")),
    )


# --------------------------------------------------------------------------- API.SH adapter
class ApiShGsmArenaProvider:
    name = SOURCE_NAME

    def __init__(self, base_url: str | None = None, api_key: str | None = None, client: httpx.Client | None = None):
        self.base_url = (base_url if base_url is not None else settings.GSMARENA_API_BASE_URL).rstrip("/")
        self.api_key = api_key if api_key is not None else settings.GSMARENA_API_KEY
        self._client = client

    def is_configured(self) -> bool:
        return bool(self.base_url and self.api_key)

    def _get(self, path: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        if not self.is_configured():
            raise ProviderNotConfigured("GSMARENA_API_KEY is not set")
        url = f"{self.base_url}{path}"
        headers = {"x-api-key": self.api_key, "accept": "application/json"}
        try:
            if self._client is not None:
                r = self._client.get(url, params=params, headers=headers)
            else:
                r = httpx.get(url, params=params, headers=headers, timeout=HTTP_TIMEOUT)
        except httpx.HTTPError as exc:
            raise ProviderError(f"network error calling {path}: {exc}") from exc
        if r.status_code == 401:
            raise ProviderError("API key rejected by API.SH (401)")
        if r.status_code == 402:
            raise ProviderError("API.SH credits exhausted or spend limit reached (402)")
        if r.status_code == 404:
            raise ProviderError(f"not found: {path} {params}")
        if r.status_code >= 400:
            raise ProviderError(f"API.SH returned {r.status_code} for {path}")
        try:
            return r.json()
        except ValueError as exc:
            raise ProviderError(f"invalid JSON from {path}") from exc

    @staticmethod
    def _summary(row: dict[str, Any], in_stores: bool = False) -> DeviceSummary | None:
        if not isinstance(row, dict) or row.get("id") is None or not row.get("name"):
            return None
        return DeviceSummary(
            source_id=str(row["id"]),
            name=str(row["name"]).strip(),
            url=row.get("url"),
            image=row.get("image"),
            brand=row.get("brand"),
            in_stores=in_stores,
        )

    def fetch_latest(self) -> list[DeviceSummary]:
        data = self._get("/gsmarena/v1/latest")
        seen: dict[str, DeviceSummary] = {}
        for key, in_stores in (("latest", False), ("in_stores", True)):
            for row in data.get(key) or []:
                summary = self._summary(row, in_stores)
                if summary and summary.source_id not in seen:
                    seen[summary.source_id] = summary
                elif summary and in_stores:
                    seen[summary.source_id].in_stores = True
        return list(seen.values())

    def fetch_details(self, source_id: str) -> DeviceDetails:
        return details_from_payload(self._get("/gsmarena/v1/phone", {"id": source_id}))

    def search(self, query: str, brand: str | None = None, limit: int = 20) -> list[DeviceSummary]:
        params: dict[str, Any] = {"q": query, "limit": max(1, min(limit, 100))}
        if brand:
            params["brand"] = brand
        data = self._get("/gsmarena/v1/search", params)
        return [s for s in (self._summary(r) for r in data.get("results") or []) if s]

    def brand_devices(self, brand: str, page: int = 1) -> tuple[list[DeviceSummary], int | None]:
        data = self._get("/gsmarena/v1/brand", {"brand": brand, "page": page})
        devices = [s for s in (self._summary(r) for r in data.get("devices") or []) if s]
        for d in devices:
            d.brand = d.brand or data.get("brand")
        return devices, data.get("next_page")


def get_provider() -> DeviceProvider:
    return ApiShGsmArenaProvider()


def parse_iso(value: str | None) -> datetime | None:
    try:
        return datetime.fromisoformat(value) if value else None
    except ValueError:
        return None

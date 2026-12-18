"""Road-distance delivery quotes.

Providers
- google : Google Geocoding API + Routes API (computeRoutes). Production choice.
- osrm   : DEV-ONLY fallback — Nominatim geocoding (only when no coordinates were supplied) +
           the public OSRM demo router. Both are free community services with strict usage
           policies; do not ship them to production.
- none   : no quotes, store pickup only.

Straight-line distance is never used. Charges always come from the admin-configured slabs.
"""
import logging
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.utils import money
from app.services import settings_store

log = logging.getLogger("slv.delivery")
HTTP_TIMEOUT = 12.0
USER_AGENT = "slv-storefront/1.0 (delivery quote)"


class DeliveryError(Exception):
    """Raised when a provider cannot geocode / route. The message is safe to show to customers."""


@dataclass
class RouteResult:
    distance_km: float
    duration_min: float | None


@dataclass
class Quote:
    available: bool
    provider: str
    message: str
    distance_km: float | None = None
    duration_min: float | None = None
    charge: Decimal | None = None
    requires_manual_approval: bool = False
    origin_verified: bool = False
    destination: dict[str, float] | None = None

    def as_dict(self) -> dict[str, Any]:
        return {
            "available": self.available,
            "provider": self.provider,
            "message": self.message,
            "distance_km": self.distance_km,
            "duration_min": self.duration_min,
            "charge": float(self.charge) if self.charge is not None else None,
            "requires_manual_approval": self.requires_manual_approval,
            "origin_verified": self.origin_verified,
            "destination": self.destination,
        }


# --------------------------------------------------------------------------- providers
class BaseProvider:
    name = "none"

    def ready(self) -> bool:
        return False

    def geocode(self, address: str) -> tuple[float, float, str | None]:
        raise DeliveryError("Delivery distance service is not configured")

    def route(self, origin: tuple[float, float], dest: tuple[float, float]) -> RouteResult:
        raise DeliveryError("Delivery distance service is not configured")


class GoogleProvider(BaseProvider):
    name = "google"

    def ready(self) -> bool:
        return bool(settings.GOOGLE_MAPS_API_KEY)

    def geocode(self, address: str) -> tuple[float, float, str | None]:
        try:
            r = httpx.get(
                "https://maps.googleapis.com/maps/api/geocode/json",
                params={"address": address, "region": "in", "key": settings.GOOGLE_MAPS_API_KEY},
                timeout=HTTP_TIMEOUT,
            )
            data = r.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise DeliveryError("Could not reach the maps service, please try again") from exc
        if data.get("status") != "OK" or not data.get("results"):
            log.warning("google geocode status=%s", data.get("status"))
            raise DeliveryError("We could not locate this address. Please check it and try again")
        top = data["results"][0]
        loc = top["geometry"]["location"]
        return float(loc["lat"]), float(loc["lng"]), top.get("place_id")

    def route(self, origin, dest) -> RouteResult:
        body = {
            "origin": {"location": {"latLng": {"latitude": origin[0], "longitude": origin[1]}}},
            "destination": {"location": {"latLng": {"latitude": dest[0], "longitude": dest[1]}}},
            "travelMode": "DRIVE",
            "routingPreference": "TRAFFIC_UNAWARE",
            "units": "METRIC",
            "regionCode": "IN",
        }
        try:
            r = httpx.post(
                "https://routes.googleapis.com/directions/v2:computeRoutes",
                json=body,
                headers={
                    "X-Goog-Api-Key": settings.GOOGLE_MAPS_API_KEY,
                    "X-Goog-FieldMask": "routes.distanceMeters,routes.duration",
                },
                timeout=HTTP_TIMEOUT,
            )
            data = r.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise DeliveryError("Could not reach the maps service, please try again") from exc
        routes = data.get("routes") or []
        if r.status_code != 200 or not routes or "distanceMeters" not in routes[0]:
            log.warning("google routes failed: %s %s", r.status_code, str(data)[:300])
            raise DeliveryError("No road route found to this address")
        duration = routes[0].get("duration")  # e.g. "754s"
        minutes = round(float(str(duration).rstrip("s")) / 60, 1) if duration else None
        return RouteResult(distance_km=round(routes[0]["distanceMeters"] / 1000, 2), duration_min=minutes)


class OsrmProvider(BaseProvider):
    """Development fallback only (public demo servers)."""

    name = "osrm"

    def ready(self) -> bool:
        return True

    def geocode(self, address: str) -> tuple[float, float, str | None]:
        try:
            r = httpx.get(
                f"{settings.NOMINATIM_BASE_URL.rstrip('/')}/search",
                params={"q": address, "format": "jsonv2", "limit": 1, "countrycodes": "in"},
                headers={"User-Agent": USER_AGENT},
                timeout=HTTP_TIMEOUT,
            )
            data = r.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise DeliveryError("Could not reach the maps service, please try again") from exc
        if r.status_code != 200 or not data:
            raise DeliveryError("We could not locate this address. Please check it and try again")
        return float(data[0]["lat"]), float(data[0]["lon"]), None

    def route(self, origin, dest) -> RouteResult:
        coords = f"{origin[1]},{origin[0]};{dest[1]},{dest[0]}"
        try:
            r = httpx.get(
                f"{settings.OSRM_BASE_URL.rstrip('/')}/route/v1/driving/{coords}",
                params={"overview": "false"},
                headers={"User-Agent": USER_AGENT},
                timeout=HTTP_TIMEOUT,
            )
            data = r.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise DeliveryError("Could not reach the maps service, please try again") from exc
        if r.status_code != 200 or data.get("code") != "Ok" or not data.get("routes"):
            raise DeliveryError("No road route found to this address")
        route = data["routes"][0]
        return RouteResult(
            distance_km=round(route["distance"] / 1000, 2),
            duration_min=round(route["duration"] / 60, 1) if route.get("duration") else None,
        )


def get_provider() -> BaseProvider:
    name = (settings.DELIVERY_PROVIDER or "none").strip().lower()
    if name == "google":
        return GoogleProvider()
    if name == "osrm":
        return OsrmProvider()
    return BaseProvider()


# --------------------------------------------------------------------------- pricing
def apply_slabs(distance_km: float, config: dict) -> tuple[Decimal | None, bool]:
    """Return (charge, requires_manual_approval) for a road distance using the admin slabs."""
    slabs = sorted(
        (s for s in (config.get("slabs") or []) if s.get("up_to_km") is not None),
        key=lambda s: float(s["up_to_km"]),
    )
    for slab in slabs:
        if distance_km <= float(slab["up_to_km"]):
            return money(slab["charge"]), False
    beyond = config.get("beyond_last_slab") or {}
    if beyond.get("mode") == "fixed" and beyond.get("charge") is not None:
        return money(beyond["charge"]), False
    return None, True


# --------------------------------------------------------------------------- origin
def _address_fallbacks(address: str) -> list[str]:
    """Progressively broader queries: full address, then without the first parts."""
    parts = [p.strip() for p in address.split(",") if p.strip()]
    queries = []
    for start in range(0, max(1, len(parts) - 2)):
        q = ", ".join(parts[start:])
        if q not in queries:
            queries.append(q)
    return queries or [address]


def resolve_origin(db: Session, provider: BaseProvider, force: bool = False) -> dict:
    """Shop coordinates. Geocoded once via the active provider and cached (origin_verified stays
    false until an admin confirms or overrides the coordinates)."""
    origin = settings_store.get_setting(db, "origin")
    if not force and origin.get("lat") is not None and origin.get("lng") is not None:
        return origin
    address = origin.get("address") or settings_store.get_setting(db, "store_info").get("address")
    if not address:
        raise DeliveryError("Shop location is not configured")
    last_error: Exception | None = None
    for query in _address_fallbacks(address):
        try:
            lat, lng, place_id = provider.geocode(query)
        except DeliveryError as exc:
            last_error = exc
            continue
        origin.update(
            {
                "lat": lat,
                "lng": lng,
                "place_id": place_id,
                "origin_verified": False,
                "source": f"{provider.name}-geocode",
                "matched_query": query,
            }
        )
        settings_store.set_setting(db, "origin", origin)
        db.commit()
        return origin
    raise DeliveryError("Shop location could not be determined") from last_error


def _geocode_destination(provider: BaseProvider, address: str) -> tuple[float, float, bool]:
    """Locate a customer address. House numbers and small lanes are often missing from map
    data, so if the full address is not found the search is repeated without its leading
    parts (street, then area). Returns (lat, lng, approximate) — `approximate` is true when
    only the wider area could be located, and the quote says so."""
    last_error: DeliveryError | None = None
    parts = [p.strip() for p in address.split(",") if p.strip()]
    # never broader than "area, city, state, PIN, India": a city-wide match would misprice the delivery
    queries = [", ".join(parts[start:]) for start in range(0, max(1, len(parts) - 4))]
    for index, query in enumerate(queries):
        try:
            lat, lng, _ = provider.geocode(query)
        except DeliveryError as exc:
            last_error = exc
            continue
        return lat, lng, index > 0
    raise last_error or DeliveryError("We could not locate this address. Please check it and try again")


# --------------------------------------------------------------------------- quote
def quote_delivery(
    db: Session,
    address_text: str | None,
    lat: float | None = None,
    lng: float | None = None,
    provider: BaseProvider | None = None,
) -> Quote:
    config = settings_store.get_setting(db, "delivery")
    provider = provider or get_provider()
    approximate = False
    if not config.get("enabled", True):
        return Quote(False, provider.name, "Home delivery is currently unavailable. Please choose store pickup.")
    if not provider.ready():
        return Quote(False, provider.name, "Delivery quote unavailable — store pickup only.")
    try:
        origin = resolve_origin(db, provider)
        if lat is None or lng is None:
            if not address_text:
                return Quote(False, provider.name, "Add a delivery address to calculate the delivery charge.")
            lat, lng, approximate = _geocode_destination(provider, address_text)
        result = provider.route((origin["lat"], origin["lng"]), (lat, lng))
    except DeliveryError as exc:
        return Quote(False, provider.name, str(exc))
    except Exception:
        log.exception("delivery quote failed")
        return Quote(False, provider.name, "Delivery charge could not be calculated right now. Please try again.")

    charge, manual = apply_slabs(result.distance_km, config)
    base = dict(
        provider=provider.name,
        distance_km=result.distance_km,
        duration_min=result.duration_min,
        origin_verified=bool(origin.get("origin_verified")),
        destination={"lat": lat, "lng": lng, "approximate": approximate},
    )
    note = " Your exact address was not found on the map, so this is measured to your area." if approximate else ""
    if manual:
        return Quote(
            available=False,
            requires_manual_approval=True,
            message=(
                f"This address is {result.distance_km:g} km away, beyond our standard delivery area. "
                "Please contact the shop to arrange delivery, or choose store pickup."
            ),
            **base,
        )
    return Quote(
        available=True,
        charge=charge,
        message=f"Delivery available — {result.distance_km:g} km by road.{note}",
        **base,
    )

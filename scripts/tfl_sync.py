"""TfL client, normalization, caching, and database persistence for bus routes."""

from __future__ import annotations

import hashlib
import json
import math
import os
import random
import time
import uuid
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import httpx
from db_common import ROOT, connect
from dotenv import load_dotenv
from psycopg.types.json import Jsonb
from shapely.geometry import shape

ROUTE_NAMESPACE = uuid.UUID("3fc5124d-aa4d-4de4-9939-e423fe123356")
LONDON_BOUNDS = (-1.5, 50.8, 1.0, 52.2)
TRANSIENT_STATUS = {408, 425, 429, 500, 502, 503, 504}


class TflConfigurationError(ValueError):
    """Raised when live synchronization credentials or URLs are unsafe."""


class TflResponseError(RuntimeError):
    """Raised for a safe, credential-free TfL response failure."""


class NormalizationError(ValueError):
    """Raised when route data cannot be safely normalized."""


@dataclass(frozen=True)
class SyncSettings:
    base_url: str
    primary_key: str
    secondary_key: str | None
    requests_per_minute: int
    cache_ttl_seconds: int
    cache_dir: Path

    @classmethod
    def from_environment(cls, root: Path = ROOT) -> SyncSettings:
        load_dotenv(root / ".env", override=False)
        missing = [
            name for name in ("TFL_PRIMARY_KEY", "TFL_SECONDARY_KEY") if not os.environ.get(name)
        ]
        if missing:
            raise TflConfigurationError("Missing required variables: " + ", ".join(missing))
        base_url = os.environ.get("TFL_BASE_URL", "https://api.tfl.gov.uk").rstrip("/")
        parsed = urlparse(base_url)
        if parsed.scheme != "https" or parsed.hostname != "api.tfl.gov.uk":
            raise TflConfigurationError("TFL_BASE_URL must be https://api.tfl.gov.uk")
        rate = int(os.environ.get("TFL_REQUESTS_PER_MINUTE", "40"))
        ttl = int(os.environ.get("TFL_CACHE_TTL_SECONDS", "86400"))
        if not 1 <= rate <= 500:
            raise TflConfigurationError("TFL_REQUESTS_PER_MINUTE must be between 1 and 500")
        if ttl < 0:
            raise TflConfigurationError("TFL_CACHE_TTL_SECONDS cannot be negative")
        return cls(
            base_url=base_url,
            primary_key=os.environ["TFL_PRIMARY_KEY"],
            secondary_key=os.environ.get("TFL_SECONDARY_KEY") or None,
            requests_per_minute=rate,
            cache_ttl_seconds=ttl,
            cache_dir=root / "data/cache/tfl",
        )


@dataclass(frozen=True)
class NormalizedStop:
    id: uuid.UUID
    tfl_stop_id: str
    naptan_id: str | None
    name: str
    indicator: str | None
    stop_letter: str | None
    towards: str | None
    latitude: float
    longitude: float
    stop_type: str | None
    status: str | None
    raw_hash: str
    raw_payload: dict[str, Any]


@dataclass(frozen=True)
class NormalizedVariant:
    id: uuid.UUID
    variant_key: str
    direction: str
    origin: str | None
    destination: str | None
    branch_name: str | None
    service_type: str
    geometry: dict[str, Any]
    geometry_source: str
    variant_hash: str
    stops: tuple[NormalizedStop, ...]
    raw_payload: dict[str, Any]


@dataclass(frozen=True)
class NormalizedRoute:
    id: uuid.UUID
    tfl_line_id: str
    route_number: str
    display_name: str
    is_night_route: bool
    route_sections: list[dict[str, Any]]
    service_types: list[str]
    retrieved_at: datetime
    raw_hash: str
    raw_payload: dict[str, Any]
    variants: tuple[NormalizedVariant, ...]


@dataclass
class SyncCounters:
    routes_seen: int = 0
    routes_inserted: int = 0
    routes_updated: int = 0
    variants_seen: int = 0
    variants_inserted: int = 0
    variants_updated: int = 0
    stops_seen: int = 0
    stops_inserted: int = 0
    stops_updated: int = 0
    route_stop_rows_seen: int = 0
    requests_made: int = 0


def stable_uuid(kind: str, key: str) -> uuid.UUID:
    return uuid.uuid5(ROUTE_NAMESPACE, f"{kind}:{key}")


def stable_hash(value: object) -> str:
    return hashlib.sha256(
        json.dumps(value, sort_keys=True, separators=(",", ":"), default=str).encode()
    ).hexdigest()


class ResponseCache:
    def __init__(self, directory: Path, ttl_seconds: int) -> None:
        self.directory = directory
        self.ttl_seconds = ttl_seconds

    def key(self, path: str, params: Mapping[str, object]) -> str:
        safe_params = {key: value for key, value in params.items() if key != "app_key"}
        return stable_hash({"path": path, "params": safe_params})

    def read(self, path: str, params: Mapping[str, object]) -> Any | None:
        cache_path = self.directory / f"{self.key(path, params)}.json"
        if not cache_path.exists() or self.ttl_seconds == 0:
            return None
        try:
            envelope = json.loads(cache_path.read_text())
            retrieved_at = datetime.fromisoformat(envelope["retrieved_at"])
            age = (datetime.now(UTC) - retrieved_at).total_seconds()
            return envelope["payload"] if age <= self.ttl_seconds else None
        except (OSError, ValueError, KeyError, TypeError):
            return None

    def write(self, path: str, params: Mapping[str, object], payload: Any) -> None:
        self.directory.mkdir(parents=True, exist_ok=True)
        safe_params = {key: value for key, value in params.items() if key != "app_key"}
        envelope = {
            "retrieved_at": datetime.now(UTC).isoformat(),
            "path": path,
            "params": safe_params,
            "payload": payload,
        }
        cache_path = self.directory / f"{self.key(path, params)}.json"
        temporary = cache_path.with_suffix(".tmp")
        temporary.write_text(json.dumps(envelope, separators=(",", ":")))
        temporary.replace(cache_path)


class RateLimiter:
    def __init__(
        self,
        requests_per_minute: int,
        *,
        clock: Callable[[], float] = time.monotonic,
        sleeper: Callable[[float], None] = time.sleep,
    ) -> None:
        self.interval = 60.0 / requests_per_minute
        self.clock = clock
        self.sleeper = sleeper
        self.last_request: float | None = None

    def wait(self) -> None:
        now = self.clock()
        if self.last_request is not None:
            remaining = self.interval - (now - self.last_request)
            if remaining > 0:
                self.sleeper(remaining)
        self.last_request = self.clock()


class TflClient:
    def __init__(
        self,
        settings: SyncSettings,
        *,
        client: httpx.Client | None = None,
        sleeper: Callable[[float], None] = time.sleep,
        random_source: Callable[[], float] = random.random,
    ) -> None:
        self.settings = settings
        self.client = client or httpx.Client(base_url=settings.base_url, timeout=20)
        self._owns_client = client is None
        self.sleeper = sleeper
        self.random_source = random_source
        self.rate_limiter = RateLimiter(settings.requests_per_minute, sleeper=sleeper)
        self.cache = ResponseCache(settings.cache_dir, settings.cache_ttl_seconds)
        self.requests_made = 0

    def close(self) -> None:
        if self._owns_client:
            self.client.close()

    def __enter__(self) -> TflClient:
        return self

    def __exit__(self, *_args: object) -> None:
        self.close()

    def get_json(
        self,
        path: str,
        params: Mapping[str, str | int | float | bool | None] | None = None,
        *,
        force_refresh: bool = False,
    ) -> Any:
        base_params = dict(params or {})
        if not force_refresh:
            cached = self.cache.read(path, base_params)
            if cached is not None:
                return cached
        key = self.settings.primary_key
        used_secondary = False
        last_status: int | None = None
        for attempt in range(5):
            self.rate_limiter.wait()
            request_params = {**base_params, "app_key": key}
            try:
                response = self.client.get(path, params=request_params)
                self.requests_made += 1
                last_status = response.status_code
            except httpx.TransportError as error:
                if attempt == 4:
                    raise TflResponseError(
                        f"TfL request failed for {path}: {type(error).__name__}"
                    ) from error
                self.sleeper(min(8.0, 0.5 * (2**attempt)) + self.random_source() * 0.25)
                continue
            if response.status_code in {401, 403}:
                if self.settings.secondary_key and not used_secondary:
                    key = self.settings.secondary_key
                    used_secondary = True
                    continue
                raise TflResponseError(f"TfL rejected the configured key for {path}")
            if response.status_code in TRANSIENT_STATUS:
                if attempt == 4:
                    break
                retry_after = response.headers.get("Retry-After")
                try:
                    delay = float(retry_after) if retry_after else 0.5 * (2**attempt)
                except ValueError:
                    delay = 0.5 * (2**attempt)
                self.sleeper(min(delay, 30.0) + self.random_source() * 0.25)
                continue
            if response.is_error:
                raise TflResponseError(f"TfL returned HTTP {response.status_code} for {path}")
            try:
                payload = response.json()
            except ValueError as error:
                raise TflResponseError(f"TfL returned malformed JSON for {path}") from error
            self.cache.write(path, base_params, payload)
            return payload
        raise TflResponseError(f"TfL remained unavailable for {path} (HTTP {last_status})")

    def inventory(self, *, force_refresh: bool = False) -> list[dict[str, Any]]:
        payload = self.get_json("/Line/Mode/bus", force_refresh=force_refresh)
        if not isinstance(payload, list):
            raise TflResponseError("TfL bus inventory had an unexpected shape")
        routes = [item for item in payload if isinstance(item, dict) and item.get("id")]
        if not routes:
            raise TflResponseError("TfL bus inventory contained no routes")
        return routes

    def route_payloads(
        self,
        line: Mapping[str, Any],
        *,
        force_refresh: bool = False,
    ) -> tuple[dict[str, Any], list[tuple[str, dict[str, Any]]]]:
        line_id = str(line.get("id") or "").strip()
        if not line_id or len(line_id) > 32:
            raise NormalizationError("TfL line metadata is missing a safe line ID")
        advertised = line.get("serviceTypes")
        service_types = (
            {
                str(item.get("name"))
                for item in advertised
                if isinstance(item, dict) and item.get("name") in {"Regular", "Night"}
            }
            if isinstance(advertised, list)
            else set()
        )
        if not service_types:
            service_types = {"Night" if line_id.upper().startswith("N") else "Regular"}
        metadata_payload: dict[str, Any] = dict(line)
        sequences: list[tuple[str, dict[str, Any]]] = []
        for service_type in sorted(service_types):
            route_meta = self.get_json(
                f"/Line/{line_id}/Route",
                {"serviceTypes": service_type},
                force_refresh=force_refresh,
            )
            if isinstance(route_meta, list) and route_meta and isinstance(route_meta[0], dict):
                metadata_payload.update(route_meta[0])
            sequence = self.get_json(
                f"/Line/{line_id}/Route/Sequence/all",
                {"serviceTypes": service_type, "excludeCrowding": "true"},
                force_refresh=force_refresh,
            )
            if isinstance(sequence, dict):
                sequences.append((service_type, sequence))
        if not sequences:
            raise NormalizationError(f"No usable route sequence returned for line {line_id}")
        return metadata_payload, sequences


def _pair(value: object) -> tuple[float, float] | None:
    if not isinstance(value, Sequence) or isinstance(value, str | bytes) or len(value) < 2:
        return None
    first, second = value[0], value[1]
    if not isinstance(first, int | float) or not isinstance(second, int | float):
        return None
    longitude, latitude = float(first), float(second)
    west, south, east, north = LONDON_BOUNDS
    if west <= longitude <= east and south <= latitude <= north:
        return longitude, latitude
    if south <= longitude <= north and west <= latitude <= east:
        return latitude, longitude
    raise NormalizationError("Route geometry contains coordinates outside London bounds")


def _coordinate_lines(value: object) -> list[list[list[float]]]:
    if isinstance(value, str):
        try:
            return _coordinate_lines(json.loads(value))
        except json.JSONDecodeError as error:
            raise NormalizationError("TfL line geometry is not valid JSON") from error
    if isinstance(value, dict):
        geometry_type = value.get("type")
        coordinates = value.get("coordinates")
        if geometry_type not in {"LineString", "MultiLineString"}:
            raise NormalizationError("TfL geometry is not a line geometry")
        return _coordinate_lines(coordinates)
    if not isinstance(value, Sequence) or isinstance(value, str | bytes) or not value:
        raise NormalizationError("TfL line geometry is empty")
    first_pair = _pair(value[0])
    if first_pair is not None:
        line = []
        for item in value:
            coordinate = _pair(item)
            if coordinate is None:
                raise NormalizationError("TfL line geometry mixes coordinate shapes")
            line.append([coordinate[0], coordinate[1]])
        if len(line) < 2:
            raise NormalizationError("TfL line geometry has fewer than two points")
        return [line]
    lines: list[list[list[float]]] = []
    for item in value:
        lines.extend(_coordinate_lines(item))
    return lines


def normalized_geometry(value: object) -> dict[str, Any]:
    lines = _coordinate_lines(value)
    geometry: dict[str, Any] = (
        {"type": "LineString", "coordinates": lines[0]}
        if len(lines) == 1
        else {"type": "MultiLineString", "coordinates": lines}
    )
    candidate = shape(geometry)
    if (
        candidate.is_empty
        or not candidate.is_valid
        or candidate.geom_type
        not in {
            "LineString",
            "MultiLineString",
        }
    ):
        raise NormalizationError("TfL line geometry is not a valid non-empty line")
    west, south, east, north = candidate.bounds
    london_west, london_south, london_east, london_north = LONDON_BOUNDS
    if not (
        london_west <= west <= east <= london_east
        and london_south <= south <= north <= london_north
    ):
        raise NormalizationError("TfL line geometry bounds fall outside Greater London")
    return geometry


def _geometry_endpoints(geometry: Mapping[str, Any]) -> tuple[list[float], list[float]]:
    coordinates = geometry["coordinates"]
    if geometry["type"] == "LineString":
        return coordinates[0], coordinates[-1]
    return coordinates[0][0], coordinates[-1][-1]


def _reverse_geometry(geometry: dict[str, Any]) -> dict[str, Any]:
    if geometry["type"] == "LineString":
        return {"type": "LineString", "coordinates": list(reversed(geometry["coordinates"]))}
    return {
        "type": "MultiLineString",
        "coordinates": [list(reversed(line)) for line in reversed(geometry["coordinates"])],
    }


def _distance(left: Sequence[float], right: Sequence[float]) -> float:
    return math.hypot(left[0] - right[0], left[1] - right[1])


def choose_geometry(
    candidates: Sequence[dict[str, Any]], stops: Sequence[NormalizedStop]
) -> tuple[dict[str, Any], str]:
    if len(stops) < 2:
        raise NormalizationError("A route variant needs at least two valid stops")
    origin = [stops[0].longitude, stops[0].latitude]
    destination = [stops[-1].longitude, stops[-1].latitude]
    scores: list[tuple[float, bool, dict[str, Any]]] = []
    for geometry in candidates:
        start, end = _geometry_endpoints(geometry)
        forward = max(_distance(start, origin), _distance(end, destination))
        reverse = max(_distance(end, origin), _distance(start, destination))
        scores.append((min(forward, reverse), reverse < forward, geometry))
    scores.sort(key=lambda item: item[0])
    if scores and scores[0][0] <= 0.02:
        ambiguous = len(scores) > 1 and scores[1][0] <= scores[0][0] + 0.002
        if not ambiguous:
            _, reverse, selected = scores[0]
            return (_reverse_geometry(selected) if reverse else selected), "tfl"
    fallback = {
        "type": "LineString",
        "coordinates": [[stop.longitude, stop.latitude] for stop in stops],
    }
    return normalized_geometry(fallback), "constructed_from_stop_sequence"


def normalize_stop(payload: Mapping[str, Any]) -> NormalizedStop:
    tfl_id = str(payload.get("id") or payload.get("naptanId") or "").strip()
    name = str(payload.get("name") or payload.get("commonName") or "").strip()
    try:
        latitude = float(payload["lat"] if "lat" in payload else payload["latitude"])
        longitude = float(payload["lon"] if "lon" in payload else payload["longitude"])
    except (KeyError, TypeError, ValueError) as error:
        raise NormalizationError("TfL stop is missing numeric coordinates") from error
    west, south, east, north = LONDON_BOUNDS
    if not (west <= longitude <= east and south <= latitude <= north):
        raise NormalizationError("TfL stop coordinates fall outside Greater London")
    if not tfl_id or not name:
        raise NormalizationError("TfL stop is missing an ID or name")
    raw = {
        key: payload.get(key)
        for key in (
            "id",
            "naptanId",
            "name",
            "commonName",
            "indicator",
            "stopLetter",
            "towards",
            "stopType",
            "status",
        )
        if payload.get(key) is not None
    }
    return NormalizedStop(
        id=stable_uuid("stop", tfl_id),
        tfl_stop_id=tfl_id,
        naptan_id=str(payload.get("naptanId")) if payload.get("naptanId") else None,
        name=name,
        indicator=str(payload.get("indicator")) if payload.get("indicator") else None,
        stop_letter=str(payload.get("stopLetter")) if payload.get("stopLetter") else None,
        towards=str(payload.get("towards")) if payload.get("towards") else None,
        latitude=latitude,
        longitude=longitude,
        stop_type=str(payload.get("stopType")) if payload.get("stopType") else None,
        status=str(payload.get("status")) if payload.get("status") is not None else None,
        raw_hash=stable_hash(raw),
        raw_payload=raw,
    )


def _line_candidates(
    sequence_payloads: Iterable[tuple[str, Mapping[str, Any]]],
) -> list[dict[str, Any]]:
    candidates: list[dict[str, Any]] = []
    seen: set[str] = set()
    for _, payload in sequence_payloads:
        raw_lines = payload.get("lineStrings")
        if not isinstance(raw_lines, list):
            continue
        for raw_line in raw_lines:
            try:
                geometry = normalized_geometry(raw_line)
            except NormalizationError:
                continue
            digest = stable_hash(geometry)
            if digest not in seen:
                candidates.append(geometry)
                seen.add(digest)
    return candidates


def normalize_route(
    line: Mapping[str, Any],
    sequence_payloads: Sequence[tuple[str, dict[str, Any]]],
    *,
    retrieved_at: datetime | None = None,
) -> NormalizedRoute:
    timestamp = retrieved_at or datetime.now(UTC)
    line_id = str(line.get("id") or line.get("lineId") or "").strip()
    route_number = str(line.get("name") or line_id).strip()
    if not line_id or len(line_id) > 32 or not route_number:
        raise NormalizationError("TfL line is missing a safe ID or route number")
    route_id = stable_uuid("route", line_id.lower())
    candidates = _line_candidates(sequence_payloads)
    variants: list[NormalizedVariant] = []
    service_types_seen: set[str] = set()
    for service_type, payload in sequence_payloads:
        service_types_seen.add(service_type)
        sequences = payload.get("stopPointSequences")
        if not isinstance(sequences, list):
            continue
        for raw_sequence in sequences:
            if not isinstance(raw_sequence, dict):
                continue
            raw_stops = raw_sequence.get("stopPoint")
            if not isinstance(raw_stops, list):
                continue
            stops: list[NormalizedStop] = []
            for raw_stop in raw_stops:
                if isinstance(raw_stop, dict):
                    stops.append(normalize_stop(raw_stop))
            if len(stops) < 2:
                continue
            direction = str(raw_sequence.get("direction") or "unknown").lower()
            if direction not in {"inbound", "outbound"}:
                direction = "unknown"
            branch = str(raw_sequence.get("branchId", "0"))
            stop_signature = stable_hash([stop.tfl_stop_id for stop in stops])[:16]
            variant_key = f"{service_type.lower()}:{direction}:{branch}:{stop_signature}"
            geometry, geometry_source = choose_geometry(candidates, stops)
            variant_raw = {
                "branchId": raw_sequence.get("branchId"),
                "nextBranchIds": raw_sequence.get("nextBranchIds") or [],
                "prevBranchIds": raw_sequence.get("prevBranchIds") or [],
                "direction": direction,
                "serviceType": service_type,
            }
            variant_hash = stable_hash(
                {"stops": [stop.raw_hash for stop in stops], "geometry": geometry, **variant_raw}
            )
            variants.append(
                NormalizedVariant(
                    id=stable_uuid("variant", f"{line_id.lower()}:{variant_key}"),
                    variant_key=variant_key,
                    direction=direction,
                    origin=stops[0].name,
                    destination=stops[-1].name,
                    branch_name=branch,
                    service_type=service_type.lower(),
                    geometry=geometry,
                    geometry_source=geometry_source,
                    variant_hash=variant_hash,
                    stops=tuple(stops),
                    raw_payload=variant_raw,
                )
            )
    if not variants:
        raise NormalizationError(f"No valid variants were found for line {line_id}")
    route_sections = (
        [item for item in line.get("routeSections", []) if isinstance(item, dict)]
        if isinstance(line.get("routeSections"), list)
        else []
    )
    raw = {
        "id": line_id,
        "name": route_number,
        "modeName": line.get("modeName") or line.get("mode"),
        "routeSections": route_sections,
        "serviceTypes": sorted(service_types_seen),
    }
    return NormalizedRoute(
        id=route_id,
        tfl_line_id=line_id,
        route_number=route_number,
        display_name=str(line.get("name") or route_number),
        is_night_route=line_id.upper().startswith("N") or "Night" in service_types_seen,
        route_sections=route_sections,
        service_types=sorted(service_types_seen),
        retrieved_at=timestamp,
        raw_hash=stable_hash(raw),
        raw_payload=raw,
        variants=tuple(variants),
    )


class BusOverlayRepository:
    def create_sync_run(self, sync_type: str, metadata: Mapping[str, Any]) -> uuid.UUID:
        run_id = uuid.uuid4()
        with connect() as connection, connection.transaction(), connection.cursor() as cursor:
            cursor.execute(
                """
                update routenest_bus_overlay.sync_runs
                set status='partial', completed_at=now(),
                    warnings=warnings || %s
                where status='running' and sync_type=%s
                """,
                (Jsonb(["Superseded by a resumed synchronization run."]), sync_type),
            )
            cursor.execute(
                """
                insert into routenest_bus_overlay.sync_runs(id, sync_type, status, metadata)
                values (%s, %s, 'running', %s)
                """,
                (run_id, sync_type, Jsonb(dict(metadata))),
            )
        return run_id

    def finish_sync_run(
        self,
        run_id: uuid.UUID,
        status: str,
        counters: SyncCounters,
        *,
        warnings: Sequence[str] = (),
        errors: Sequence[str] = (),
        metadata: Mapping[str, Any] | None = None,
    ) -> None:
        with connect() as connection, connection.transaction(), connection.cursor() as cursor:
            cursor.execute(
                """
                update routenest_bus_overlay.sync_runs set
                  status=%s, completed_at=now(), routes_seen=%s, routes_inserted=%s,
                  routes_updated=%s, variants_seen=%s, variants_inserted=%s,
                  variants_updated=%s, stops_seen=%s, stops_inserted=%s,
                  stops_updated=%s, route_stop_rows_seen=%s, requests_made=%s,
                  warnings=%s, errors=%s, metadata=metadata || %s
                where id=%s
                """,
                (
                    status,
                    counters.routes_seen,
                    counters.routes_inserted,
                    counters.routes_updated,
                    counters.variants_seen,
                    counters.variants_inserted,
                    counters.variants_updated,
                    counters.stops_seen,
                    counters.stops_inserted,
                    counters.stops_updated,
                    counters.route_stop_rows_seen,
                    counters.requests_made,
                    Jsonb(list(warnings)),
                    Jsonb(list(errors)),
                    Jsonb(dict(metadata or {})),
                    run_id,
                ),
            )

    def upsert_route(
        self, route: NormalizedRoute, run_id: uuid.UUID, counters: SyncCounters
    ) -> None:
        with connect() as connection, connection.transaction(), connection.cursor() as cursor:
            cursor.execute(
                "select 1 from routenest_bus_overlay.bus_routes where id=%s", (route.id,)
            )
            route_exists = cursor.fetchone() is not None
            cursor.execute(
                """
                insert into routenest_bus_overlay.bus_routes(
                  id, tfl_line_id, route_number, display_name, is_night_route, is_active,
                  route_sections, service_types, retrieved_at, raw_hash, raw_payload
                ) values (%s,%s,%s,%s,%s,true,%s,%s,%s,%s,%s)
                on conflict (tfl_line_id) do update set
                  route_number=excluded.route_number, display_name=excluded.display_name,
                  is_night_route=excluded.is_night_route, is_active=true,
                  route_sections=excluded.route_sections, service_types=excluded.service_types,
                  retrieved_at=excluded.retrieved_at, raw_hash=excluded.raw_hash,
                  raw_payload=excluded.raw_payload
                """,
                (
                    route.id,
                    route.tfl_line_id,
                    route.route_number,
                    route.display_name,
                    route.is_night_route,
                    Jsonb(route.route_sections),
                    Jsonb(route.service_types),
                    route.retrieved_at,
                    route.raw_hash,
                    Jsonb(route.raw_payload),
                ),
            )
            counters.routes_seen += 1
            if route_exists:
                counters.routes_updated += 1
            else:
                counters.routes_inserted += 1

            unique_stops = {stop.id: stop for variant in route.variants for stop in variant.stops}
            stop_ids = list(unique_stops)
            cursor.execute(
                """
                select id
                from routenest_bus_overlay.bus_stops
                where id = any(%s)
                """,
                (stop_ids,),
            )
            existing_stop_ids = {row[0] for row in cursor.fetchall()}
            cursor.executemany(
                """
                insert into routenest_bus_overlay.bus_stops(
                  id, tfl_stop_id, naptan_id, common_name, indicator, stop_letter,
                  towards, latitude, longitude, location, stop_type, status,
                  retrieved_at, raw_hash, raw_payload
                ) values (
                  %s,%s,%s,%s,%s,%s,%s,%s,%s,
                  extensions.st_setsrid(extensions.st_makepoint(%s,%s),4326)
                    ::extensions.geography,
                  %s,%s,%s,%s,%s
                )
                on conflict (tfl_stop_id) do update set
                  naptan_id=excluded.naptan_id, common_name=excluded.common_name,
                  indicator=excluded.indicator, stop_letter=excluded.stop_letter,
                  towards=excluded.towards, latitude=excluded.latitude,
                  longitude=excluded.longitude, location=excluded.location,
                  stop_type=excluded.stop_type, status=excluded.status,
                  retrieved_at=excluded.retrieved_at, raw_hash=excluded.raw_hash,
                  raw_payload=excluded.raw_payload
                """,
                [
                    (
                        stop.id,
                        stop.tfl_stop_id,
                        stop.naptan_id,
                        stop.name,
                        stop.indicator,
                        stop.stop_letter,
                        stop.towards,
                        stop.latitude,
                        stop.longitude,
                        stop.longitude,
                        stop.latitude,
                        stop.stop_type,
                        stop.status,
                        route.retrieved_at,
                        stop.raw_hash,
                        Jsonb(stop.raw_payload),
                    )
                    for stop in unique_stops.values()
                ],
            )
            counters.stops_seen += len(unique_stops)
            counters.stops_updated += len(existing_stop_ids)
            counters.stops_inserted += len(unique_stops) - len(existing_stop_ids)

            seen_variants: list[uuid.UUID] = []
            for variant in route.variants:
                cursor.execute(
                    "select 1 from routenest_bus_overlay.bus_route_variants where id=%s",
                    (variant.id,),
                )
                variant_exists = cursor.fetchone() is not None
                cursor.execute(
                    """
                    insert into routenest_bus_overlay.bus_route_variants(
                      id, bus_route_id, variant_key, direction, origin_stop_name,
                      destination_stop_name, branch_name, service_type, stop_count,
                      geometry, geometry_geojson, geometry_source, variant_hash,
                      is_active, retrieved_at, raw_payload
                    ) values (
                      %s,%s,%s,%s,%s,%s,%s,%s,%s,
                      extensions.st_geomfromgeojson(%s),%s,%s,%s,true,%s,%s
                    )
                    on conflict (bus_route_id, variant_key) do update set
                      direction=excluded.direction, origin_stop_name=excluded.origin_stop_name,
                      destination_stop_name=excluded.destination_stop_name,
                      branch_name=excluded.branch_name, service_type=excluded.service_type,
                      stop_count=excluded.stop_count, geometry=excluded.geometry,
                      geometry_geojson=excluded.geometry_geojson,
                      geometry_source=excluded.geometry_source,
                      variant_hash=excluded.variant_hash, is_active=true,
                      retrieved_at=excluded.retrieved_at, raw_payload=excluded.raw_payload
                    """,
                    (
                        variant.id,
                        route.id,
                        variant.variant_key,
                        variant.direction,
                        variant.origin,
                        variant.destination,
                        variant.branch_name,
                        variant.service_type,
                        len(variant.stops),
                        json.dumps(variant.geometry, separators=(",", ":")),
                        Jsonb(variant.geometry),
                        variant.geometry_source,
                        variant.variant_hash,
                        route.retrieved_at,
                        Jsonb(variant.raw_payload),
                    ),
                )
                counters.variants_seen += 1
                if variant_exists:
                    counters.variants_updated += 1
                else:
                    counters.variants_inserted += 1
                seen_variants.append(variant.id)
                cursor.execute(
                    """
                    delete from routenest_bus_overlay.bus_route_variant_stops
                    where route_variant_id=%s
                    """,
                    (variant.id,),
                )
                cursor.executemany(
                    """
                    insert into routenest_bus_overlay.bus_route_variant_stops(
                      id, route_variant_id, bus_stop_id, stop_sequence, is_timing_point
                    ) values (%s,%s,%s,%s,%s)
                    """,
                    [
                        (
                            stable_uuid("variant-stop", f"{variant.id}:{position}"),
                            variant.id,
                            stop.id,
                            position,
                            None,
                        )
                        for position, stop in enumerate(variant.stops)
                    ],
                )
                counters.route_stop_rows_seen += len(variant.stops)
            cursor.execute(
                """
                update routenest_bus_overlay.bus_route_variants
                set is_active=false
                where bus_route_id=%s and not (id = any(%s))
                """,
                (route.id, seen_variants),
            )

    def mark_routes_inactive_except(self, active_route_ids: Sequence[uuid.UUID]) -> None:
        with connect() as connection, connection.transaction(), connection.cursor() as cursor:
            cursor.execute(
                """
                update routenest_bus_overlay.bus_routes
                set is_active=false
                where not (id = any(%s))
                """,
                (list(active_route_ids),),
            )


def public_route_summary(route: NormalizedRoute) -> dict[str, Any]:
    geometry_sources: dict[str, int] = {}
    unique_stops: set[str] = set()
    route_stop_rows = 0
    for variant in route.variants:
        geometry_sources[variant.geometry_source] = (
            geometry_sources.get(variant.geometry_source, 0) + 1
        )
        route_stop_rows += len(variant.stops)
        unique_stops.update(stop.tfl_stop_id for stop in variant.stops)
    return {
        "tfl_line_id": route.tfl_line_id,
        "route_number": route.route_number,
        "variants": len(route.variants),
        "stops": len(unique_stops),
        "route_stop_rows": route_stop_rows,
        "geometry_sources": geometry_sources,
        "retrieved_at": route.retrieved_at.isoformat(),
    }


def counters_dict(counters: SyncCounters) -> dict[str, int]:
    return {key: int(value) for key, value in asdict(counters).items()}

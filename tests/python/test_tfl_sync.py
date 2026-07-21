from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path

import httpx
import pytest
from tfl_sync import (
    NormalizationError,
    NormalizedStop,
    ResponseCache,
    SyncSettings,
    TflClient,
    choose_geometry,
    normalize_route,
    normalize_stop,
    normalized_geometry,
    stable_hash,
    stable_uuid,
)


def settings(tmp_path: Path, secondary: str | None = "secondary-test-key") -> SyncSettings:
    return SyncSettings(
        base_url="https://api.tfl.gov.uk",
        primary_key="primary-test-key",
        secondary_key=secondary,
        requests_per_minute=500,
        cache_ttl_seconds=60,
        cache_dir=tmp_path,
    )


def test_primary_key_is_sent_as_app_key_and_secondary_is_one_time_fallback(tmp_path: Path) -> None:
    seen: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        key = request.url.params["app_key"]
        seen.append(key)
        return httpx.Response(403 if key == "primary-test-key" else 200, json={"ok": True})

    client = httpx.Client(base_url="https://api.tfl.gov.uk", transport=httpx.MockTransport(handler))
    tfl = TflClient(settings(tmp_path), client=client, sleeper=lambda _delay: None)
    assert tfl.get_json("/Line/Meta/Modes") == {"ok": True}
    assert seen == ["primary-test-key", "secondary-test-key"]
    assert tfl.requests_made == 2


def test_rate_limit_retries_same_key_and_honors_retry_after(tmp_path: Path) -> None:
    seen: list[str] = []
    delays: list[float] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request.url.params["app_key"])
        if len(seen) == 1:
            return httpx.Response(429, headers={"Retry-After": "2"})
        return httpx.Response(200, json=[])

    client = httpx.Client(base_url="https://api.tfl.gov.uk", transport=httpx.MockTransport(handler))
    tfl = TflClient(
        settings(tmp_path), client=client, sleeper=delays.append, random_source=lambda: 0
    )
    assert tfl.get_json("/Line/Mode/bus") == []
    assert seen == ["primary-test-key", "primary-test-key"]
    assert 2.0 in delays


def test_cache_key_excludes_credentials_and_respects_ttl(tmp_path: Path) -> None:
    cache = ResponseCache(tmp_path, 60)
    first = cache.key("/Line/356", {"app_key": "one", "direction": "all"})
    second = cache.key("/Line/356", {"app_key": "two", "direction": "all"})
    assert first == second
    cache.write(
        "/Line/356",
        {"app_key": "secret", "direction": "all"},
        {"id": "356"},
    )
    content = (tmp_path / f"{first}.json").read_text()
    assert "secret" not in content
    assert cache.read("/Line/356", {"direction": "all"}) == {"id": "356"}


def test_geometry_corrects_obvious_coordinate_reversal_and_validates_london() -> None:
    geometry = normalized_geometry([[51.5, -0.1], [51.51, -0.11]])
    assert geometry["coordinates"][0] == [-0.1, 51.5]
    with pytest.raises(NormalizationError, match="outside"):
        normalized_geometry([[10, 10], [11, 11]])


def test_ambiguous_tfl_geometry_falls_back_to_ordered_stops() -> None:
    stops = (
        NormalizedStop(
            stable_uuid("stop", "a"),
            "a",
            None,
            "A",
            None,
            None,
            None,
            51.5,
            -0.1,
            None,
            None,
            "a",
            {},
        ),
        NormalizedStop(
            stable_uuid("stop", "b"),
            "b",
            None,
            "B",
            None,
            None,
            None,
            51.51,
            -0.11,
            None,
            None,
            "b",
            {},
        ),
    )
    candidate = normalized_geometry([[-0.1, 51.5], [-0.11, 51.51]])
    geometry, source = choose_geometry([candidate, candidate], stops)
    assert source == "constructed_from_stop_sequence"
    assert geometry["coordinates"] == [[-0.1, 51.5], [-0.11, 51.51]]


def test_normalizes_route_number_as_string_variants_and_stop_order() -> None:
    line = {"id": "N68", "name": "N68", "modeName": "bus"}
    sequence = {
        "lineStrings": [json.dumps([[-0.1, 51.5], [-0.11, 51.51]])],
        "stopPointSequences": [
            {
                "direction": "inbound",
                "branchId": 3,
                "stopPoint": [
                    {"id": "a", "name": "First", "lat": 51.5, "lon": -0.1},
                    {"id": "b", "name": "Second", "lat": 51.51, "lon": -0.11},
                ],
            }
        ],
    }
    route = normalize_route(line, [("Night", sequence)], retrieved_at=datetime.now(UTC))
    assert route.route_number == "N68"
    assert route.is_night_route is True
    assert route.variants[0].direction == "inbound"
    assert [stop.tfl_stop_id for stop in route.variants[0].stops] == ["a", "b"]
    assert route.variants[0].geometry_source == "tfl"
    assert stable_hash(route.raw_payload) == stable_hash(route.raw_payload)


def test_stop_parser_rejects_missing_and_non_london_coordinates() -> None:
    with pytest.raises(NormalizationError, match="numeric"):
        normalize_stop({"id": "a", "name": "A"})
    with pytest.raises(NormalizationError, match="Greater London"):
        normalize_stop({"id": "a", "name": "A", "lat": 40, "lon": -74})

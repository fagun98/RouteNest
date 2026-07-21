#!/usr/bin/env python3
"""Verify route 356 and multi-route demo prerequisites through public RPCs."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from typing import Any

from db_common import ROOT, connect


def verify_demo() -> dict[str, Any]:
    with connect() as connection, connection.cursor() as cursor:
        cursor.execute("select * from public.bus_overlay_search_routes(%s, %s)", ("356", 10))
        result = cursor.fetchone()
        if result is None:
            return {
                "verified_at": datetime.now(UTC).isoformat(),
                "passed": False,
                "reason": "Bus data has not been synchronized yet",
                "scenarios": [],
            }
        route_id = result[0]
        cursor.execute("select public.bus_overlay_get_route(%s, true)", (route_id,))
        route_row = cursor.fetchone()
        if route_row is None:
            raise RuntimeError("Route RPC returned no row")
        route = route_row[0]
        cursor.execute("select public.bus_overlay_get_routes(%s)", ([route_id],))
        batch_row = cursor.fetchone()
        if batch_row is None:
            raise RuntimeError("Batch route RPC returned no row")
        batch = batch_row[0]
    variants = route.get("variants", []) if isinstance(route, dict) else []
    directions = {item.get("direction") for item in variants if isinstance(item, dict)}
    stops = sum(len(item.get("stops", [])) for item in variants if isinstance(item, dict))
    checks = {
        "route_356_search": True,
        "route_356_variants": len(variants) > 0,
        "route_356_stops": stops > 0,
        "direction_control_data": bool(directions & {"inbound", "outbound"}),
        "batch_rpc": isinstance(batch, list) and len(batch) == 1,
    }
    variant_summaries = [
        {
            "direction": item.get("direction"),
            "origin": item.get("origin"),
            "destination": item.get("destination"),
            "service_type": item.get("serviceType"),
            "geometry_source": item.get("geometrySource"),
            "stop_rows": len(item.get("stops", [])),
        }
        for item in variants
        if isinstance(item, dict)
    ]
    return {
        "verified_at": datetime.now(UTC).isoformat(),
        "passed": all(checks.values()),
        "route": route.get("route") if isinstance(route, dict) else None,
        "variant_count": len(variants),
        "stop_rows": stops,
        "directions": sorted(str(value) for value in directions),
        "variants": variant_summaries,
        "scenarios": checks,
    }


def main() -> int:
    report = verify_demo()
    reports = ROOT / "reports"
    reports.mkdir(parents=True, exist_ok=True)
    (reports / "demo-verification.json").write_text(
        json.dumps(report, indent=2, default=str) + "\n"
    )
    if report["passed"]:
        variant_count = report["variant_count"]
        stop_rows = report["stop_rows"]
        print(f"Demo verification passed: {variant_count} variants, {stop_rows} route-stop rows.")
        return 0
    print(f"Demo verification failed: {report.get('reason', 'one or more checks failed')}")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())

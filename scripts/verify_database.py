#!/usr/bin/env python3
"""Verify the remote bus-overlay schema, indexes, grants, RPCs, and geometry."""

from __future__ import annotations

import json
import time
import uuid
from datetime import UTC, datetime
from typing import Any

from db_common import ROOT, connect
from psycopg.types.json import Jsonb

REQUIRED_TABLES = {
    "schema_migrations",
    "sync_runs",
    "bus_routes",
    "bus_route_variants",
    "bus_stops",
    "bus_route_variant_stops",
}
REQUIRED_FUNCTIONS = {
    "bus_overlay_search_routes",
    "bus_overlay_get_route",
    "bus_overlay_get_routes",
    "bus_overlay_get_routes_by_line_ids",
    "bus_overlay_get_sync_status",
}
REQUIRED_INDEXES = {
    "bus_routes_route_number_idx",
    "bus_routes_route_number_lower_idx",
    "bus_route_variants_geometry_idx",
    "bus_stops_location_idx",
    "bus_route_variant_stops_variant_idx",
}


def verify_rpc_contracts(cursor: Any) -> dict[str, bool]:
    route_ids = [
        uuid.UUID("f0000000-0000-4000-8000-000000000001"),
        uuid.UUID("f0000000-0000-4000-8000-000000000002"),
        uuid.UUID("f0000000-0000-4000-8000-000000000003"),
    ]
    line_ids = ["__verify_exact__", "__verify_prefix__", "__verify_partial__"]
    route_numbers = ["VERIFY356", "VERIFY356A", "XVERIFY356Y"]
    cursor.executemany(
        """
        insert into routenest_bus_overlay.bus_routes(
          id, tfl_line_id, route_number, display_name, retrieved_at
        ) values (%s, %s, %s, %s, now())
        """,
        [
            (route_id, line_id, route_number, route_number)
            for route_id, line_id, route_number in zip(
                route_ids, line_ids, route_numbers, strict=True
            )
        ],
    )
    stop_ids = [
        uuid.UUID("f2000000-0000-4000-8000-000000000001"),
        uuid.UUID("f2000000-0000-4000-8000-000000000002"),
    ]
    cursor.executemany(
        """
        insert into routenest_bus_overlay.bus_stops(
          id, tfl_stop_id, common_name, latitude, longitude, location, retrieved_at
        ) values (
          %s, %s, %s, %s, %s,
          extensions.st_setsrid(extensions.st_makepoint(%s, %s), 4326)
            ::extensions.geography,
          now()
        )
        """,
        [
            (
                stop_ids[0],
                "__verify_stop_a__",
                "Verification Alpha",
                51.5,
                -0.1,
                -0.1,
                51.5,
            ),
            (
                stop_ids[1],
                "__verify_stop_b__",
                "Verification Beta",
                51.51,
                -0.11,
                -0.11,
                51.51,
            ),
        ],
    )
    variant_id = uuid.UUID("f1000000-0000-4000-8000-000000000001")
    geometry = {
        "type": "LineString",
        "coordinates": [[-0.1, 51.5], [-0.11, 51.51]],
    }
    cursor.execute(
        """
        insert into routenest_bus_overlay.bus_route_variants(
          id, bus_route_id, variant_key, direction, origin_stop_name,
          destination_stop_name, service_type, stop_count, geometry,
          geometry_geojson, geometry_source, variant_hash, retrieved_at
        ) values (
          %s, %s, 'regular:inbound:verify', 'inbound',
          'Verification Alpha', 'Verification Beta', 'regular', 2,
          extensions.st_geomfromgeojson(%s), %s, 'tfl', 'verify-hash', now()
        )
        """,
        (variant_id, route_ids[0], json.dumps(geometry), Jsonb(geometry)),
    )
    cursor.executemany(
        """
        insert into routenest_bus_overlay.bus_route_variant_stops(
          id, route_variant_id, bus_stop_id, stop_sequence
        ) values (%s, %s, %s, %s)
        """,
        [
            (
                uuid.UUID("f3000000-0000-4000-8000-000000000001"),
                variant_id,
                stop_ids[0],
                0,
            ),
            (
                uuid.UUID("f3000000-0000-4000-8000-000000000002"),
                variant_id,
                stop_ids[1],
                1,
            ),
        ],
    )

    cursor.execute(
        "select * from public.bus_overlay_search_routes(%s, %s)",
        ("VERIFY356", 25),
    )
    ranked_line_ids = [row[1] for row in cursor.fetchall()]
    cursor.execute(
        "select * from public.bus_overlay_search_routes(%s, %s)",
        ("VERIFY356", 0),
    )
    minimum_limit_count = len(cursor.fetchall())
    cursor.execute("select public.bus_overlay_get_route(%s, true)", (route_ids[0],))
    route_row = cursor.fetchone()
    route_payload = route_row[0] if route_row else None
    variants = route_payload.get("variants", []) if isinstance(route_payload, dict) else []
    first_variant = variants[0] if variants else {}
    stops = first_variant.get("stops", []) if isinstance(first_variant, dict) else []
    geometry_payload = first_variant.get("geometry") if isinstance(first_variant, dict) else None
    cursor.execute(
        "select public.bus_overlay_get_routes(%s)",
        ([route_ids[2], route_ids[0]],),
    )
    uuid_batch_row = cursor.fetchone()
    uuid_batch = uuid_batch_row[0] if uuid_batch_row else []
    cursor.execute(
        "select public.bus_overlay_get_routes_by_line_ids(%s)",
        ([line_ids[1], line_ids[0]],),
    )
    line_batch_row = cursor.fetchone()
    line_batch = line_batch_row[0] if line_batch_row else []

    return {
        "search_ranking": ranked_line_ids[:3] == line_ids,
        "minimum_limit_clamped": minimum_limit_count == 1,
        "ordered_stops": [stop.get("sequence") for stop in stops] == [0, 1],
        "valid_geojson": isinstance(geometry_payload, dict)
        and geometry_payload.get("type") == "LineString",
        "uuid_batch_order": [item["route"]["tflLineId"] for item in uuid_batch]
        == [line_ids[2], line_ids[0]],
        "line_id_batch_order": [item["route"]["tflLineId"] for item in line_batch]
        == [line_ids[1], line_ids[0]],
    }


def verify() -> dict[str, Any]:
    errors: list[str] = []
    with connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            select tablename, rowsecurity
            from pg_catalog.pg_tables
            where schemaname = 'routenest_bus_overlay'
            """
        )
        table_rows = cursor.fetchall()
        tables = {row[0] for row in table_rows}
        rls = {row[0]: row[1] for row in table_rows}
        cursor.execute(
            """
            select pg_catalog.pg_get_userbyid(n.nspowner), current_user
            from pg_catalog.pg_namespace n
            where n.nspname = 'routenest_bus_overlay'
            """
        )
        ownership_row = cursor.fetchone()
        if ownership_row is None:
            raise RuntimeError("Bus-overlay schema ownership query returned no row")
        schema_owner, current_user = ownership_row
        cursor.execute(
            """
            select distinct tableowner
            from pg_catalog.pg_tables
            where schemaname = 'routenest_bus_overlay'
            """
        )
        table_owners = {row[0] for row in cursor.fetchall()}
        cursor.execute(
            """
            select c.relname, a.attname,
                   pg_catalog.format_type(a.atttypid, a.atttypmod)
            from pg_catalog.pg_attribute a
            join pg_catalog.pg_class c on c.oid = a.attrelid
            join pg_catalog.pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'routenest_bus_overlay'
              and (c.relname, a.attname) in (
                ('bus_route_variants', 'geometry'),
                ('bus_stops', 'location')
              )
            """
        )
        spatial_types = {
            f"{table}.{column}": type_name for table, column, type_name in cursor.fetchall()
        }
        cursor.execute(
            "select indexname from pg_catalog.pg_indexes where schemaname='routenest_bus_overlay'"
        )
        indexes = {row[0] for row in cursor.fetchall()}
        cursor.execute(
            """
            select distinct proname
            from pg_catalog.pg_proc p
            join pg_catalog.pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and proname like 'bus_overlay_%'
            """
        )
        functions = {row[0] for row in cursor.fetchall()}
        cursor.execute(
            """
            select
              has_table_privilege('anon', 'routenest_bus_overlay.bus_routes', 'INSERT'),
              has_table_privilege('authenticated', 'routenest_bus_overlay.bus_routes', 'UPDATE'),
              has_function_privilege(
                'anon',
                'public.bus_overlay_search_routes(text, integer)',
                'EXECUTE'
              ),
              has_function_privilege(
                'authenticated',
                'public.bus_overlay_get_routes_by_line_ids(text[])',
                'EXECUTE'
              )
            """
        )
        privilege_row = cursor.fetchone()
        if privilege_row is None:
            raise RuntimeError("Database privilege query returned no row")
        anon_insert, authenticated_update, anon_search, authenticated_batch = privilege_row
        cursor.execute(
            """
            select count(*)
            from routenest_bus_overlay.bus_route_variants
            where not extensions.st_isvalid(geometry)
               or extensions.st_isempty(geometry)
               or extensions.st_srid(geometry) <> 4326
            """
        )
        geometry_row = cursor.fetchone()
        if geometry_row is None:
            raise RuntimeError("Geometry verification query returned no row")
        invalid_geometry = geometry_row[0]
        started = time.perf_counter()
        cursor.execute("select * from public.bus_overlay_search_routes(%s, %s)", ("356", 25))
        search_rows = cursor.fetchall()
        search_ms = round((time.perf_counter() - started) * 1000, 2)
        cursor.execute("select public.bus_overlay_get_sync_status()")
        status_row = cursor.fetchone()
        if status_row is None:
            raise RuntimeError("Sync-status RPC returned no row")
        status = status_row[0]
        cursor.execute(
            """
            select
              (select count(*) from routenest_bus_overlay.bus_routes where is_active),
              (select count(*) from routenest_bus_overlay.bus_routes where not is_active),
              (select count(*) from routenest_bus_overlay.bus_route_variants where is_active),
              (select count(*) from routenest_bus_overlay.bus_route_variants where not is_active),
              (select count(*) from routenest_bus_overlay.bus_stops),
              (select count(*) from routenest_bus_overlay.bus_route_variant_stops),
              (
                select count(*)
                from routenest_bus_overlay.sync_runs
                where status = 'running'
              )
            """
        )
        dataset_row = cursor.fetchone()
        if dataset_row is None:
            raise RuntimeError("Dataset-count verification query returned no row")
        dataset_counts = {
            "active_routes": dataset_row[0],
            "inactive_routes": dataset_row[1],
            "active_variants": dataset_row[2],
            "inactive_variants": dataset_row[3],
            "stops": dataset_row[4],
            "route_stop_rows": dataset_row[5],
            "running_syncs": dataset_row[6],
        }
        rpc_contracts = verify_rpc_contracts(cursor)
        connection.rollback()

    for missing in sorted(REQUIRED_TABLES - tables):
        errors.append(f"Missing table: {missing}")
    for missing in sorted(REQUIRED_INDEXES - indexes):
        errors.append(f"Missing index: {missing}")
    for missing in sorted(REQUIRED_FUNCTIONS - functions):
        errors.append(f"Missing function: {missing}")
    if any(not rls.get(table, False) for table in REQUIRED_TABLES):
        errors.append("RLS is not enabled on every core table")
    if schema_owner != current_user or table_owners != {current_user}:
        errors.append("Schema or table ownership differs from the migration owner")
    if "geometry" not in spatial_types.get("bus_route_variants.geometry", ""):
        errors.append("Route variant geometry does not use a PostGIS geometry type")
    if "geography" not in spatial_types.get("bus_stops.location", ""):
        errors.append("Stop location does not use a PostGIS geography type")
    if anon_insert or authenticated_update:
        errors.append("Browser roles have an unexpected core-table write privilege")
    if not anon_search or not authenticated_batch:
        errors.append("Browser roles are missing required RPC execute privileges")
    if invalid_geometry:
        errors.append(f"Invalid route geometries: {invalid_geometry}")
    if search_ms >= 300:
        errors.append(f"Route search exceeded 300 ms: {search_ms} ms")
    if dataset_counts["running_syncs"]:
        errors.append(
            f"Synchronization runs still marked running: {dataset_counts['running_syncs']}"
        )
    for check_name, passed in rpc_contracts.items():
        if not passed:
            errors.append(f"RPC contract check failed: {check_name}")
    return {
        "verified_at": datetime.now(UTC).isoformat(),
        "passed": not errors,
        "errors": errors,
        "tables": sorted(tables),
        "indexes": sorted(indexes),
        "functions": sorted(functions),
        "browser_write_denied": not anon_insert and not authenticated_update,
        "rpc_execute_granted": bool(anon_search and authenticated_batch),
        "schema_owner": schema_owner,
        "table_owners": sorted(table_owners),
        "spatial_types": spatial_types,
        "invalid_geometry_count": invalid_geometry,
        "route_356_search_results": len(search_rows),
        "route_search_ms": search_ms,
        "sync_status": status,
        "dataset_counts": dataset_counts,
        "rpc_contracts": rpc_contracts,
        "verification_fixtures_rolled_back": True,
    }


def main() -> int:
    report = verify()
    reports = ROOT / "reports"
    reports.mkdir(parents=True, exist_ok=True)
    (reports / "database-verification.json").write_text(
        json.dumps(report, indent=2, default=str) + "\n"
    )
    rpc_checks_passed = sum(report["rpc_contracts"].values())
    rpc_checks_total = len(report["rpc_contracts"])
    (reports / "database-verification.md").write_text(
        "# Database verification\n\n"
        f"- Passed: **{report['passed']}**\n"
        f"- Tables: {len(report['tables'])}\n"
        f"- Public RPC names: {len(report['functions'])}\n"
        f"- Browser writes denied: {report['browser_write_denied']}\n"
        f"- Schema/table ownership verified: {report['schema_owner'] in report['table_owners']}\n"
        f"- Invalid geometries: {report['invalid_geometry_count']}\n"
        f"- Route search time: {report['route_search_ms']} ms\n"
        f"- Route 356 results: {report['route_356_search_results']}\n"
        f"- Active routes: {report['dataset_counts']['active_routes']}\n"
        f"- Active variants: {report['dataset_counts']['active_variants']}\n"
        f"- Stops: {report['dataset_counts']['stops']}\n"
        f"- Ordered route-stop rows: {report['dataset_counts']['route_stop_rows']}\n"
        f"- Sync runs still marked running: {report['dataset_counts']['running_syncs']}\n"
        f"- Transactional RPC checks: {rpc_checks_passed}/{rpc_checks_total}\n"
        f"- Verification fixtures rolled back: {report['verification_fixtures_rolled_back']}\n"
        f"- Errors: {len(report['errors'])}\n"
    )
    if report["passed"]:
        print("Database verification passed.")
        print(f"Route search: {report['route_search_ms']} ms")
        return 0
    print("Database verification failed: " + "; ".join(report["errors"]))
    return 1


if __name__ == "__main__":
    raise SystemExit(main())

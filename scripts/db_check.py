#!/usr/bin/env python3
"""Inspect the shared Supabase project without exposing credentials."""

from __future__ import annotations

import argparse
import json
import os
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from db_common import ROOT, connect, load_project_environment

EXPECTED_TABLES = {
    "schema_migrations",
    "sync_runs",
    "bus_routes",
    "bus_route_variants",
    "bus_stops",
    "bus_route_variant_stops",
}


def inspect_database() -> dict[str, Any]:
    load_project_environment()
    with connect() as connection, connection.cursor() as cursor:
        cursor.execute("select current_database(), current_user, current_setting('server_version')")
        database_row = cursor.fetchone()
        if database_row is None:
            raise RuntimeError("Database identity query returned no row")
        database, user, version = database_row
        cursor.execute(
            """
            select n.nspname, c.relname, c.relkind
            from pg_catalog.pg_class c
            join pg_catalog.pg_namespace n on n.oid = c.relnamespace
            where n.nspname in ('public', 'routenest_bus_overlay')
              and c.relkind in ('r', 'p', 'v', 'm')
            order by n.nspname, c.relname
            """
        )
        objects = [
            {"schema": schema, "name": name, "kind": kind}
            for schema, name, kind in cursor.fetchall()
        ]
        cursor.execute(
            """
            select e.extname, e.extversion, n.nspname
            from pg_catalog.pg_extension e
            join pg_catalog.pg_namespace n on n.oid = e.extnamespace
            where e.extname = 'postgis'
            """
        )
        extension = cursor.fetchone()
        cursor.execute(
            """
            select proname
            from pg_catalog.pg_proc p
            join pg_catalog.pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and proname like 'bus_overlay_%'
            order by proname
            """
        )
        functions = [row[0] for row in cursor.fetchall()]
    schema_tables = {item["name"] for item in objects if item["schema"] == "routenest_bus_overlay"}
    unexpected = schema_tables - EXPECTED_TABLES
    return {
        "captured_at": datetime.now(UTC).isoformat(),
        "expected_project_ref": os.environ.get("SUPABASE_PROJECT_REF"),
        "database": database,
        "database_user": user,
        "server_version": version,
        "postgis": ({"version": extension[1], "schema": extension[2]} if extension else None),
        "objects": objects,
        "bus_overlay_functions": functions,
        "unexpected_bus_overlay_tables": sorted(unexpected),
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--snapshot", type=Path)
    args = parser.parse_args()
    report = inspect_database()
    if report["unexpected_bus_overlay_tables"]:
        print("Database check stopped: the target schema contains unexpected tables.")
        print("Unexpected names: " + ", ".join(report["unexpected_bus_overlay_tables"]))
        return 3
    postgis = report["postgis"]
    if postgis and postgis["schema"] != "extensions":
        print("Database check stopped: PostGIS uses an unexpected schema.")
        return 3
    if args.snapshot:
        path = args.snapshot if args.snapshot.is_absolute() else ROOT / args.snapshot
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(report, indent=2, default=str) + "\n")
        print(f"Schema snapshot written: {path.relative_to(ROOT)}")
    print("Database connection verified.")
    print(f"Database: {report['database']}")
    print(f"Server: PostgreSQL {report['server_version']}")
    print(f"PostGIS: {postgis['version'] if postgis else 'not enabled yet'}")
    object_count = len(
        [item for item in report["objects"] if item["schema"] == "routenest_bus_overlay"]
    )
    print(f"Bus-overlay objects: {object_count}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

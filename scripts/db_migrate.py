#!/usr/bin/env python3
"""Apply immutable bus-overlay SQL migrations in one advisory-locked transaction."""

from __future__ import annotations

import hashlib
from pathlib import Path

from db_common import ROOT, connect

MIGRATIONS = ROOT / "supabase/migrations"
LOCK_KEY = 1_946_771_356


def checksum(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def applied_migrations(connection: object) -> dict[str, str]:
    with connection.cursor() as cursor:  # type: ignore[attr-defined]
        cursor.execute("select to_regclass('routenest_bus_overlay.schema_migrations')")
        if cursor.fetchone()[0] is None:
            return {}
        cursor.execute("select version, checksum from routenest_bus_overlay.schema_migrations")
        return dict(cursor.fetchall())


def main() -> int:
    paths = sorted(MIGRATIONS.glob("*.sql"))
    if not paths:
        print("No migrations found.")
        return 2
    with connect() as connection, connection.transaction():
        with connection.cursor() as cursor:
            cursor.execute("select pg_advisory_xact_lock(%s)", (LOCK_KEY,))
        applied = applied_migrations(connection)
        for path in paths:
            version = path.stem
            digest = checksum(path)
            if version in applied:
                if applied[version] != digest:
                    raise RuntimeError(f"Applied migration checksum drift: {version}")
                print(f"Already applied: {version}")
                continue
            with connection.cursor() as cursor:
                cursor.execute(path.read_text())
                cursor.execute(
                    """
                    insert into routenest_bus_overlay.schema_migrations(version, checksum)
                    values (%s, %s)
                    """,
                    (version, digest),
                )
            print(f"Applied: {version}")
    print("Migration transaction committed successfully.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

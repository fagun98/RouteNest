from __future__ import annotations

from pathlib import Path

from validate_migrations import validate

ROOT = Path(__file__).resolve().parents[2]


def test_migrations_are_namespaced_and_additive() -> None:
    paths = sorted((ROOT / "supabase/migrations").glob("*.sql"))
    assert validate(paths) == []


def test_schema_defines_required_tables_indexes_rls_and_bounded_rpcs() -> None:
    sql = "\n".join(
        path.read_text().lower() for path in sorted((ROOT / "supabase/migrations").glob("*.sql"))
    )
    for table in (
        "sync_runs",
        "bus_routes",
        "bus_route_variants",
        "bus_stops",
        "bus_route_variant_stops",
    ):
        assert f"routenest_bus_overlay.{table}" in sql
    for function in (
        "bus_overlay_search_routes",
        "bus_overlay_get_route",
        "bus_overlay_get_routes",
        "bus_overlay_get_routes_by_line_ids",
        "bus_overlay_get_sync_status",
    ):
        assert f"public.{function}" in sql
    assert "using gist (geometry)" in sql
    assert "using gist (location)" in sql
    assert "enable row level security" in sql
    assert "at most 10 route ids" in sql
    assert "on conflict (tfl_line_id)" not in sql  # Synchronization SQL stays in server tooling.

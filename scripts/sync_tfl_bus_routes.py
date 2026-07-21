#!/usr/bin/env python3
"""Synchronize one or all London bus routes from TfL into Supabase."""

from __future__ import annotations

import argparse
import json
import sys
from datetime import UTC, datetime
from typing import Any

from db_common import ROOT
from tfl_sync import (
    BusOverlayRepository,
    NormalizationError,
    SyncCounters,
    SyncSettings,
    TflClient,
    TflConfigurationError,
    TflResponseError,
    counters_dict,
    normalize_route,
    public_route_summary,
    stable_hash,
    stable_uuid,
)

STATE_PATH = ROOT / "data/runtime/tfl-sync-state.json"


def load_resume_state() -> dict[str, Any]:
    if not STATE_PATH.exists():
        return {"completed_line_ids": []}
    try:
        state = json.loads(STATE_PATH.read_text())
        return state if isinstance(state, dict) else {"completed_line_ids": []}
    except (OSError, ValueError):
        return {"completed_line_ids": []}


def write_resume_state(completed: set[str], inventory_hash: str) -> None:
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    STATE_PATH.write_text(
        json.dumps(
            {
                "updated_at": datetime.now(UTC).isoformat(),
                "inventory_hash": inventory_hash,
                "completed_line_ids": sorted(completed),
            },
            indent=2,
        )
        + "\n"
    )


def write_report(report: dict[str, Any]) -> None:
    reports = ROOT / "reports"
    reports.mkdir(parents=True, exist_ok=True)
    json_path = reports / "tfl-sync-report.json"
    md_path = reports / "tfl-sync-report.md"
    json_path.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n")
    counts = report["counts"]
    md_path.write_text(
        "# TfL synchronization report\n\n"
        f"- Status: `{report['status']}`\n"
        f"- Completed: `{report['completed_at']}`\n"
        f"- Routes seen: {counts['routes_seen']}\n"
        f"- Variants seen: {counts['variants_seen']}\n"
        f"- Stops processed: {counts['stops_seen']}\n"
        f"- Route-stop rows: {counts['route_stop_rows_seen']}\n"
        f"- Requests made: {counts['requests_made']}\n"
        f"- Errors: {len(report['errors'])}\n\n"
        "Data provided by Transport for London.\n"
    )
    json_relative = json_path.relative_to(ROOT)
    markdown_relative = md_path.relative_to(ROOT)
    print(f"Synchronization reports written: {json_relative}, {markdown_relative}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument("--route")
    target.add_argument("--all", action="store_true")
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--force-refresh", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    try:
        settings = SyncSettings.from_environment()
    except (TflConfigurationError, ValueError) as error:
        report = {
            "status": "failed",
            "completed_at": datetime.now(UTC).isoformat(),
            "provider": "tfl",
            "attribution": "Data provided by Transport for London",
            "live_api_used": False,
            "counts": counters_dict(SyncCounters()),
            "routes": [],
            "warnings": ["No TfL request or database mutation was made."],
            "errors": [f"TflConfigurationError: {error}"],
        }
        write_report(report)
        print(f"Synchronization configuration failed: {error}")
        return 2
    counters = SyncCounters()
    errors: list[str] = []
    warnings: list[str] = []
    summaries: list[dict[str, Any]] = []
    repository = None if args.dry_run else BusOverlayRepository()
    run_id = None
    if repository:
        run_id = repository.create_sync_run(
            "all" if args.all else "route",
            {"requested_route": args.route, "resume": args.resume},
        )
    completed_ids: set[str] = set()
    active_route_ids = []
    status = "completed"
    with TflClient(settings) as client:
        try:
            inventory = client.inventory(force_refresh=args.force_refresh)
            if args.route:
                requested = args.route.strip().lower()
                inventory = [
                    item for item in inventory if str(item.get("id", "")).lower() == requested
                ]
                if not inventory:
                    raise NormalizationError(f"Route not found: {args.route}")
            inventory_ids = sorted(str(item.get("id")) for item in inventory)
            inventory_hash = stable_hash(inventory_ids)
            state = load_resume_state() if args.resume else {"completed_line_ids": []}
            completed_ids = (
                {
                    str(value)
                    for value in state.get("completed_line_ids", [])
                    if isinstance(value, str)
                }
                if state.get("inventory_hash") == inventory_hash
                else set()
            )
            active_route_ids = [stable_uuid("route", line_id.lower()) for line_id in inventory_ids]
            for line in inventory:
                line_id = str(line.get("id") or "")
                if args.resume and line_id in completed_ids:
                    continue
                try:
                    metadata, payloads = client.route_payloads(
                        line, force_refresh=args.force_refresh
                    )
                    route = normalize_route(metadata, payloads)
                    summaries.append(public_route_summary(route))
                    if repository and run_id:
                        repository.upsert_route(route, run_id, counters)
                    else:
                        counters.routes_seen += 1
                        counters.variants_seen += len(route.variants)
                        counters.stops_seen += sum(len(variant.stops) for variant in route.variants)
                        counters.route_stop_rows_seen += sum(
                            len(variant.stops) for variant in route.variants
                        )
                    completed_ids.add(line_id)
                    if args.all:
                        write_resume_state(completed_ids, inventory_hash)
                    print(
                        f"Synchronized route {route.route_number}: {len(route.variants)} variants"
                    )
                except (NormalizationError, TflResponseError) as error:
                    safe_error = f"{line_id}: {type(error).__name__}: {error}"
                    errors.append(safe_error)
                    status = "partial"
                    print(f"Route synchronization failed safely: {safe_error}")
            if args.all and not errors and completed_ids.issuperset(inventory_ids) and repository:
                repository.mark_routes_inactive_except(active_route_ids)
            if args.all and not errors:
                write_resume_state(completed_ids, inventory_hash)
        except (NormalizationError, TflResponseError) as error:
            errors.append(f"{type(error).__name__}: {error}")
            status = "failed"
        counters.requests_made = client.requests_made
    if args.dry_run:
        status = "dry_run" if not errors else "failed"
        warnings.append("Dry run: no database changes were made.")
    if repository and run_id:
        repository.finish_sync_run(
            run_id,
            status,
            counters,
            warnings=warnings,
            errors=errors,
            metadata={"route_summaries": summaries},
        )
    report = {
        "status": status,
        "completed_at": datetime.now(UTC).isoformat(),
        "provider": "tfl",
        "attribution": "Data provided by Transport for London",
        "live_api_used": counters.requests_made > 0,
        "counts": counters_dict(counters),
        "routes": summaries,
        "warnings": warnings,
        "errors": errors,
    }
    write_report(report)
    return 0 if status in {"completed", "dry_run"} else 1


if __name__ == "__main__":
    sys.exit(main())

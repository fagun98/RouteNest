#!/usr/bin/env python3
"""Validate that bus-overlay migrations stay additive and namespaced."""

from __future__ import annotations

import re
from pathlib import Path

from db_common import ROOT

MIGRATIONS = ROOT / "supabase/migrations"
FORBIDDEN = (
    re.compile(r"\bdrop\s+(?:schema|table)\b", re.IGNORECASE),
    re.compile(r"\btruncate\b", re.IGNORECASE),
    re.compile(r"\balter\s+schema\s+(?!routenest_bus_overlay\b)", re.IGNORECASE),
)


def validate(paths: list[Path]) -> list[str]:
    errors: list[str] = []
    expected_names = sorted(path.name for path in paths)
    if expected_names != [path.name for path in paths]:
        errors.append("Migration filenames are not in lexical order")
    for path in paths:
        if not re.fullmatch(r"\d{4}_[a-z0-9_]+\.sql", path.name):
            errors.append(f"Invalid migration filename: {path.name}")
        content = path.read_text()
        for pattern in FORBIDDEN:
            if pattern.search(content):
                errors.append(f"Forbidden destructive SQL in {path.name}: {pattern.pattern}")
        if "routenest_bus_overlay" not in content and "bus_overlay_" not in content:
            errors.append(f"Migration is not bus-overlay namespaced: {path.name}")
    return errors


def main() -> int:
    paths = sorted(MIGRATIONS.glob("*.sql"))
    if not paths:
        print("Migration validation failed: no SQL migrations found")
        return 2
    errors = validate(paths)
    if errors:
        print("Migration validation failed:")
        for error in errors:
            print(f"- {error}")
        return 1
    print(f"Migration validation passed ({len(paths)} immutable files).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

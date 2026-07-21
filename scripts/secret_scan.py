#!/usr/bin/env python3
"""Fail if configured secrets or obvious key patterns occur in tracked inputs."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[1]
SKIP_PARTS = {
    ".git",
    ".next",
    ".venv",
    "node_modules",
    "data",
    "dist",
    "coverage",
    "playwright-report",
    "test-results",
}
SKIP_NAMES = {".env", ".env.local"}
SECRET_NAMES = (
    "TFL_PRIMARY_KEY",
    "TFL_SECONDARY_KEY",
    "TFL_APP_KEY",
    "SUPABASE_SECRET_KEY",
    "SUPABASE_DB_PASSWORD",
    "SUPABASE_DATABASE_URL",
    "DATABASE_URL",
)


def configured_needles() -> list[bytes]:
    file_values = dotenv_values(ROOT / ".env") if (ROOT / ".env").exists() else {}
    values = {**file_values, **os.environ}
    return [
        str(values[name]).encode()
        for name in SECRET_NAMES
        if values.get(name) and len(str(values[name])) >= 8
    ]


def main() -> int:
    needles = configured_needles()
    leaks: list[str] = []
    forbidden = (("sb" + "_secret_").encode(),)
    for path in ROOT.rglob("*"):
        if not path.is_file() or any(part in SKIP_PARTS for part in path.parts):
            continue
        if path.name in SKIP_NAMES or path.suffix.lower() in {".png", ".jpg", ".woff2"}:
            continue
        try:
            content = path.read_bytes()
        except OSError:
            continue
        if any(marker in content for marker in forbidden) or any(
            needle in content for needle in needles
        ):
            leaks.append(str(path.relative_to(ROOT)))
    if leaks:
        print("Secret scan failed; sensitive material found in:")
        for leak in leaks:
            print(f"- {leak}")
        return 1
    print("Secret scan passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
"""Remove only generated RouteNest extension build and package outputs."""

from __future__ import annotations

import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "apps" / "chrome-extension" / "dist"
ARTIFACTS = ROOT / "artifacts"


def main() -> int:
    if DIST.is_dir():
        shutil.rmtree(DIST)
    if ARTIFACTS.is_dir():
        for artifact in ARTIFACTS.glob("routenest-bus-overlay-chrome-0.2.0.*"):
            if artifact.is_file():
                artifact.unlink()
    print("Removed generated RouteNest extension outputs.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

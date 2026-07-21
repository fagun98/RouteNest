#!/usr/bin/env python3
"""Create a deterministic local-only RouteNest Chrome extension package."""

from __future__ import annotations

import hashlib
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "apps" / "chrome-extension" / "dist" / "chrome-mv3"
ARTIFACTS = ROOT / "artifacts"
VERSION = "0.2.0"
ARCHIVE = ARTIFACTS / f"routenest-bus-overlay-chrome-{VERSION}.zip"
CHECKSUM = ARTIFACTS / f"routenest-bus-overlay-chrome-{VERSION}.sha256"
FIXED_TIME = (2026, 7, 21, 0, 0, 0)


def main() -> int:
    if not (DIST / "manifest.json").is_file():
        raise SystemExit("Build the extension before packaging it.")
    ARTIFACTS.mkdir(exist_ok=True)
    files = sorted(path for path in DIST.rglob("*") if path.is_file())
    with zipfile.ZipFile(
        ARCHIVE, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9
    ) as package:
        for source in files:
            relative = source.relative_to(DIST).as_posix()
            info = zipfile.ZipInfo(relative, FIXED_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            package.writestr(info, source.read_bytes(), compresslevel=9)
    digest = hashlib.sha256(ARCHIVE.read_bytes()).hexdigest()
    CHECKSUM.write_text(f"{digest}  {ARCHIVE.name}\n", encoding="utf-8")
    print(f"Created {ARCHIVE.relative_to(ROOT)}")
    print(f"Created {CHECKSUM.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

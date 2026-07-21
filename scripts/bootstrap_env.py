#!/usr/bin/env python3
"""Create owner-only RouteNest environment files without printing credentials."""

from __future__ import annotations

import argparse
import os
from collections.abc import Mapping
from pathlib import Path
from urllib.parse import quote, urlparse

from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[1]
SUPABASE_REQUIRED = (
    "SUPABASE_URL",
    "SUPABASE_PROJECT_REF",
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SECRET_KEY",
    "SUPABASE_DB_PASSWORD",
)
TFL_REQUIRED = ("TFL_PRIMARY_KEY", "TFL_SECONDARY_KEY")


class BootstrapError(ValueError):
    """Raised when safe environment generation cannot continue."""


def _clean(values: Mapping[str, object]) -> dict[str, str]:
    return {
        key: str(value).strip()
        for key, value in values.items()
        if value is not None and str(value).strip()
    }


def locate_old_project(environment: Mapping[str, str], root: Path = ROOT) -> Path | None:
    configured = environment.get("OLD_PROJECT_PATH", "").strip()
    candidates = [Path(configured).expanduser()] if configured else []
    candidates.extend(
        [
            root.parent / "Project-Apartment Search App",
            root.parent / "routenest",
            root.parent / "RouteNest-old",
        ]
    )
    for candidate in candidates:
        if candidate.is_dir() and (candidate / ".env").is_file():
            return candidate.resolve()
    return None


def _validate_project(values: Mapping[str, str]) -> None:
    parsed = urlparse(values["SUPABASE_URL"])
    expected_host = f"{values['SUPABASE_PROJECT_REF']}.supabase.co"
    if parsed.scheme != "https" or parsed.hostname != expected_host:
        raise BootstrapError("SUPABASE_URL does not match SUPABASE_PROJECT_REF")


def _database_urls(project_ref: str, password: str) -> tuple[str, str]:
    encoded = quote(password, safe="")
    direct = f"postgresql://postgres:{encoded}@db.{project_ref}.supabase.co:5432/postgres"
    return direct, direct.replace("postgresql://", "postgresql+psycopg://", 1)


def _validate_database_url(url: str, project_ref: str) -> None:
    parsed = urlparse(url)
    direct_host = f"db.{project_ref}.supabase.co"
    pooler_ok = bool(
        parsed.hostname
        and parsed.hostname.endswith(".pooler.supabase.com")
        and parsed.username == f"postgres.{project_ref}"
    )
    if parsed.scheme not in {"postgres", "postgresql", "postgresql+psycopg"}:
        raise BootstrapError("SUPABASE_DATABASE_URL must use a PostgreSQL scheme")
    if parsed.hostname != direct_host and not pooler_ok:
        raise BootstrapError("Database URL is not scoped to SUPABASE_PROJECT_REF")


def resolve_values(
    environment: Mapping[str, str],
    current: Mapping[str, str],
    old: Mapping[str, str],
    *,
    allow_missing: bool = False,
) -> tuple[dict[str, str], list[str]]:
    values = {**old, **current, **environment}
    missing_supabase = [name for name in SUPABASE_REQUIRED if not values.get(name)]
    if missing_supabase and not allow_missing:
        raise BootstrapError("Missing required variables: " + ", ".join(missing_supabase))
    if not missing_supabase:
        _validate_project(values)
        supplied_url = values.get("SUPABASE_DATABASE_URL", "").strip()
        if supplied_url:
            _validate_database_url(supplied_url, values["SUPABASE_PROJECT_REF"])
            values["SUPABASE_DATABASE_URL"] = supplied_url.replace(
                "postgresql+psycopg://", "postgresql://", 1
            )
            values["DATABASE_URL"] = supplied_url.replace(
                "postgresql://", "postgresql+psycopg://", 1
            )
        else:
            tool_url, app_url = _database_urls(
                values["SUPABASE_PROJECT_REF"], values["SUPABASE_DB_PASSWORD"]
            )
            values["SUPABASE_DATABASE_URL"] = tool_url
            values["DATABASE_URL"] = app_url
        values["NEXT_PUBLIC_SUPABASE_URL"] = values["SUPABASE_URL"]
        values["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"] = values["SUPABASE_PUBLISHABLE_KEY"]

    # TfL secrets must come from the new project or process environment, never the old project.
    tfl_values = {**current, **environment}
    for name in TFL_REQUIRED:
        if tfl_values.get(name):
            values[name] = tfl_values[name]
        else:
            values.pop(name, None)
    if values.get("TFL_PRIMARY_KEY"):
        values["TFL_APP_KEY"] = values["TFL_PRIMARY_KEY"]
    else:
        values.pop("TFL_APP_KEY", None)

    values.setdefault("TFL_BASE_URL", "https://api.tfl.gov.uk")
    values.setdefault("TFL_REQUESTS_PER_MINUTE", "40")
    values.setdefault("TFL_CACHE_TTL_SECONDS", "86400")
    values.setdefault("NEXT_PUBLIC_MAP_STYLE_URL", "https://tiles.openfreemap.org/styles/liberty")
    values.setdefault("NEXT_PUBLIC_ROUTE_DATA_SOURCE", "supabase")
    missing = missing_supabase + [name for name in TFL_REQUIRED if not values.get(name)]
    return values, missing


def _serialize(values: Mapping[str, str], names: list[str]) -> str:
    lines = []
    for name in names:
        value = values.get(name)
        if value is None:
            continue
        if "\n" in value or "\r" in value:
            raise BootstrapError(f"{name} contains an unsupported newline")
        lines.append(f"{name}={value}\n")
    return "".join(lines)


def write_files(values: Mapping[str, str], root: Path = ROOT) -> list[Path]:
    backend_order = [
        *TFL_REQUIRED,
        "TFL_APP_KEY",
        "TFL_BASE_URL",
        "TFL_REQUESTS_PER_MINUTE",
        "TFL_CACHE_TTL_SECONDS",
        *SUPABASE_REQUIRED,
        "SUPABASE_DATABASE_URL",
        "DATABASE_URL",
        "NEXT_PUBLIC_SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
        "NEXT_PUBLIC_MAP_STYLE_URL",
        "NEXT_PUBLIC_ROUTE_DATA_SOURCE",
    ]
    public_order = [
        "NEXT_PUBLIC_SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
        "NEXT_PUBLIC_MAP_STYLE_URL",
        "NEXT_PUBLIC_ROUTE_DATA_SOURCE",
    ]
    targets = {
        root / ".env": _serialize(values, backend_order),
        root / "apps/web/.env.local": _serialize(values, public_order),
    }
    written = []
    for path, content in targets.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content)
        path.chmod(0o600)
        written.append(path)
    return written


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--allow-missing", action="store_true")
    parser.add_argument("--root", type=Path, default=ROOT)
    args = parser.parse_args()
    root = args.root.resolve()
    current = _clean(dotenv_values(root / ".env")) if (root / ".env").exists() else {}
    old_project = locate_old_project(os.environ, root)
    old = _clean(dotenv_values(old_project / ".env")) if old_project else {}
    try:
        values, missing = resolve_values(os.environ, current, old, allow_missing=args.allow_missing)
        written = write_files(values, root)
    except BootstrapError as error:
        print(f"Environment bootstrap failed: {error}")
        return 2
    print("Environment bootstrap complete. Wrote ignored owner-only files:")
    for path in written:
        print(f"- {path.relative_to(root)}")
    if missing:
        print("Missing variables for database/live synchronization: " + ", ".join(missing))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

"""Shared safe PostgreSQL helpers for RouteNest bus-overlay operations."""

from __future__ import annotations

import os
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any
from urllib.parse import urlparse, urlunparse

import psycopg
from dotenv import load_dotenv
from psycopg import Connection

ROOT = Path(__file__).resolve().parents[1]


class DatabaseConfigurationError(ValueError):
    """Raised when the configured database cannot safely be identified."""


def load_project_environment() -> None:
    load_dotenv(ROOT / ".env", override=False)


def tool_database_url() -> str:
    load_project_environment()
    url = os.environ.get("SUPABASE_DATABASE_URL", "")
    project_ref = os.environ.get("SUPABASE_PROJECT_REF", "")
    if not url or not project_ref:
        raise DatabaseConfigurationError(
            "Missing required variables: SUPABASE_DATABASE_URL, SUPABASE_PROJECT_REF"
        )
    parsed = urlparse(url)
    expected_host = f"db.{project_ref}.supabase.co"
    pooler_ok = bool(
        parsed.hostname
        and parsed.hostname.endswith(".pooler.supabase.com")
        and parsed.username == f"postgres.{project_ref}"
    )
    if parsed.hostname != expected_host and not pooler_ok:
        raise DatabaseConfigurationError(
            "Database hostname or pooler username does not match SUPABASE_PROJECT_REF"
        )
    scheme = (
        "postgresql"
        if parsed.scheme in {"postgresql", "postgres", "postgresql+psycopg"}
        else parsed.scheme
    )
    return urlunparse(parsed._replace(scheme=scheme))


@contextmanager
def connect(*, autocommit: bool = False, timeout: int = 15) -> Iterator[Connection[Any]]:
    with psycopg.connect(
        tool_database_url(),
        autocommit=autocommit,
        connect_timeout=timeout,
        sslmode="require",
        application_name="RouteNest bus overlay tooling",
    ) as connection:
        yield connection

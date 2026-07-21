from __future__ import annotations

from pathlib import Path
from urllib.parse import unquote, urlparse

import pytest
from bootstrap_env import BootstrapError, locate_old_project, resolve_values, write_files

SUPABASE = {
    "SUPABASE_URL": "https://example-ref.supabase.co",
    "SUPABASE_PROJECT_REF": "example-ref",
    "SUPABASE_PUBLISHABLE_KEY": "publishable-test-value",
    "SUPABASE_SECRET_KEY": "secret-test-value",
    "SUPABASE_DB_PASSWORD": "safe@test:/?#[]",
}


def test_resolves_supabase_from_old_project_but_not_old_tfl_key() -> None:
    values, missing = resolve_values(
        {},
        {},
        {**SUPABASE, "TFL_APP_KEY": "must-not-be-copied"},
    )
    assert values["SUPABASE_PROJECT_REF"] == "example-ref"
    assert "TFL_APP_KEY" not in values
    assert missing == ["TFL_PRIMARY_KEY", "TFL_SECONDARY_KEY"]
    assert (
        unquote(urlparse(values["SUPABASE_DATABASE_URL"]).password or "")
        == SUPABASE["SUPABASE_DB_PASSWORD"]
    )


def test_current_tfl_keys_win_and_app_key_resolves_to_primary() -> None:
    values, missing = resolve_values(
        {},
        {"TFL_PRIMARY_KEY": "new-primary", "TFL_SECONDARY_KEY": "new-secondary"},
        SUPABASE,
    )
    assert values["TFL_APP_KEY"] == "new-primary"
    assert missing == []


def test_wrong_project_url_fails_safely() -> None:
    with pytest.raises(BootstrapError, match="does not match"):
        resolve_values({}, {}, {**SUPABASE, "SUPABASE_URL": "https://other.supabase.co"})


def test_public_file_contains_only_browser_safe_values(tmp_path: Path) -> None:
    values, _ = resolve_values(
        {},
        {"TFL_PRIMARY_KEY": "new-primary", "TFL_SECONDARY_KEY": "new-secondary"},
        SUPABASE,
    )
    paths = write_files(values, tmp_path)
    public = (tmp_path / "apps/web/.env.local").read_text()
    assert "TFL_" not in public
    assert "SUPABASE_SECRET_KEY" not in public
    assert "SUPABASE_DB_PASSWORD" not in public
    assert "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" in public
    assert all(path.stat().st_mode & 0o777 == 0o600 for path in paths)


def test_locates_known_sibling(tmp_path: Path) -> None:
    root = tmp_path / "RouteNest"
    old = tmp_path / "Project-Apartment Search App"
    root.mkdir()
    old.mkdir()
    (old / ".env").write_text("SUPABASE_URL=https://example.invalid\n")
    assert locate_old_project({}, root) == old.resolve()

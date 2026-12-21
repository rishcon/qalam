import os
import sqlite3
import subprocess
import sys
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "vercel_build.py"


def run(env: dict[str, str]) -> subprocess.CompletedProcess[str]:
    base = {k: v for k, v in os.environ.items() if not k.startswith(("QALAM_", "DATABASE_URL"))}
    base.pop("VERCEL_ENV", None)
    return subprocess.run(  # noqa: S603
        [sys.executable, str(SCRIPT)], env={**base, **env}, capture_output=True, text=True, timeout=120
    )


def test_preview_build_skips_migrations():
    result = run({"VERCEL_ENV": "preview"})
    assert result.returncode == 0
    assert "skipping migrations" in result.stdout


def test_production_build_without_database_fails():
    result = run({"VERCEL_ENV": "production"})
    assert result.returncode == 1
    assert "refusing to deploy" in result.stderr


def test_production_build_applies_migrations(tmp_path):
    db = tmp_path / "prod.db"
    result = run(
        {"VERCEL_ENV": "production", "DATABASE_URL_UNPOOLED": f"sqlite+aiosqlite:///{db.as_posix()}"}
    )
    assert result.returncode == 0, result.stderr
    tables = {r[0] for r in sqlite3.connect(db).execute("select name from sqlite_master where type='table'")}
    assert {"users", "entities", "documents", "alembic_version"} <= tables

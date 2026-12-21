"""Vercel build hook for the `api` service (see [tool.vercel.scripts] in pyproject.toml).

Applies database migrations for production deployments only. Database credentials are
sensitive Vercel variables that are available at build time but never leave Vercel.
If the migration fails the build fails, so the previous deployment stays live; Postgres
runs the DDL in a transaction, so a failed migration leaves the schema unchanged.
"""

import os
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]


def main() -> int:
    target = os.environ.get("VERCEL_ENV")
    if target != "production":
        print(f"qalam: skipping migrations for VERCEL_ENV={target!r}")
        return 0
    if not (os.environ.get("DATABASE_URL_UNPOOLED") or os.environ.get("DATABASE_URL")):
        print("qalam: no database URL in a production build; refusing to deploy", file=sys.stderr)
        return 1
    print("qalam: applying migrations (alembic upgrade head)")
    return subprocess.call([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=BACKEND)  # noqa: S603


if __name__ == "__main__":
    raise SystemExit(main())

"""Starts a throwaway backend for Playwright e2e tests.

Fresh SQLite database, known owner credentials, plain-http cookies.
Never use for anything but local testing.
"""

import os
import shutil
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
DATA = BACKEND / "data" / "e2e"

E2E_USERNAME = "author"
E2E_PASSWORD = "e2e-test-password"  # noqa: S105 - test-only credential


def main() -> None:
    shutil.rmtree(DATA, ignore_errors=True)
    DATA.mkdir(parents=True)
    env = {
        **os.environ,
        "QALAM_ENVIRONMENT": "test",
        "QALAM_DATABASE_URL": f"sqlite+aiosqlite:///{(DATA / 'e2e.db').as_posix()}",
        "QALAM_UPLOAD_DIR": str(DATA / "uploads"),
        "QALAM_COOKIE_SECURE": "false",
        "QALAM_OWNER_PASSWORD": E2E_PASSWORD,
        "QALAM_LOG_LEVEL": "WARNING",
    }
    run = lambda *args: subprocess.run([sys.executable, *args], cwd=BACKEND, env=env, check=True)  # noqa: E731,S603
    run("-m", "alembic", "upgrade", "head")
    run("-m", "app.cli", "create-owner", "--username", E2E_USERNAME)
    port = os.environ.get("QALAM_E2E_PORT", "8000")
    # A child process (not exec): on Windows exec spawns a detached process that
    # the test runner could not stop.
    server = subprocess.Popen(  # noqa: S603
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", port],
        cwd=BACKEND,
        env=env,
    )
    try:
        sys.exit(server.wait())
    except KeyboardInterrupt:
        server.terminate()
        server.wait(timeout=10)


if __name__ == "__main__":
    main()

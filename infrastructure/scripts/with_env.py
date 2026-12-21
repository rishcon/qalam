"""Runs `python <args>` with variables loaded from a dotenv file (e.g. .env.local from `vercel env pull`).

Usage (from backend/): python ../infrastructure/scripts/with_env.py ../.env.local -m alembic upgrade head
Values are passed only to the child process and never printed.
"""

import os
import subprocess
import sys
from pathlib import Path


def load(path: Path) -> dict[str, str]:
    env: dict[str, str] = {}
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip().removeprefix("export ").strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        env[key] = value
    return env


def main() -> None:
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    env = {**os.environ, **load(Path(sys.argv[1]))}
    sys.exit(subprocess.call([sys.executable, *sys.argv[2:]], env=env))  # noqa: S603


if __name__ == "__main__":
    main()

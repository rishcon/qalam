"""Vercel entrypoint: exposes the FastAPI app from backend/ as one Vercel Function.

The frontend is built into ./public (see vercel.json) and served by the CDN;
every /api/* request reaches this app.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "backend"))

from app.main import app  # noqa: E402

__all__ = ["app"]

import os
import subprocess
import sys
from pathlib import Path

import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.security import verify_password
from app.db.session import get_sessionmaker, set_engine
from app.models import User

BACKEND = Path(__file__).resolve().parents[1]


def test_alembic_upgrade_and_downgrade(tmp_path):
    env = {**os.environ, "QALAM_DATABASE_URL": f"sqlite+aiosqlite:///{tmp_path / 'm.db'}"}
    for args in (["upgrade", "head"], ["downgrade", "base"], ["upgrade", "head"], ["check"]):
        result = subprocess.run(  # noqa: S603
            [sys.executable, "-m", "alembic", *args], cwd=BACKEND, env=env, capture_output=True, text=True
        )
        assert result.returncode == 0, result.stderr


async def test_cli_create_owner_only_once(tmp_path, monkeypatch):
    from app import cli
    from app.db.base import Base

    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'cli.db'}")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    set_engine(engine)
    monkeypatch.setenv("QALAM_OWNER_PASSWORD", "a strong owner password")
    await cli.create_owner("Writer")
    async with get_sessionmaker()() as db:
        user = await db.scalar(select(User))
        assert user.username == "writer"
        assert verify_password(user.password_hash, "a strong owner password")
    with pytest.raises(SystemExit):
        await cli.create_owner("other")
    async with get_sessionmaker()() as db:
        assert await db.scalar(select(func.count()).select_from(User)) == 1
    await engine.dispose()


async def test_cli_rejects_weak_password(tmp_path, monkeypatch):
    from app import cli
    from app.db.base import Base

    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'cli2.db'}")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    set_engine(engine)
    monkeypatch.setenv("QALAM_OWNER_PASSWORD", "123")
    with pytest.raises(SystemExit):
        await cli.create_owner("writer")
    await engine.dispose()

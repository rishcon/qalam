import io
from collections.abc import AsyncIterator
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from PIL import Image
from sqlalchemy.ext.asyncio import create_async_engine

import app.models  # noqa: F401
from app.core.config import Settings, get_settings
from app.core.security import hash_password
from app.db.base import Base
from app.db.session import get_sessionmaker, set_engine
from app.main import create_app
from app.models import User

OWNER = "author"
PASSWORD = "correct horse battery"
CLIENT_HEADERS = {"X-Qalam-Client": "web"}


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(
        environment="test",
        database_url=f"sqlite+aiosqlite:///{tmp_path / 'test.db'}",
        upload_dir=tmp_path / "uploads",
        cookie_secure=True,
    )


@pytest.fixture
async def app(settings: Settings):
    engine = create_async_engine(settings.database_url)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    set_engine(engine)
    async with get_sessionmaker()() as db:
        db.add(User(username=OWNER, password_hash=hash_password(PASSWORD)))
        await db.commit()
    application = create_app()
    application.dependency_overrides[get_settings] = lambda: settings
    yield application
    await engine.dispose()


@pytest.fixture
async def client(app) -> AsyncIterator[AsyncClient]:
    # https base URL so that Secure cookies are sent back.
    async with AsyncClient(transport=ASGITransport(app=app), base_url="https://test") as c:
        yield c


async def login(client: AsyncClient, password: str = PASSWORD, device: str = "test"):
    return await client.post(
        "/api/auth/login",
        json={"username": OWNER, "password": password, "device_name": device},
        headers=CLIENT_HEADERS,
    )


@pytest.fixture
async def authed(client: AsyncClient) -> AsyncClient:
    res = await login(client)
    assert res.status_code == 200, res.text
    return client


def png_bytes(size: tuple[int, int] = (8, 6)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, (200, 120, 40)).save(buf, format="PNG")
    return buf.getvalue()

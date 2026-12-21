import os
import uuid
from collections.abc import AsyncIterator
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import get_settings

_engine: AsyncEngine | None = None
_sessionmaker: async_sessionmaker[AsyncSession] | None = None

# libpq options that asyncpg does not understand as URL parameters.
_LIBPQ_ONLY = {"sslmode", "channel_binding", "options", "target_session_attrs"}


def normalize_database_url(url: str) -> tuple[str, dict[str, Any]]:
    """Converts a libpq-style Postgres URL (as given by Neon/Vercel) to SQLAlchemy+asyncpg.

    Returns (url, connect_args).
    """
    if url.startswith("sqlite"):
        return url, {}
    parts = urlsplit(url)
    scheme = parts.scheme
    if scheme in ("postgres", "postgresql"):
        scheme = "postgresql+asyncpg"
    query = dict(parse_qsl(parts.query))
    connect_args: dict[str, Any] = {}
    sslmode = query.get("sslmode")
    if sslmode in ("require", "verify-ca", "verify-full"):
        connect_args["ssl"] = "require" if sslmode == "require" else sslmode
    clean = {k: v for k, v in query.items() if k not in _LIBPQ_ONLY}
    return urlunsplit((scheme, parts.netloc, parts.path, urlencode(clean), parts.fragment)), connect_args


def _is_serverless() -> bool:
    return bool(os.environ.get("VERCEL") or os.environ.get("AWS_LAMBDA_FUNCTION_NAME"))


def _create_engine(raw_url: str) -> AsyncEngine:
    url, connect_args = normalize_database_url(raw_url)
    kwargs: dict[str, Any] = {"pool_pre_ping": True}

    if url.startswith("postgresql+asyncpg"):
        pooled = "-pooler." in url or "pgbouncer=true" in raw_url
        if pooled:
            # PgBouncer in transaction mode (Neon pooled endpoint) cannot keep
            # prepared statements across transactions.
            connect_args["statement_cache_size"] = 0
            connect_args["prepared_statement_name_func"] = lambda: f"__asyncpg_{uuid.uuid4()}__"
        if pooled or _is_serverless():
            # Serverless instances freeze between requests: don't hold idle connections.
            kwargs = {"poolclass": NullPool}

    engine = create_async_engine(url, connect_args=connect_args, **kwargs)
    if url.startswith("sqlite"):

        @event.listens_for(engine.sync_engine, "connect")
        def _sqlite_pragmas(dbapi_conn, _record):  # pragma: no cover - trivial
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON")
            cur.execute("PRAGMA journal_mode=WAL")
            cur.close()

    return engine


def get_engine() -> AsyncEngine:
    global _engine, _sessionmaker
    if _engine is None:
        _engine = _create_engine(get_settings().database_url)
        _sessionmaker = async_sessionmaker(_engine, expire_on_commit=False)
    return _engine


def get_sessionmaker() -> async_sessionmaker[AsyncSession]:
    get_engine()
    assert _sessionmaker is not None
    return _sessionmaker


def set_engine(engine: AsyncEngine) -> None:
    """Used by tests to inject an engine."""
    global _engine, _sessionmaker
    _engine = engine
    _sessionmaker = async_sessionmaker(engine, expire_on_commit=False)


async def get_db() -> AsyncIterator[AsyncSession]:
    async with get_sessionmaker()() as session:
        yield session

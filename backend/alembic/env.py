import asyncio
import os

from sqlalchemy.ext.asyncio import create_async_engine

import app.models  # noqa: F401 - register models
from alembic import context
from app.core.config import get_settings
from app.db.base import Base
from app.db.session import normalize_database_url

target_metadata = Base.metadata


def _url() -> str:
    # Migrations should use a direct (unpooled) connection when one is available.
    return (
        context.config.get_main_option("sqlalchemy.url")
        or os.environ.get("DATABASE_URL_UNPOOLED")
        or get_settings().database_url
    )


def run_offline() -> None:
    context.configure(
        url=normalize_database_url(_url())[0],
        target_metadata=target_metadata,
        literal_binds=True,
        render_as_batch=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def _do_run(connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        render_as_batch=connection.dialect.name == "sqlite",
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


async def run_online() -> None:
    url, connect_args = normalize_database_url(_url())
    engine = create_async_engine(url, connect_args=connect_args)
    async with engine.connect() as conn:
        await conn.run_sync(_do_run)
    await engine.dispose()


if context.is_offline_mode():
    run_offline()
else:
    asyncio.run(run_online())

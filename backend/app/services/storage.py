"""Content-addressed file storage: local disk (development, self-hosting) or
private Vercel Blob (Vercel deployment). Objects are keyed by SHA-256."""

import os
from collections.abc import AsyncIterator
from contextlib import AsyncExitStack
from pathlib import Path
from typing import Protocol

from starlette.concurrency import run_in_threadpool

from app.core.config import Settings
from app.errors import ApiError

CHUNK = 256 * 1024


def object_key(sha256: str) -> str:
    return f"files/{sha256[:2]}/{sha256}"


class FileStream:
    """An async byte iterator plus a close hook (for StreamingResponse background)."""

    def __init__(self, iterator: AsyncIterator[bytes], close):
        self._iterator = iterator
        self.aclose = close

    def __aiter__(self) -> AsyncIterator[bytes]:
        return self._iterator


class Storage(Protocol):
    async def save(self, sha256: str, path: Path, mime: str) -> None:
        """Stores the file at `path` (already validated). Idempotent for the same hash."""

    async def open(self, sha256: str) -> FileStream: ...


class LocalStorage:
    def __init__(self, root: Path):
        self.root = root

    def _path(self, sha256: str) -> Path:
        return self.root / sha256[:2] / sha256

    async def save(self, sha256: str, path: Path, mime: str) -> None:
        def _move() -> None:
            final = self._path(sha256)
            final.parent.mkdir(parents=True, exist_ok=True)
            if not final.exists():
                os.replace(path, final)

        await run_in_threadpool(_move)

    async def open(self, sha256: str) -> FileStream:
        final = self._path(sha256)
        if not await run_in_threadpool(final.exists):
            raise ApiError(404, "NOT_FOUND", "Файл отсутствует в хранилище.")
        handle = await run_in_threadpool(final.open, "rb")

        async def chunks() -> AsyncIterator[bytes]:
            while data := await run_in_threadpool(handle.read, CHUNK):
                yield data

        async def close() -> None:
            await run_in_threadpool(handle.close)

        return FileStream(chunks(), close)


class VercelBlobStorage:
    """Private Vercel Blob store. Credentials come from the environment
    (BLOB_STORE_ID + OIDC on Vercel, or BLOB_READ_WRITE_TOKEN)."""

    async def save(self, sha256: str, path: Path, mime: str) -> None:
        from vercel.blob import sync as blob_sync

        def _upload() -> None:
            size = path.stat().st_size
            with path.open("rb") as fh:
                blob_sync.put_blob(
                    object_key(sha256),
                    fh,
                    access="private",
                    content_length=size,
                    content_type=mime,
                    allow_overwrite=True,  # same hash = same bytes
                )

        await run_in_threadpool(_upload)

    async def open(self, sha256: str) -> FileStream:
        from vercel import blob

        stack = AsyncExitStack()
        try:
            download = await stack.enter_async_context(blob.stream_blob(object_key(sha256), access="private"))
        except blob.BlobNotFoundError:
            await stack.aclose()
            raise ApiError(404, "NOT_FOUND", "Файл отсутствует в хранилище.") from None

        async def chunks() -> AsyncIterator[bytes]:
            async for chunk in download:
                yield chunk

        return FileStream(chunks(), stack.aclose)


def get_storage(settings: Settings) -> Storage:
    if settings.resolved_storage_backend == "vercel_blob":
        return VercelBlobStorage()
    return LocalStorage(settings.upload_dir)

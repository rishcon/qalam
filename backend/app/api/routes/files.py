import uuid
from urllib.parse import quote

from fastapi import APIRouter, File, Form, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from starlette.background import BackgroundTask

from app.api.deps import AuthDep, DbDep, SettingsDep
from app.api.schemas import FileOut
from app.errors import ApiError
from app.models import StoredFile
from app.services.files import save_upload
from app.services.storage import get_storage

router = APIRouter(prefix="/files")


def _out(f: StoredFile) -> FileOut:
    return FileOut(
        id=f.id,
        url=f"/api/files/{f.id}",
        kind=f.kind,
        mime=f.mime,
        size=f.size,
        width=f.width,
        height=f.height,
        original_name=f.original_name,
    )


@router.post("", response_model=FileOut, status_code=201)
async def upload(
    auth: AuthDep,
    db: DbDep,
    settings: SettingsDep,
    file: UploadFile = File(...),
    book_id: str | None = Form(default=None, max_length=80),
):
    info, sha, size = await save_upload(file, settings)
    record = StoredFile(
        user_id=auth.user.id,
        book_id=book_id,
        sha256=sha,
        mime=info.mime,
        size=size,
        kind=info.kind,
        original_name=(file.filename or "")[:255],
        width=info.width,
        height=info.height,
    )
    db.add(record)
    await db.commit()
    return _out(record)


@router.get("/{file_id}")
async def download(file_id: uuid.UUID, auth: AuthDep, db: DbDep, settings: SettingsDep):
    record = await db.scalar(
        select(StoredFile).where(StoredFile.id == file_id, StoredFile.user_id == auth.user.id)
    )
    if record is None or record.deleted_at is not None:
        raise ApiError(404, "NOT_FOUND", "Файл не найден.")
    stream = await get_storage(settings).open(record.sha256)
    inline = record.kind in ("image", "audio") or record.mime == "application/pdf"
    filename = quote(record.original_name or str(record.id))
    return StreamingResponse(
        stream,
        media_type=record.mime,
        background=BackgroundTask(stream.aclose),
        headers={
            "Content-Length": str(record.size),
            "Content-Disposition": f"{'inline' if inline else 'attachment'}; filename*=UTF-8''{filename}",
            # Content-addressed and owner-only: cache privately, never on shared caches.
            "Cache-Control": "private, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
        },
    )

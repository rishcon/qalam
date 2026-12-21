import uuid

from fastapi import APIRouter, File, Form, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import select

from app.api.deps import AuthDep, DbDep, SettingsDep
from app.api.schemas import FileOut
from app.errors import ApiError
from app.models import StoredFile
from app.services.files import save_upload, storage_path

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
    path = storage_path(settings, record.sha256)
    if not path.exists():
        raise ApiError(404, "NOT_FOUND", "Файл отсутствует в хранилище.")
    inline = record.kind in ("image", "audio") or record.mime == "application/pdf"
    return FileResponse(
        path,
        media_type=record.mime,
        filename=record.original_name or str(record.id),
        content_disposition_type="inline" if inline else "attachment",
        headers={
            "Cache-Control": "private, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
        },
    )

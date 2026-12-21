import hashlib
import os
import tempfile
import zipfile
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO

from fastapi import UploadFile
from PIL import Image, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

from app.core.config import Settings
from app.errors import ApiError
from app.services.storage import get_storage

CHUNK = 1024 * 1024
# Decompression-bomb guard for images.
Image.MAX_IMAGE_PIXELS = 80_000_000


@dataclass
class DetectedFile:
    kind: str  # image | audio | document
    mime: str
    width: int | None = None
    height: int | None = None


def _sniff(head: bytes) -> tuple[str, str] | None:
    """Content signature detection. The client-provided type is never trusted."""
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image", "image/png"
    if head.startswith(b"\xff\xd8\xff"):
        return "image", "image/jpeg"
    if head[:6] in (b"GIF87a", b"GIF89a"):
        return "image", "image/gif"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image", "image/webp"
    if head[:4] == b"RIFF" and head[8:12] == b"WAVE":
        return "audio", "audio/wav"
    if head.startswith(b"OggS"):
        return "audio", "audio/ogg"
    if head.startswith(b"ID3") or (len(head) > 1 and head[0] == 0xFF and (head[1] & 0xE0) == 0xE0):
        return "audio", "audio/mpeg"
    if head[4:8] == b"ftyp":
        brand = head[8:12]
        if brand in (b"M4A ", b"M4B ", b"mp42", b"isom", b"dash"):
            return "audio", "audio/mp4"
    if head.startswith(b"\x1a\x45\xdf\xa3"):
        return "audio", "audio/webm"
    if head.startswith(b"%PDF-"):
        return "document", "application/pdf"
    if head.startswith(b"PK\x03\x04"):
        return "document", "application/zip"  # refined below (docx / epub)
    return None


def _limit_for(kind: str, settings: Settings) -> int:
    return {
        "image": settings.max_image_bytes,
        "audio": settings.max_audio_bytes,
        "document": settings.max_document_bytes,
    }[kind]


def _validate(path: Path, kind: str, mime: str) -> DetectedFile:
    if kind == "image":
        try:
            with Image.open(path) as img:
                img.verify()
            with Image.open(path) as img:
                width, height = img.size
        except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError) as exc:
            raise ApiError(415, "INVALID_FILE", "Файл изображения повреждён или не поддерживается.") from exc
        return DetectedFile(kind, mime, width, height)

    if mime == "application/zip":
        try:
            with zipfile.ZipFile(path) as zf:
                names = set(zf.namelist())
                if "word/document.xml" in names:
                    mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                elif "mimetype" in names and zf.read("mimetype").strip() == b"application/epub+zip":
                    mime = "application/epub+zip"
                else:
                    raise ApiError(415, "UNSUPPORTED_FILE", "Архивы поддерживаются только как DOCX или EPUB.")
        except zipfile.BadZipFile as exc:
            raise ApiError(415, "INVALID_FILE", "Файл повреждён.") from exc
    return DetectedFile(kind, mime)


def _sniff_text(head: bytes) -> tuple[str, str] | None:
    try:
        head.decode("utf-8")
    except UnicodeDecodeError:
        # The head may cut a multibyte character: retry without the last 3 bytes.
        try:
            head[:-3].decode("utf-8")
        except UnicodeDecodeError:
            return None
    if b"\x00" in head or b"<svg" in head.lower() or b"<html" in head.lower() or b"<script" in head.lower():
        return None
    return "document", "text/plain"


def _validate_sync(fileobj: BinaryIO, settings: Settings) -> tuple[DetectedFile, str, int, Path]:
    """Copies the upload to a temp file while sniffing and hashing it, then validates it.

    Returns (detected, sha256, size, temp_path). The caller owns temp_path.
    """
    fd, tmp_name = tempfile.mkstemp(prefix="qalam-upload-")
    tmp_path = Path(tmp_name)
    digest = hashlib.sha256()
    size = 0
    detected: tuple[str, str] | None = None
    try:
        with os.fdopen(fd, "wb") as out:
            while chunk := fileobj.read(CHUNK):
                if detected is None:
                    detected = _sniff(chunk[:64]) or _sniff_text(chunk[:4096])
                    if detected is None:
                        raise ApiError(415, "UNSUPPORTED_FILE", "Этот тип файла не поддерживается.")
                size += len(chunk)
                limit = min(_limit_for(detected[0], settings), settings.max_upload_bytes)
                if size > limit:
                    raise ApiError(413, "FILE_TOO_LARGE", f"Файл больше допустимых {_mb(limit)} МБ.")
                digest.update(chunk)
                out.write(chunk)
        if size == 0 or detected is None:
            raise ApiError(400, "EMPTY_FILE", "Файл пустой.")
        info = _validate(tmp_path, detected[0], detected[1])
        return info, digest.hexdigest(), size, tmp_path
    except BaseException:
        tmp_path.unlink(missing_ok=True)
        raise


def _mb(n: int) -> str:
    value = n / (1024 * 1024)
    return f"{value:.0f}" if value >= 10 else f"{value:.1f}".rstrip("0").rstrip(".")


async def save_upload(upload: UploadFile, settings: Settings) -> tuple[DetectedFile, str, int]:
    """Validates an upload by content and stores it (content-addressed).

    Disk I/O and Pillow decoding run in a worker thread. Returns (detected, sha256, size).
    """
    await upload.seek(0)
    info, sha, size, tmp_path = await run_in_threadpool(_validate_sync, upload.file, settings)
    try:
        await get_storage(settings).save(sha, tmp_path, info.mime)
    finally:
        await run_in_threadpool(tmp_path.unlink, True)
    return info, sha, size

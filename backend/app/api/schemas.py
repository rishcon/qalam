import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class UserOut(BaseModel):
    id: uuid.UUID
    username: str
    settings: dict[str, Any]
    telegram_linked: bool


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=256)
    device_name: str = Field(default="", max_length=120)


class MeOut(BaseModel):
    user: UserOut
    session_id: uuid.UUID


class PasswordChangeIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=1, max_length=256)


class SessionOut(BaseModel):
    id: uuid.UUID
    device_name: str
    user_agent: str
    ip: str
    created_at: datetime
    last_seen_at: datetime
    current: bool


class FileOut(BaseModel):
    id: uuid.UUID
    url: str
    kind: str
    mime: str
    size: int
    width: int | None
    height: int | None
    original_name: str


SYNC_ID_PATTERN = r"^[^\s]{1,255}$"


class SyncChangeIn(BaseModel):
    id: str = Field(pattern=SYNC_ID_PATTERN, max_length=255)
    type: str = Field(min_length=1, max_length=32)
    book_id: str | None = Field(default=None, max_length=80)
    base_rev: int = Field(ge=0)
    deleted: bool = False
    data: dict[str, Any] | None = None


class SyncPushIn(BaseModel):
    changes: list[SyncChangeIn] = Field(max_length=500)


class SyncRecordOut(BaseModel):
    id: str
    type: str
    book_id: str | None
    rev: int
    seq: int
    deleted: bool
    data: dict[str, Any]
    updated_at: datetime


class SyncResultOut(BaseModel):
    id: str
    status: Literal["ok", "conflict"]
    rev: int
    seq: int | None
    current: SyncRecordOut | None = None


class SyncPushOut(BaseModel):
    results: list[SyncResultOut]
    head: int


class SyncPullOut(BaseModel):
    records: list[SyncRecordOut]
    cursor: int
    head: int
    has_more: bool

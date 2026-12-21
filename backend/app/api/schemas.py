import uuid
from datetime import datetime
from typing import Any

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

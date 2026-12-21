import os
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings. Every value comes from the environment (prefix QALAM_)."""

    model_config = SettingsConfigDict(env_prefix="QALAM_", env_file=".env", extra="ignore")

    # Deployed Vercel environments (production and preview) default to production mode.
    environment: str = Field(
        default_factory=lambda: (
            "production" if os.environ.get("VERCEL_ENV") in ("production", "preview") else "development"
        ),
        description="development | production | test",
    )
    # QALAM_DATABASE_URL, or DATABASE_URL as injected by the Neon integration on Vercel.
    # Plain postgres:// URLs are converted to the asyncpg driver (see app.db.session).
    database_url: str = Field(
        default="sqlite+aiosqlite:///./qalam-dev.db",
        validation_alias=AliasChoices("QALAM_DATABASE_URL", "DATABASE_URL"),
    )
    log_level: str = "INFO"

    # Sessions
    session_cookie_name: str = "qalam_session"
    session_ttl_days: int = 30
    cookie_secure: bool = True
    # Header required on every state-changing request (CSRF defence on top of SameSite).
    client_header: str = "X-Qalam-Client"

    # Login rate limiting
    login_user_free_attempts: int = 5
    login_user_max_lock_minutes: int = 60
    login_ip_window_minutes: int = 15
    login_ip_max_failures: int = 20

    # Behind a trusted proxy (Vercel, Nginx) the client IP is read from its headers.
    trust_proxy_headers: bool = Field(default_factory=lambda: bool(os.environ.get("VERCEL")))

    # Files. "auto": Vercel Blob when its credentials are present, local disk otherwise.
    storage_backend: Literal["auto", "local", "vercel_blob"] = "auto"
    upload_dir: Path = Path("./data/uploads")
    max_image_bytes: int = 15 * 1024 * 1024
    max_audio_bytes: int = 50 * 1024 * 1024
    max_document_bytes: int = 25 * 1024 * 1024
    # Vercel Functions reject request bodies over 4.5 MB; leave room for multipart overhead.
    max_upload_bytes: int = Field(
        default_factory=lambda: 4 * 1024 * 1024 if os.environ.get("VERCEL") else 60 * 1024 * 1024
    )

    @property
    def resolved_storage_backend(self) -> str:
        if self.storage_backend != "auto":
            return self.storage_backend
        has_blob = os.environ.get("BLOB_READ_WRITE_TOKEN") or os.environ.get("BLOB_STORE_ID")
        return "vercel_blob" if has_blob else "local"

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()

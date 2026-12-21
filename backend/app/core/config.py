from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings. Every value comes from the environment (prefix QALAM_)."""

    model_config = SettingsConfigDict(env_prefix="QALAM_", env_file=".env", extra="ignore")

    environment: str = Field(default="development", description="development | production | test")
    database_url: str = "sqlite+aiosqlite:///./qalam-dev.db"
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

    # Files
    upload_dir: Path = Path("./data/uploads")
    max_image_bytes: int = 15 * 1024 * 1024
    max_audio_bytes: int = 50 * 1024 * 1024
    max_document_bytes: int = 25 * 1024 * 1024

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()

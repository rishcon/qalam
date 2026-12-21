from pathlib import Path

import pytest

from app.core.config import Settings
from app.db.session import normalize_database_url
from app.services import storage as storage_mod
from app.services.storage import LocalStorage, VercelBlobStorage, get_storage, object_key


def test_neon_url_is_converted_for_asyncpg():
    url, args = normalize_database_url(
        "postgresql://user:pw@ep-x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
    )
    assert url == "postgresql+asyncpg://user:pw@ep-x-pooler.eu-central-1.aws.neon.tech/neondb"
    assert args == {"ssl": "require"}


def test_postgres_scheme_and_extra_params_are_kept():
    url, args = normalize_database_url("postgres://u:p@host:5432/db?application_name=qalam")
    assert url == "postgresql+asyncpg://u:p@host:5432/db?application_name=qalam"
    assert args == {}


def test_sqlite_untouched():
    assert normalize_database_url("sqlite+aiosqlite:///x.db") == ("sqlite+aiosqlite:///x.db", {})


def test_database_url_falls_back_to_platform_variable(monkeypatch):
    monkeypatch.delenv("QALAM_DATABASE_URL", raising=False)
    monkeypatch.setenv("DATABASE_URL", "postgresql://a:b@h/db")
    assert Settings(_env_file=None).database_url == "postgresql://a:b@h/db"


def test_storage_selection(monkeypatch, tmp_path):
    monkeypatch.delenv("BLOB_READ_WRITE_TOKEN", raising=False)
    monkeypatch.delenv("BLOB_STORE_ID", raising=False)
    assert isinstance(get_storage(Settings(upload_dir=tmp_path, _env_file=None)), LocalStorage)
    monkeypatch.setenv("BLOB_STORE_ID", "store_123")
    assert isinstance(get_storage(Settings(upload_dir=tmp_path, _env_file=None)), VercelBlobStorage)
    forced = Settings(upload_dir=tmp_path, storage_backend="local", _env_file=None)
    assert isinstance(get_storage(forced), LocalStorage)


def test_vercel_upload_limit_default(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    s = Settings(_env_file=None)
    assert s.max_upload_bytes == 4 * 1024 * 1024
    assert s.trust_proxy_headers is True


async def test_blob_storage_uploads_privately(monkeypatch, tmp_path: Path):
    calls = {}

    def fake_put(pathname, body, *, access, content_length, content_type, allow_overwrite):
        calls.update(
            pathname=pathname,
            data=body.read(),
            access=access,
            length=content_length,
            mime=content_type,
            overwrite=allow_overwrite,
        )

    from vercel.blob import sync as blob_sync

    monkeypatch.setattr(blob_sync, "put_blob", fake_put)
    f = tmp_path / "x"
    f.write_bytes(b"abc")
    await VercelBlobStorage().save("ab" + "0" * 62, f, "image/png")
    assert calls == {
        "pathname": object_key("ab" + "0" * 62),
        "data": b"abc",
        "access": "private",
        "length": 3,
        "mime": "image/png",
        "overwrite": True,
    }
    assert calls["pathname"].startswith("files/ab/")


async def test_local_storage_missing_file(tmp_path):
    from app.errors import ApiError

    with pytest.raises(ApiError):
        await LocalStorage(tmp_path).open("f" * 64)
    assert storage_mod.CHUNK > 0


def test_pyproject_dependencies_match_requirements():
    """Vercel installs from pyproject.toml; Docker and local dev use requirements.txt."""
    import tomllib

    backend = Path(__file__).resolve().parents[1]
    with (backend / "pyproject.toml").open("rb") as fh:
        declared = sorted(tomllib.load(fh)["project"]["dependencies"])
    lines = (backend / "requirements.txt").read_text(encoding="utf-8").splitlines()
    required = sorted(x.strip() for x in lines if x.strip() and not x.strip().startswith("#"))
    assert declared == required


@pytest.mark.parametrize(("vercel_env", "expected"), [("production", True), ("preview", True), (None, False)])
def test_vercel_deployments_run_in_production_mode(monkeypatch, vercel_env, expected):
    monkeypatch.delenv("QALAM_ENVIRONMENT", raising=False)
    if vercel_env is None:
        monkeypatch.delenv("VERCEL_ENV", raising=False)
    else:
        monkeypatch.setenv("VERCEL_ENV", vercel_env)
    assert Settings(_env_file=None).is_production is expected

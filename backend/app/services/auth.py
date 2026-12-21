import math
import uuid
from datetime import datetime, timedelta

from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.security import (
    hash_password,
    hash_token,
    new_session_token,
    password_needs_rehash,
    verify_password,
)
from app.db.base import utcnow
from app.errors import ApiError
from app.models import LoginAttempt, User, UserSession

# last_seen_at is refreshed at most this often to avoid a write on every request.
LAST_SEEN_RESOLUTION = timedelta(minutes=5)


def _retry_after_seconds(until: datetime) -> int:
    return max(1, math.ceil((until - utcnow()).total_seconds()))


async def check_rate_limit(db: AsyncSession, settings: Settings, username: str, ip: str) -> None:
    """Raises 429 if this IP or username is temporarily locked out."""
    now = utcnow()

    # Per-IP: too many failures in the sliding window.
    window_start = now - timedelta(minutes=settings.login_ip_window_minutes)
    ip_failures = await db.scalar(
        select(func.count())
        .select_from(LoginAttempt)
        .where(
            LoginAttempt.ip == ip, LoginAttempt.success.is_(False), LoginAttempt.created_at >= window_start
        )
    )
    if (ip_failures or 0) >= settings.login_ip_max_failures:
        oldest = await db.scalar(
            select(func.min(LoginAttempt.created_at)).where(
                LoginAttempt.ip == ip,
                LoginAttempt.success.is_(False),
                LoginAttempt.created_at >= window_start,
            )
        )
        until = (oldest or now) + timedelta(minutes=settings.login_ip_window_minutes)
        raise _too_many(until)

    # Per-username: consecutive failures since the last success, exponential lockout.
    last_success = await db.scalar(
        select(func.max(LoginAttempt.created_at)).where(
            LoginAttempt.username == username, LoginAttempt.success.is_(True)
        )
    )
    q = select(LoginAttempt.created_at).where(
        LoginAttempt.username == username, LoginAttempt.success.is_(False)
    )
    if last_success is not None:
        q = q.where(LoginAttempt.created_at > last_success)
    failures = (await db.scalars(q.order_by(LoginAttempt.created_at.desc()).limit(50))).all()
    excess = len(failures) - settings.login_user_free_attempts
    if excess >= 0:
        lock_minutes = min(2**excess, settings.login_user_max_lock_minutes)
        until = failures[0] + timedelta(minutes=lock_minutes)
        if until > now:
            raise _too_many(until)


def _too_many(until: datetime) -> ApiError:
    seconds = _retry_after_seconds(until)
    minutes = max(1, math.ceil(seconds / 60))
    return ApiError(
        429,
        "TOO_MANY_ATTEMPTS",
        f"Слишком много неудачных попыток входа. Повторите через {minutes} мин.",
        headers={"Retry-After": str(seconds)},
    )


async def authenticate(db: AsyncSession, settings: Settings, username: str, password: str, ip: str) -> User:
    username = username.strip().lower()
    await check_rate_limit(db, settings, username, ip)

    user = await db.scalar(select(User).where(User.username == username))
    ok = verify_password(user.password_hash if user else None, password)
    db.add(LoginAttempt(username=username, ip=ip, success=ok))
    if not ok or user is None:
        await db.commit()
        raise ApiError(401, "INVALID_CREDENTIALS", "Неверный логин или пароль.")

    if password_needs_rehash(user.password_hash):
        user.password_hash = hash_password(password)
    # Housekeeping: attempts older than 30 days are useless.
    await db.execute(delete(LoginAttempt).where(LoginAttempt.created_at < utcnow() - timedelta(days=30)))
    await db.commit()
    return user


async def create_session(
    db: AsyncSession, settings: Settings, user: User, *, device_name: str, user_agent: str, ip: str
) -> tuple[UserSession, str]:
    token = new_session_token()
    now = utcnow()
    session = UserSession(
        user_id=user.id,
        token_hash=hash_token(token),
        device_name=device_name[:120],
        user_agent=user_agent[:400],
        ip=ip[:64],
        created_at=now,
        last_seen_at=now,
        expires_at=now + timedelta(days=settings.session_ttl_days),
    )
    db.add(session)
    await db.commit()
    return session, token


async def resolve_session(
    db: AsyncSession, settings: Settings, token: str | None
) -> tuple[UserSession, User] | None:
    if not token:
        return None
    session = await db.scalar(select(UserSession).where(UserSession.token_hash == hash_token(token)))
    now = utcnow()
    if session is None or session.revoked_at is not None or session.expires_at <= now:
        return None
    user = await db.get(User, session.user_id)
    if user is None:
        return None
    if now - session.last_seen_at >= LAST_SEEN_RESOLUTION:
        # Sliding expiration: active devices stay signed in.
        session.last_seen_at = now
        session.expires_at = now + timedelta(days=settings.session_ttl_days)
        await db.commit()
    return session, user


async def revoke_session(db: AsyncSession, user_id: uuid.UUID, session_id: uuid.UUID) -> bool:
    result = await db.execute(
        update(UserSession)
        .where(UserSession.id == session_id, UserSession.user_id == user_id, UserSession.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )
    await db.commit()
    return (result.rowcount or 0) > 0


async def revoke_other_sessions(db: AsyncSession, user_id: uuid.UUID, keep_session_id: uuid.UUID) -> None:
    await db.execute(
        update(UserSession)
        .where(
            UserSession.user_id == user_id,
            UserSession.id != keep_session_id,
            UserSession.revoked_at.is_(None),
        )
        .values(revoked_at=utcnow())
    )


async def list_active_sessions(db: AsyncSession, user_id: uuid.UUID) -> list[UserSession]:
    rows = await db.scalars(
        select(UserSession)
        .where(
            UserSession.user_id == user_id,
            UserSession.revoked_at.is_(None),
            UserSession.expires_at > utcnow(),
        )
        .order_by(UserSession.last_seen_at.desc())
    )
    return list(rows.all())

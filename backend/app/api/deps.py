from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.errors import ApiError
from app.models import User, UserSession
from app.services.auth import resolve_session

SettingsDep = Annotated[Settings, Depends(get_settings)]
DbDep = Annotated[AsyncSession, Depends(get_db)]


def client_ip(request: Request) -> str:
    settings = get_settings()
    if settings.trust_proxy_headers:
        # Set by the platform edge (Vercel overwrites client-supplied values).
        for header in ("x-vercel-forwarded-for", "x-real-ip", "x-forwarded-for"):
            value = request.headers.get(header)
            if value:
                return value.split(",")[0].strip()[:64]
    # Behind Nginx uvicorn runs with --proxy-headers, so request.client is the real peer.
    return request.client.host if request.client else "unknown"


@dataclass
class AuthContext:
    user: User
    session: UserSession


async def require_auth(request: Request, db: DbDep, settings: SettingsDep) -> AuthContext:
    token = request.cookies.get(settings.session_cookie_name)
    resolved = await resolve_session(db, settings, token)
    if resolved is None:
        raise ApiError(401, "UNAUTHORIZED", "Требуется вход в приложение.")
    session, user = resolved
    return AuthContext(user=user, session=session)


AuthDep = Annotated[AuthContext, Depends(require_auth)]

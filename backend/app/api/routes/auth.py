import uuid

from fastapi import APIRouter, Request, Response

from app.api.deps import AuthDep, DbDep, SettingsDep, client_ip
from app.api.schemas import LoginIn, MeOut, PasswordChangeIn, SessionOut, UserOut
from app.core.config import Settings
from app.core.security import hash_password, validate_new_password, verify_password
from app.db.base import utcnow
from app.errors import ApiError
from app.models import User
from app.services import auth as auth_service

router = APIRouter(prefix="/auth")


def _user_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        username=user.username,
        settings=user.settings or {},
        telegram_linked=user.telegram_user_id is not None,
    )


def _set_cookie(response: Response, settings: Settings, token: str) -> None:
    response.set_cookie(
        settings.session_cookie_name,
        token,
        max_age=settings.session_ttl_days * 24 * 3600,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
    )


@router.post("/login", response_model=MeOut)
async def login(body: LoginIn, request: Request, response: Response, db: DbDep, settings: SettingsDep):
    ip = client_ip(request)
    user = await auth_service.authenticate(db, settings, body.username, body.password, ip)
    session, token = await auth_service.create_session(
        db,
        settings,
        user,
        device_name=body.device_name,
        user_agent=request.headers.get("user-agent", ""),
        ip=ip,
    )
    _set_cookie(response, settings, token)
    return MeOut(user=_user_out(user), session_id=session.id)


@router.post("/logout", status_code=204)
async def logout(auth: AuthDep, response: Response, db: DbDep, settings: SettingsDep):
    await auth_service.revoke_session(db, auth.user.id, auth.session.id)
    response.delete_cookie(settings.session_cookie_name, path="/")


@router.get("/me", response_model=MeOut)
async def me(auth: AuthDep):
    return MeOut(user=_user_out(auth.user), session_id=auth.session.id)


@router.post("/password", status_code=204)
async def change_password(body: PasswordChangeIn, auth: AuthDep, db: DbDep):
    if not verify_password(auth.user.password_hash, body.current_password):
        raise ApiError(400, "INVALID_PASSWORD", "Текущий пароль указан неверно.")
    problem = validate_new_password(body.new_password)
    if problem:
        raise ApiError(400, "WEAK_PASSWORD", problem)
    if body.new_password == body.current_password:
        raise ApiError(400, "SAME_PASSWORD", "Новый пароль совпадает с текущим.")
    auth.user.password_hash = hash_password(body.new_password)
    auth.user.password_changed_at = utcnow()
    await auth_service.revoke_other_sessions(db, auth.user.id, auth.session.id)
    await db.commit()


@router.get("/sessions", response_model=list[SessionOut])
async def sessions(auth: AuthDep, db: DbDep):
    rows = await auth_service.list_active_sessions(db, auth.user.id)
    return [
        SessionOut(
            id=s.id,
            device_name=s.device_name,
            user_agent=s.user_agent,
            ip=s.ip,
            created_at=s.created_at,
            last_seen_at=s.last_seen_at,
            current=s.id == auth.session.id,
        )
        for s in rows
    ]


@router.delete("/sessions/{session_id}", status_code=204)
async def revoke(session_id: uuid.UUID, auth: AuthDep, db: DbDep):
    if not await auth_service.revoke_session(db, auth.user.id, session_id):
        raise ApiError(404, "NOT_FOUND", "Сессия не найдена.")

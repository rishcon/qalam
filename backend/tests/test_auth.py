from datetime import timedelta

from sqlalchemy import update

from app.db.base import utcnow
from app.db.session import get_sessionmaker
from app.models import UserSession
from tests.conftest import CLIENT_HEADERS, OWNER, PASSWORD, login


async def test_health_is_public(client):
    res = await client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "db": "ok"}


async def test_private_endpoints_require_session(client):
    assert (await client.get("/api/auth/me")).status_code == 401
    assert (await client.get("/api/auth/sessions")).status_code == 401
    assert (await client.get("/api/files/00000000-0000-0000-0000-000000000000")).status_code == 401


async def test_login_sets_secure_httponly_cookie(client):
    res = await login(client)
    assert res.status_code == 200
    cookie = res.headers["set-cookie"].lower()
    assert "qalam_session=" in cookie
    assert "httponly" in cookie
    assert "secure" in cookie
    assert "samesite=lax" in cookie
    me = await client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["user"]["username"] == OWNER


async def test_username_is_case_insensitive(client):
    res = await client.post(
        "/api/auth/login", json={"username": " Author ", "password": PASSWORD}, headers=CLIENT_HEADERS
    )
    assert res.status_code == 200


async def test_wrong_password_and_unknown_user_look_the_same(client):
    a = await login(client, password="wrong password!")
    b = await client.post(
        "/api/auth/login", json={"username": "nobody", "password": "whatever"}, headers=CLIENT_HEADERS
    )
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json()


async def test_mutations_without_client_header_are_rejected(client):
    res = await client.post("/api/auth/login", json={"username": OWNER, "password": PASSWORD})
    assert res.status_code == 403
    assert res.json()["error"] == "CSRF_REJECTED"


async def test_logout_revokes_session(authed):
    assert (await authed.post("/api/auth/logout", headers=CLIENT_HEADERS)).status_code == 204
    assert (await authed.get("/api/auth/me")).status_code == 401


async def test_user_lockout_after_repeated_failures(client):
    for _ in range(5):
        assert (await login(client, password="nope nope nope")).status_code == 401
    res = await login(client, password="nope nope nope")
    assert res.status_code == 429
    assert int(res.headers["retry-after"]) > 0
    # Even the right password is refused while locked.
    assert (await login(client)).status_code == 429


async def test_ip_limit(client, settings):
    settings.login_ip_max_failures = 3
    for name in ("a", "b", "c"):
        r = await client.post(
            "/api/auth/login", json={"username": name, "password": "x"}, headers=CLIENT_HEADERS
        )
        assert r.status_code == 401
    r = await client.post("/api/auth/login", json={"username": "d", "password": "x"}, headers=CLIENT_HEADERS)
    assert r.status_code == 429


async def test_expired_session_is_rejected(authed):
    async with get_sessionmaker()() as db:
        await db.execute(update(UserSession).values(expires_at=utcnow() - timedelta(seconds=1)))
        await db.commit()
    assert (await authed.get("/api/auth/me")).status_code == 401


async def test_password_change_flow(app, authed):
    from httpx import ASGITransport, AsyncClient

    # A second device.
    async with AsyncClient(transport=ASGITransport(app=app), base_url="https://test") as other:
        assert (await login(other, device="phone")).status_code == 200

        bad = await authed.post(
            "/api/auth/password",
            json={"current_password": "wrong", "new_password": "a much better password"},
            headers=CLIENT_HEADERS,
        )
        assert bad.status_code == 400
        weak = await authed.post(
            "/api/auth/password",
            json={"current_password": PASSWORD, "new_password": "short"},
            headers=CLIENT_HEADERS,
        )
        assert weak.json()["error"] == "WEAK_PASSWORD"
        ok = await authed.post(
            "/api/auth/password",
            json={"current_password": PASSWORD, "new_password": "a much better password"},
            headers=CLIENT_HEADERS,
        )
        assert ok.status_code == 204
        # Current device stays signed in, the other one is signed out.
        assert (await authed.get("/api/auth/me")).status_code == 200
        assert (await other.get("/api/auth/me")).status_code == 401

    authed.cookies.clear()
    assert (await login(authed)).status_code == 401
    assert (await login(authed, password="a much better password")).status_code == 200


async def test_sessions_list_and_revoke(app, authed):
    from httpx import ASGITransport, AsyncClient

    async with AsyncClient(transport=ASGITransport(app=app), base_url="https://test") as other:
        await login(other, device="Телефон")
        sessions = (await authed.get("/api/auth/sessions")).json()
        assert len(sessions) == 2
        current = [s for s in sessions if s["current"]]
        phone = [s for s in sessions if s["device_name"] == "Телефон"]
        assert len(current) == 1 and len(phone) == 1
        res = await authed.delete(f"/api/auth/sessions/{phone[0]['id']}", headers=CLIENT_HEADERS)
        assert res.status_code == 204
        assert (await other.get("/api/auth/me")).status_code == 401
        missing = await authed.delete(f"/api/auth/sessions/{phone[0]['id']}", headers=CLIENT_HEADERS)
        assert missing.status_code == 404

from sqlalchemy import select

from app.db.session import get_sessionmaker
from app.models.content import DocumentVersion
from tests.conftest import CLIENT_HEADERS


def change(id_="b1|chapter|c1", base_rev=0, data=None, deleted=False, type_="chapter"):
    return {
        "id": id_,
        "type": type_,
        "book_id": "b1",
        "base_rev": base_rev,
        "deleted": deleted,
        "data": data if data is not None or deleted else {"title": "Глава", "content": "<p>Текст</p>"},
    }


async def push(client, *changes):
    res = await client.post("/api/sync/push", json={"changes": list(changes)}, headers=CLIENT_HEADERS)
    assert res.status_code == 200, res.text
    return res.json()


async def pull(client, since=0):
    res = await client.get(f"/api/sync/pull?since={since}")
    assert res.status_code == 200, res.text
    return res.json()


async def test_sync_requires_auth(client):
    assert (await client.get("/api/sync/pull")).status_code == 401
    res = await client.post("/api/sync/push", json={"changes": []}, headers=CLIENT_HEADERS)
    assert res.status_code == 401


async def test_push_then_pull_roundtrip(authed):
    out = await push(authed, change(type_="book", id_="b1|book|b1", data={"title": "Книга"}), change())
    assert [r["status"] for r in out["results"]] == ["ok", "ok"]
    assert [r["seq"] for r in out["results"]] == [1, 2]
    assert out["head"] == 2

    page = await pull(authed)
    assert [r["id"] for r in page["records"]] == ["b1|book|b1", "b1|chapter|c1"]
    assert page["records"][1]["data"]["content"] == "<p>Текст</p>"
    assert page["cursor"] == 2 and page["head"] == 2 and page["has_more"] is False
    assert (await pull(authed, since=2))["records"] == []


async def test_stale_base_rev_is_a_conflict_and_keeps_server_copy(authed):
    await push(authed, change())
    ok = await push(authed, change(base_rev=1, data={"title": "Глава", "content": "<p>Устройство А</p>"}))
    assert ok["results"][0] == {"id": "b1|chapter|c1", "status": "ok", "rev": 2, "seq": 2, "current": None}

    stale = await push(authed, change(base_rev=1, data={"title": "Глава", "content": "<p>Устройство Б</p>"}))
    result = stale["results"][0]
    assert result["status"] == "conflict"
    assert result["current"]["rev"] == 2
    assert result["current"]["data"]["content"] == "<p>Устройство А</p>"
    # The server copy is unchanged.
    records = (await pull(authed))["records"]
    assert records[-1]["data"]["content"] == "<p>Устройство А</p>"


async def test_new_object_with_existing_id_conflicts(authed):
    await push(authed, change())
    result = (await push(authed, change(base_rev=0)))["results"][0]
    assert result["status"] == "conflict"


async def test_delete_is_soft_and_can_be_revived(authed):
    await push(authed, change())
    deleted = (await push(authed, change(base_rev=1, deleted=True)))["results"][0]
    assert deleted["status"] == "ok" and deleted["rev"] == 2
    record = (await pull(authed))["records"][0]
    assert record["deleted"] is True
    assert record["data"]["content"] == "<p>Текст</p>"  # kept for the trash

    revived = (await push(authed, change(base_rev=2)))["results"][0]
    assert revived["status"] == "ok"
    assert (await pull(authed))["records"][0]["deleted"] is False


async def test_delete_of_unknown_object_is_a_noop(authed):
    out = await push(authed, change(deleted=True))
    assert out["results"][0]["status"] == "ok"
    assert out["head"] == 0


async def test_validation(authed):
    bad_type = await authed.post(
        "/api/sync/push", json={"changes": [change(type_="script")]}, headers=CLIENT_HEADERS
    )
    assert bad_type.status_code == 422
    dup = await authed.post("/api/sync/push", json={"changes": [change(), change()]}, headers=CLIENT_HEADERS)
    assert dup.status_code == 422
    no_data = {**change(), "data": None}
    assert (
        await authed.post("/api/sync/push", json={"changes": [no_data]}, headers=CLIENT_HEADERS)
    ).status_code == 422


async def test_chapter_text_is_versioned_before_overwrite(authed):
    text = {"title": "Глава", "content": "<p>" + "слово " * 100 + "</p>", "wordCount": 100}
    edited = {**text, "content": text["content"] + "<p>ещё</p>"}
    edited_again = {**text, "content": text["content"] + "<p>и ещё</p>"}
    await push(authed, change(data=text))  # rev 1
    await push(authed, change(base_rev=1, data=edited))  # keeps rev 1 (first version)
    await push(authed, change(base_rev=2, data=edited_again))  # small edit within 10 min: no version
    await push(authed, change(base_rev=3, data={"title": "Глава", "content": "<p>x</p>", "wordCount": 1}))
    await push(authed, change(base_rev=4, deleted=True))  # keeps rev 4 before deletion

    async with get_sessionmaker()() as db:
        versions = (await db.scalars(select(DocumentVersion).order_by(DocumentVersion.rev))).all()
    assert [v.rev for v in versions] == [1, 3, 4]
    assert versions[0].content["html"] == text["content"]
    assert versions[1].content["html"] == edited_again["content"]  # drastic shrink keeps the long text
    assert versions[2].content["html"] == "<p>x</p>"


async def test_pull_pages_are_bounded(authed, monkeypatch):
    from app.services import sync as sync_service

    monkeypatch.setattr(sync_service, "PULL_PAGE_LIMIT", 2)
    await push(authed, *[change(id_=f"b1|chapter|c{i}") for i in range(5)])
    first = await pull(authed)
    assert len(first["records"]) == 2 and first["has_more"] is True
    second = await pull(authed, since=first["cursor"])
    third = await pull(authed, since=second["cursor"])
    assert [r["seq"] for r in first["records"] + second["records"] + third["records"]] == [1, 2, 3, 4, 5]
    assert third["has_more"] is False

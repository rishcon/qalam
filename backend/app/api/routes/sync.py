from fastapi import APIRouter, Query

from app.api.deps import AuthDep, DbDep
from app.api.schemas import SyncPullOut, SyncPushIn, SyncPushOut, SyncRecordOut, SyncResultOut
from app.errors import ApiError
from app.models.content import Entity
from app.services.sync import SYNC_TYPES, Change, pull_changes, push_changes, sync_head

router = APIRouter(prefix="/sync")


def _record(e: Entity) -> SyncRecordOut:
    return SyncRecordOut(
        id=e.id,
        type=e.type,
        book_id=e.book_id,
        rev=e.rev,
        seq=e.seq,
        deleted=e.deleted_at is not None,
        data=e.data or {},
        updated_at=e.updated_at,
    )


@router.post("/push", response_model=SyncPushOut)
async def push(body: SyncPushIn, auth: AuthDep, db: DbDep) -> SyncPushOut:
    seen: set[str] = set()
    changes: list[Change] = []
    for c in body.changes:
        if c.type not in SYNC_TYPES:
            raise ApiError(422, "SYNC_UNKNOWN_TYPE", f"Неизвестный тип объекта: {c.type}")
        if c.id in seen:
            raise ApiError(422, "SYNC_DUPLICATE_ID", "Объект встречается в запросе дважды.")
        if not c.deleted and c.data is None:
            raise ApiError(422, "SYNC_NO_DATA", "У изменения нет данных.")
        seen.add(c.id)
        changes.append(Change(c.id, c.type, c.book_id, c.base_rev, c.deleted, c.data))

    user_id, session_id = auth.user.id, auth.session.id
    results = await push_changes(db, user_id, session_id, changes)
    return SyncPushOut(
        results=[
            SyncResultOut(
                id=r.id,
                status=r.status,  # type: ignore[arg-type]
                rev=r.rev,
                seq=r.seq,
                current=_record(r.current) if r.current is not None else None,
            )
            for r in results
        ],
        head=await sync_head(db, user_id),
    )


@router.get("/pull", response_model=SyncPullOut)
async def pull(auth: AuthDep, db: DbDep, since: int = Query(default=0, ge=0)) -> SyncPullOut:
    records, cursor, has_more = await pull_changes(db, auth.user.id, since)
    return SyncPullOut(
        records=[_record(e) for e in records],
        cursor=cursor,
        head=await sync_head(db, auth.user.id),
        has_more=has_more,
    )

"""Record-level sync between devices (docs/ARCHITECTURE.md, ADR-4).

Every client object is stored as one row in `entities` under a composite key. Each change
carries the revision the client based it on; a mismatch is reported as a conflict together
with the server copy, and the client resolves it without discarding either side.

Sequence numbers are assigned while the owner's row is locked, so they are strictly
increasing in commit order and a pull cursor can never skip a committed change.
"""

import json
import uuid
from dataclasses import dataclass
from datetime import timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import utcnow
from app.models.auth import User
from app.models.content import DocumentVersion, Entity

SYNC_TYPES = frozenset(
    {
        "book",
        "part",
        "chapter",
        "character",
        "storyline",
        "story_node",
        "story_edge",
        "timeline_event",
        "world_article",
        "world_connection",
        "note",
        "settings",
        "writing_log",
    }
)
# Types whose previous text is kept on the server before it is overwritten or deleted.
VERSIONED_TYPES = frozenset({"chapter"})
# A new automatic version is stored at most this often per chapter...
VERSION_INTERVAL = timedelta(minutes=10)
# ...unless the change removes a large share of the text.
VERSION_SHRINK_RATIO = 0.7

PULL_PAGE_BYTES = 2_500_000
PULL_PAGE_LIMIT = 500


@dataclass
class Change:
    id: str
    type: str
    book_id: str | None
    base_rev: int
    deleted: bool
    data: dict[str, Any] | None


@dataclass
class ChangeResult:
    id: str
    status: str  # ok | conflict
    rev: int
    seq: int | None
    current: Entity | None = None


def _word_count(data: dict[str, Any] | None) -> int:
    if not data:
        return 0
    value = data.get("wordCount")
    return value if isinstance(value, int) and value >= 0 else 0


async def _maybe_store_version(
    db: AsyncSession, entity: Entity, new_data: dict[str, Any] | None, session_id: uuid.UUID | None
) -> None:
    """Keep the outgoing chapter text before it is replaced or deleted."""
    if entity.type not in VERSIONED_TYPES or entity.deleted_at is not None:
        return
    old = entity.data or {}
    old_html = old.get("content")
    if not isinstance(old_html, str) or not old_html.strip():
        return
    if new_data is not None and new_data.get("content") == old_html:
        return
    old_words = _word_count(old)
    drastic = new_data is None or _word_count(new_data) < old_words * VERSION_SHRINK_RATIO
    if not drastic:
        last = await db.scalar(
            select(DocumentVersion.created_at)
            .where(DocumentVersion.entity_id == entity.id)
            .order_by(DocumentVersion.created_at.desc())
            .limit(1)
        )
        if last is not None and utcnow() - last < VERSION_INTERVAL:
            return
    db.add(
        DocumentVersion(
            entity_id=entity.id,
            user_id=entity.user_id,
            rev=entity.rev,
            content={"html": old_html, "title": old.get("title", "")},
            text="",
            word_count=old_words,
            reason="auto",
            label="",
            session_id=session_id,
        )
    )


async def push_changes(
    db: AsyncSession, user_id: uuid.UUID, session_id: uuid.UUID | None, changes: list[Change]
) -> list[ChangeResult]:
    # Serialize pushes of this owner: seq values are assigned in commit order.
    # populate_existing: the auth dependency already loaded this row; reread it under the lock.
    user = await db.scalar(
        select(User).where(User.id == user_id).with_for_update().execution_options(populate_existing=True)
    )
    assert user is not None
    seq = user.sync_seq
    now = utcnow()
    results: list[ChangeResult] = []

    ids = [c.id for c in changes]
    existing = {
        e.id: e
        for e in (await db.scalars(select(Entity).where(Entity.id.in_(ids), Entity.user_id == user_id))).all()
    }

    for change in changes:
        entity = existing.get(change.id)
        if entity is None:
            if change.deleted:
                # Deleting something the server never had: nothing to do.
                results.append(ChangeResult(change.id, "ok", rev=0, seq=None))
                continue
            seq += 1
            entity = Entity(
                id=change.id,
                user_id=user_id,
                book_id=change.book_id,
                type=change.type,
                data=change.data or {},
                rev=1,
                seq=seq,
                created_at=now,
                updated_at=now,
                updated_by=session_id,
            )
            db.add(entity)
            existing[change.id] = entity
            results.append(ChangeResult(change.id, "ok", rev=1, seq=seq))
            continue

        if change.base_rev != entity.rev:
            conflict = ChangeResult(change.id, "conflict", rev=entity.rev, seq=entity.seq, current=entity)
            results.append(conflict)
            continue

        if change.deleted and entity.deleted_at is not None:
            results.append(ChangeResult(change.id, "ok", rev=entity.rev, seq=entity.seq))
            continue

        await _maybe_store_version(db, entity, None if change.deleted else change.data, session_id)
        seq += 1
        entity.rev += 1
        entity.seq = seq
        entity.updated_at = now
        entity.updated_by = session_id
        entity.book_id = change.book_id
        if change.deleted:
            entity.deleted_at = now
        else:
            entity.deleted_at = None
            entity.data = change.data or {}
        results.append(ChangeResult(change.id, "ok", rev=entity.rev, seq=seq))

    user.sync_seq = seq
    await db.commit()
    return results


async def sync_head(db: AsyncSession, user_id: uuid.UUID) -> int:
    """The last sequence number assigned for this owner."""
    return int(await db.scalar(select(User.sync_seq).where(User.id == user_id)) or 0)


async def pull_changes(db: AsyncSession, user_id: uuid.UUID, since: int) -> tuple[list[Entity], int, bool]:
    """Changes after `since`, in sequence order, in pages bounded by size."""
    rows = (
        await db.scalars(
            select(Entity)
            .where(Entity.user_id == user_id, Entity.seq > since)
            .order_by(Entity.seq)
            .limit(PULL_PAGE_LIMIT + 1)
        )
    ).all()
    page: list[Entity] = []
    size = 0
    for row in rows[:PULL_PAGE_LIMIT]:
        row_size = len(json.dumps(row.data, ensure_ascii=False)) + 200
        if page and size + row_size > PULL_PAGE_BYTES:
            break
        page.append(row)
        size += row_size
    has_more = len(page) < len(rows)
    cursor = page[-1].seq if page else since
    return page, cursor, has_more

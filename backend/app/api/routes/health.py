from fastapi import APIRouter
from sqlalchemy import text

from app.api.deps import DbDep

router = APIRouter()


@router.get("/health")
async def health(db: DbDep) -> dict[str, str]:
    try:
        await db.execute(text("SELECT 1"))
        db_status = "ok"
    except Exception:  # noqa: BLE001 - report, don't crash the probe
        db_status = "error"
    return {"status": "ok" if db_status == "ok" else "degraded", "db": db_status}

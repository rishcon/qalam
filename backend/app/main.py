import logging
import time

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.api.routes import auth, files, health, sync
from app.core.config import get_settings
from app.core.logging import configure_logging
from app.errors import install_error_handlers

logger = logging.getLogger("qalam")

MUTATING_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(settings.log_level)

    app = FastAPI(
        title="Qalam API",
        version="0.2.0",
        docs_url=None if settings.is_production else "/api/docs",
        redoc_url=None,
        openapi_url=None if settings.is_production else "/api/openapi.json",
    )
    install_error_handlers(app)

    @app.middleware("http")
    async def csrf_and_logging(request: Request, call_next):
        started = time.perf_counter()
        if (
            request.method in MUTATING_METHODS
            and request.url.path.startswith("/api/")
            and not request.headers.get(settings.client_header)
        ):
            return JSONResponse(
                {"error": "CSRF_REJECTED", "message": "Запрос отклонён: отсутствует заголовок клиента."},
                status_code=403,
            )
        response = await call_next(request)
        if request.url.path != "/api/health":
            logger.info(
                "request",
                extra={
                    "method": request.method,
                    "path": request.url.path,
                    "status": response.status_code,
                    "duration_ms": round((time.perf_counter() - started) * 1000, 1),
                },
            )
        response.headers.setdefault("Cache-Control", "no-store")
        return response

    app.include_router(health.router, prefix="/api")
    app.include_router(auth.router, prefix="/api")
    app.include_router(files.router, prefix="/api")
    app.include_router(sync.router, prefix="/api")
    return app


app = create_app()

# Qalam backend

FastAPI + SQLAlchemy 2 (async) + Alembic + Pydantic 2. Python 3.12.

## Разработка

```bash
cd backend
py -3.12 -m venv .venv            # Linux/macOS: python3.12 -m venv .venv
.venv/Scripts/pip install -r requirements-dev.txt   # Linux/macOS: .venv/bin/pip
cp ../.env.example .env           # для локального http: QALAM_COOKIE_SECURE=false
.venv/Scripts/alembic upgrade head          # по умолчанию SQLite ./qalam-dev.db
.venv/Scripts/python -m app.cli create-owner --username author
.venv/Scripts/uvicorn app.main:app --reload --port 8000
```

Frontend (`npm run dev`) проксирует `/api` на `http://127.0.0.1:8000`.
Документация OpenAPI в режиме разработки: http://127.0.0.1:8000/api/docs

## Проверки

```bash
.venv/Scripts/python -m pytest -q     # интеграционные тесты API (SQLite во временной папке)
.venv/Scripts/ruff check . && .venv/Scripts/ruff format --check .
```

## Устройство

```
app/core      конфигурация (переменные QALAM_*), логирование (JSON), пароли и токены
app/db        Base, переносимые типы (JSONB/JSON, UTC-время), движок и сессии
app/models    users, sessions, login_attempts, entities, documents, document_versions, files, writing_stats
app/services  авторизация (лимиты попыток, сессии), файлы (проверка по содержимому)
app/api       маршруты /api/health, /api/auth/*, /api/files
app/cli.py    create-owner, reset-password
alembic/      миграции
```

## Администрирование на сервере

```bash
docker compose exec backend python -m app.cli create-owner --username <логин>
docker compose exec backend python -m app.cli reset-password --username <логин>
```

Пароль вводится интерактивно (или через `QALAM_OWNER_PASSWORD` для автоматизации) и нигде не сохраняется в открытом виде.

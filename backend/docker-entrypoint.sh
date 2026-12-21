#!/bin/sh
set -e
# Apply pending migrations before serving. Alembic is idempotent.
python -m alembic upgrade head
exec uvicorn app.main:app \
  --host 0.0.0.0 --port 8000 \
  --proxy-headers --forwarded-allow-ips="*" \
  --no-access-log

# Qalam

Личная цифровая студия писателя: рукопись, сюжет, персонажи, мир книги, заметки и ИИ-помощник.
Работает на компьютере и телефоне, офлайн, устанавливается как PWA.

- Контекст и правила разработки: [CLAUDE.md](CLAUDE.md)
- Архитектура: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- План и прогресс: [docs/ROADMAP.md](docs/ROADMAP.md), [docs/PROGRESS.md](docs/PROGRESS.md)

## Быстрый старт (разработка)

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
npm run check        # typecheck + lint + unit-тесты
npx playwright install chromium && npx playwright test   # e2e
```

Бэкенд: [backend/README.md](backend/README.md).

## Развёртывание (Ubuntu, Docker)

Требуется Docker Engine с плагином Compose.

```bash
git clone <репозиторий> qalam && cd qalam
cp .env.example .env && nano .env        # задать POSTGRES_PASSWORD и прочее
docker compose up -d --build             # db, backend (миграции применяются при старте), web
docker compose exec backend python -m app.cli create-owner --username <логин>
curl http://127.0.0.1:8080/healthz && curl http://127.0.0.1:8080/api/health
```

Контейнер `web` по умолчанию слушает `127.0.0.1:8080`, чтобы не конфликтовать с другими сайтами на сервере.
HTTPS — через прокси уровня хоста (nginx/Caddy с сертификатом Let's Encrypt), проксирующий домен на `127.0.0.1:8080`,
или через блок `listen 443` в `infrastructure/nginx/qalam.conf`. Cookie сессии помечена `Secure`, поэтому вход работает только по HTTPS
(для локальной проверки по http задайте `QALAM_COOKIE_SECURE=false`).

Все сервисы имеют `restart: unless-stopped` и поднимаются после перезагрузки сервера вместе с Docker.

Обновление:

```bash
git pull && docker compose up -d --build   # миграции применяются автоматически
```

Резервное копирование и восстановление — этап 6 (см. ROADMAP).

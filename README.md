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

## Развёртывание: Vercel + Neon (основной вариант)

Один проект Vercel из двух сервисов (`vercel.json` → `services`): `web` — сборка `frontend/`, раздаётся CDN; `api` — FastAPI из `backend/`, работает как Vercel Function на `/api/*`.
Зависимости функции Vercel берёт из `backend/pyproject.toml` — при добавлении библиотеки обновлять и его, и `backend/requirements.txt` (тест проверяет совпадение).
База — PostgreSQL в Neon (интеграция Vercel Marketplace), файлы — приватный Vercel Blob.

Первичная настройка (однократно):

```bash
npx vercel login                      # вход в аккаунт Vercel (в браузере)
npx vercel link                       # создать/связать проект с этой папкой
# В панели Vercel → проект → Storage: подключить Neon (Postgres, регион Frankfurt — как у функции, fra1)
# и создать Blob store с доступом Private.
npx vercel --prod                     # развернуть; production-сборка сама применяет миграции
```

Создание владельца (однократно, после первого деплоя). Строку подключения скопировать в Neon Console
(Connection string, без pooler) — она вводится только в своём терминале и никуда не сохраняется:

```powershell
cd backend
$env:QALAM_DATABASE_URL = Read-Host 'Строка подключения Neon'
.venv\Scripts\python -m app.cli create-owner --username <логин>
Remove-Item Env:QALAM_DATABASE_URL
```

Обновление: `git push` (если репозиторий подключён к Vercel) или `npx vercel --prod`.
Миграции схемы БД применяются автоматически при сборке production-деплоя; если миграция не прошла, сборка падает и продолжает работать предыдущая версия.

Ограничения платформы, учтённые в коде: тело запроса функции ≤ 4,5 МБ (загрузки ограничены 4 МБ, изображения уменьшаются на клиенте), функции без постоянного диска (файлы в Blob), пул соединений Neon (подготовленные выражения отключены).

## Альтернатива: свой сервер (Docker)

`docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile` и `infrastructure/nginx/qalam.conf` сохранены для развёртывания на собственном сервере:

```bash
cp .env.example .env && nano .env        # задать POSTGRES_PASSWORD
docker compose up -d --build
docker compose exec backend python -m app.cli create-owner --username <логин>
```

Контейнер `web` слушает `127.0.0.1:8080`; HTTPS — через прокси уровня хоста.

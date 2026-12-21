# API

Статус: реализованы `/api/health`, `/api/auth/*` (кроме `telegram`), `/api/files` (этап 2), `/api/sync/*`. Остальное — проект. Базовый префикс — `/api`. Формат — JSON, ошибки:

```json
{ "error": "CODE", "message": "Человекочитаемое описание на русском" }
```

Аутентификация — cookie `qalam_session` (HttpOnly, Secure, SameSite=Lax). Все изменяющие запросы (POST/PUT/PATCH/DELETE) должны содержать заголовок `X-Qalam-Client: web` (или `telegram`) — защита от CSRF. Публичны только `GET /api/health` и `POST /api/auth/login`.

## Служебное

| Метод | Путь | Описание |
|---|---|---|
| GET | /api/health | `{status, db}` — для health check Docker/Nginx |

## Авторизация

| Метод | Путь | Тело / ответ |
|---|---|---|
| POST | /api/auth/login | `{username, password, device_name?}` → `{user}` + cookie. 429 при превышении лимита попыток (`Retry-After`) |
| POST | /api/auth/logout | отзывает текущую сессию |
| GET | /api/auth/me | `{user: {id, username, settings}}` или 401 |
| POST | /api/auth/password | `{current_password, new_password}`; отзывает все остальные сессии |
| GET | /api/auth/sessions | список активных сессий `{id, device_name, user_agent, ip, created_at, last_seen_at, current}` |
| DELETE | /api/auth/sessions/{id} | отозвать сессию |
| POST | /api/auth/telegram | `{init_data}` — вход из Telegram Mini App (проверка подписи initData, этап 8) |

## Синхронизация (этап 5)

| Метод | Путь | Описание |
|---|---|---|
| GET | /api/sync/pull?since={seq} | изменения после курсора по возрастанию `seq`, страница до 500 записей / ~2,5 МБ: `{records: [Record], cursor, head, has_more}`. Удалённые записи приходят с `deleted: true` и последними данными |
| POST | /api/sync/push | `{changes: [{id, type, book_id, base_rev, deleted, data}]}` (до 500) → `{results: [{id, status: "ok" \| "conflict", rev, seq, current?: Record}], head}` |

`Record` = `{id, type, book_id, rev, seq, deleted, data, updated_at}`. `id` — ключ `<bookId>|<тип>|<id>`, `log|<дата>` или `settings`; `type` — `book`, `part`, `chapter`, `character`, `storyline`, `story_node`, `story_edge`, `timeline_event`, `world_article`, `world_connection`, `note`, `settings`, `writing_log`.
Правила: `base_rev` должен совпадать с текущей ревизией (0 — новый объект), иначе `conflict` с серверной копией в `current`, данные сервера не меняются. Удаление — мягкое; удаление неизвестного объекта — `ok` с `rev: 0`. Ошибки: `SYNC_UNKNOWN_TYPE`, `SYNC_DUPLICATE_ID`, `SYNC_NO_DATA` (422).

## Книги и рукопись (этапы 2–3)

REST-обёртки над хранилищем для операций, которым нужен сервер:

| Метод | Путь | Описание |
|---|---|---|
| GET | /api/books | список книг (без содержимого) |
| GET | /api/books/{id}/export?format=docx\|pdf\|epub\|md\|txt | экспорт рукописи (этап 6) |
| GET | /api/books/{id}/backup | полный экспорт проекта (zip: JSON + файлы) |
| POST | /api/books/import | импорт резервной копии (проверка формата, dry-run с отчётом) |
| GET | /api/documents/{id}/versions | история версий |
| GET | /api/documents/{id}/versions/{vid} | содержимое версии |
| POST | /api/documents/{id}/versions | ручной снимок `{label}` |
| POST | /api/documents/{id}/versions/{vid}/restore | восстановить (текущая версия сохраняется) |
| GET | /api/trash | корзина |
| POST | /api/trash/{id}/restore | восстановить объект |

## Файлы

| Метод | Путь | Описание |
|---|---|---|
| POST | /api/files | multipart `file`, `book_id?` → `{id, url, mime, size, width, height}`. Лимиты: изображения 15 МБ, аудио 50 МБ, документы 25 МБ |
| GET | /api/files/{id} | содержимое (с проверкой сессии) |

## Поиск и статистика (этап 6)

| Метод | Путь | Описание |
|---|---|---|
| GET | /api/books/{id}/search?q= | поиск по рукописи, персонажам, сюжету, событиям, энциклопедии, заметкам; фрагменты с подсветкой |
| GET | /api/stats?book_id=&from=&to= | дневная статистика слов и времени |

## ИИ (этап 7)

| Метод | Путь | Описание |
|---|---|---|
| GET | /api/ai/status | `{available, model, reason?}` |
| GET | /api/ai/models | модели OpenRouter с ценами |
| POST | /api/ai/chat | SSE-поток. `{mode, book_id, messages, context: {selection?, scene_ids?, chapter_ids?, character_ids?, article_ids?, note_ids?, whole_book?}}`. События: `delta`, `sources`, `suggestion`, `usage`, `done`, `error`. Отмена — закрытие соединения |
| GET | /api/ai/usage | токены и стоимость по дням |
| GET/POST/PATCH | /api/books/{id}/facts | память книги (подтверждённые и предложенные факты) |

## Резервное копирование (этап 6)

| Метод | Путь | Описание |
|---|---|---|
| GET | /api/backups | список серверных копий |
| POST | /api/backups | создать копию сейчас |

Восстановление из серверной копии — только CLI на сервере (`infrastructure/scripts/restore.sh`), чтобы исключить случайную перезапись из браузера.

# База данных

Статус: таблицы `users`, `sessions`, `login_attempts`, `entities`, `documents`, `document_versions`, `files`, `writing_stats` созданы миграцией `0001` (этап 2); миграция `0002` — `users.sync_seq` и ключи сущностей до 255 символов (синхронизация). Синхронизация пишет в `entities` и `document_versions`; `documents` и `writing_stats` пока не используются (этапы 3 и 6). Таблицы ИИ и Telegram — проект. Клиентская схема (IndexedDB) — в конце документа.

СУБД: PostgreSQL 16 (прод), SQLite (тесты). Миграции — Alembic (`backend/alembic`).
Время — `timestamptz` (UTC). Идентификаторы сущностей книги — строки, генерируемые клиентом (`ch-…`, `char-…`), что позволяет создавать объекты офлайн.

## Учётная запись и безопасность

### users
| Поле | Тип | Примечание |
|---|---|---|
| id | uuid PK | |
| username | text unique | логин владельца |
| password_hash | text | argon2id |
| settings | jsonb | настройки приложения (тема, редактор, модель ИИ…) |
| telegram_user_id | bigint unique null | привязанный Telegram-аккаунт |
| sync_seq | bigint | последний выданный номер изменения; строка блокируется на время push |
| created_at, password_changed_at | timestamptz | |

### sessions
| Поле | Тип | Примечание |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK users | |
| token_hash | text unique | SHA-256 от токена из cookie |
| device_name, user_agent, ip | text | для списка активных сессий |
| created_at, last_seen_at, expires_at | timestamptz | скользящее продление |
| revoked_at | timestamptz null | |

### login_attempts
`id`, `username`, `ip`, `success bool`, `created_at`. Индексы `(ip, created_at)`, `(username, created_at)`. Очищается от записей старше 30 дней.

## Содержимое книг

### entities — универсальное хранилище объектов
| Поле | Тип | Примечание |
|---|---|---|
| id | varchar(255) PK | ключ записи синхронизации: `<bookId>\|<тип>\|<id>`, `log\|<дата>`, `settings` |
| user_id | uuid FK users | |
| book_id | text null | для `type='book'` равен `id` |
| type | text | `book`, `part`, `chapter`, `character`, `storyline`, `story_node`, `story_edge`, `timeline_event`, `world_article`, `world_connection`, `note`, `settings`, `writing_log` |
| data | jsonb | поля объекта (валидируются Pydantic-схемой типа) |
| rev | int | ревизия объекта, +1 при каждом изменении |
| seq | bigint | глобальная последовательность изменений (курсор pull) |
| created_at, updated_at | timestamptz | |
| deleted_at | timestamptz null | мягкое удаление → корзина |
| updated_by | uuid null | сессия-источник изменения |

Индексы: `(user_id, seq)`, `(user_id, book_id, type)`, `(user_id, deleted_at)`.
Поиск (Postgres): генерируемый `tsvector` по заголовкам/текстовым полям + GIN.

### documents — текст рукописи
| Поле | Тип | Примечание |
|---|---|---|
| entity_id | text PK FK entities | глава или сцена |
| user_id, book_id | | |
| content | jsonb | Tiptap/ProseMirror JSON (канонический формат) |
| text | text | производный plain text (поиск, ИИ, подсчёт) |
| word_count, char_count | int | |
| rev | int | ревизия текста (строгая проверка при push) |
| updated_at | timestamptz | |

### document_versions — история версий
`id uuid`, `entity_id`, `user_id`, `rev`, `content jsonb`, `text`, `word_count`, `reason` (`auto` | `manual` | `restore` | `conflict` | `import`), `label`, `session_id`, `created_at`.
Сейчас пишется синхронизацией: прежний текст главы (`content = {html, title}`, `reason = auto`) перед заменой — не чаще раза в 10 минут — и всегда перед удалением или потерей более 30 % слов. Политика прореживания (плотно за сутки, далее по часу и по дню) — этап 3.

### files
`id uuid`, `user_id`, `book_id null`, `sha256`, `mime`, `size`, `kind` (`image` | `audio` | `document`), `original_name`, `width`, `height`, `duration`, `created_at`, `deleted_at`. Путь на диске вычисляется из `sha256`.

### writing_stats
PK `(user_id, book_id, date)`: `words_added`, `words_deleted`, `active_seconds`. Пишется на сервере при применении изменений документов (дельта слов) и из отчётов активности клиента.

## ИИ и память книги (этап 7)

### ai_requests
`id`, `user_id`, `book_id`, `mode`, `model`, `prompt_tokens`, `completion_tokens`, `cost_usd numeric`, `status` (`ok` | `cancelled` | `error`), `created_at`.

### book_facts
`id`, `book_id`, `kind` (`character` | `event` | `rule` | `relation` | `open_thread`), `statement`, `subject_ids text[]`, `sources jsonb` (ссылки на документы и позиции), `status` (`confirmed` автором | `suggested` моделью), `embedding vector null` (pgvector, если доступен), `created_at`, `updated_at`.

## Telegram (этап 8)

Привязка — `users.telegram_user_id`. Входящие материалы — сущности `note` с `kind='inbox'`, вложения — `files` (оригинал голосового сообщения + расшифровка в `data.transcript`).

---

## Клиент: IndexedDB `qalam-studio-db` (версия 2) — реализовано

| Store | Ключ | Значение |
|---|---|---|
| workspace | `primary` | `QalamPersistedState` (`version`, `books`, `writingLogs`, `settings`, `savedAt`, `syncMeta`: курсор pull, `shadow` — ревизия и хеш каждой записи на сервере, `orphans` — записи, пришедшие раньше своей книги) |
| snapshots | `id` (индекс `byCreatedAt`) | страховочные копии `workspace` (5 последних) |
| ui | — | зарезервировано (UI-состояние перенесено в localStorage) |

localStorage: `qalam-ui-state` (UI), `qalam-emergency-state` (аварийная копия до успешной записи в IndexedDB).

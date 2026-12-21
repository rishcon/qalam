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

Бэкенд, развёртывание и резервное копирование описываются по мере реализации этапов (см. ROADMAP).

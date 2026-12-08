# CLAUDE.md

Guidance for AI coding agents working in this repository.

## Project

TripPilot — AI Travel Companion for exploring Tamil Nadu. Monorepo with `frontend/` (React SPA)
and `backend/` (FastAPI), run together by `compose.yaml` (db → backend → frontend/Nginx).
Current state: **Phase 1 foundation only**. Destinations, chatbot, auth and Gemini/RAG are not
built yet — don't add them unless the task asks for it.

## Commands

```bash
# Full stack
docker compose up -d --build          # app on http://localhost:8080, API docs at /api/docs
docker compose ps                     # all three services should be (healthy)

# Frontend (cd frontend)
npm run lint && npm run typecheck && npm run build
npm run dev                           # Vite on :5173, proxies /api → localhost:8000

# Backend (cd backend; venv at backend/.venv)
.venv/bin/ruff check . && .venv/bin/ruff format --check .
.venv/bin/pytest                      # integration tests skip without PostgreSQL
```

Run every check above before calling a change done; never report a check as passing without
running it.

## Conventions

### Backend
- Layering: `api/routes` (HTTP only) → `services` (logic) → `repositories` (SQL) → `db`.
  Routes stay thin; no SQL in routes or services.
- Every router is registered in `app/api/router.py` and served under `/api` (Nginx routes by
  that prefix — don't add routes outside it).
- Configuration only through `app/core/config.py` `Settings`. Read it via the `SettingsDep`
  dependency (which uses `app.state.settings`), not by calling `get_settings()` in routes.
  Secrets are `SecretStr`.
- Database: psycopg 3 with a pool (`app/db/database.py`), accessed via `DatabaseDep`. Use
  parameterised queries only (`conn.execute(sql, params)`), never string formatting.
- Request/response bodies are Pydantic models in `app/schemas/`.
- Tests build the app with `create_app(settings=..., database=FakeDatabase())`; mark tests that
  need PostgreSQL with `@pytest.mark.integration`.
- Python 3.12, ruff for lint + format (line length 100).

### Frontend
- Feature code goes in `src/features/<feature>/` (slice + feature components). Register
  reducers in `src/app/store.ts`; use `useAppDispatch`/`useAppSelector` from `@/hooks/store`.
- All HTTP goes through `src/services/apiClient.ts` (relative `/api` base); one service module
  per backend area. Keep API types in `src/types/` in sync with `backend/app/schemas/`.
- Routes are declared in `src/app/router.tsx` (React Router, data router). Page components live
  in `src/pages/`, shells in `src/layouts/`.
- Styling: Tailwind CSS v4 (CSS-first config in `src/index.css`, brand colours `brand-*`,
  `saffron-*`). Import with the `@/` alias.
- TypeScript is pinned to ~6.0 because typescript-eslint doesn't support TS 7 yet.

## Rules
- Never commit secrets. `.env` is git-ignored; add new variables to `.env.example` with a
  placeholder and to `Settings`.
- Don't publish the backend or database ports in `compose.yaml`; local overrides go in the
  git-ignored `compose.override.yaml`.
- Reference repositories (e.g. Gradworthy) are read-only.

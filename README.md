# TripPilot — AI Travel Companion

TripPilot helps visitors explore Tamil Nadu through destination discovery and an AI-powered travel
chatbot. This repository is at **Phase 1: project foundation** — the frontend, API, database and
infrastructure are wired together; product features come next.

| Layer          | Stack                                                                   |
| -------------- | ----------------------------------------------------------------------- |
| Frontend       | React 19, TypeScript, Vite, Redux Toolkit, React Router, Tailwind CSS 4 |
| Backend        | Python 3.12, FastAPI, Pydantic (v2 + pydantic-settings), Uvicorn        |
| Database       | PostgreSQL 17 via psycopg 3 (connection pool)                           |
| Infrastructure | Docker Compose, Nginx (SPA hosting + `/api` reverse proxy)              |
| Planned        | Google Gemini with retrieval-augmented generation (RAG)                 |

## Architecture

```
browser ──► frontend (Nginx :80, published on 127.0.0.1:${APP_PORT:-8080})
              ├── /          → built React SPA (index.html fallback for client routes)
              └── /api/*     → backend (FastAPI/Uvicorn :8000, internal only)
                                   └── db (PostgreSQL :5432, internal only)
```

Every API route lives under `/api`, so one origin serves both the app and the API (no CORS needed
in the default setup).

## Quick start (Docker)

Prerequisites: Docker with Compose v2.

```bash
cp .env.example .env          # then set a strong POSTGRES_PASSWORD
docker compose up -d --build
```

| URL                                    | What                                       |
| -------------------------------------- | ------------------------------------------ |
| http://localhost:8080                  | Web app                                    |
| http://localhost:8080/api/health       | Health report incl. database (503 if down) |
| http://localhost:8080/api/health/live  | Liveness only (no dependencies)            |
| http://localhost:8080/api/docs         | Swagger UI (`ENABLE_API_DOCS=true`)        |
| http://localhost:8080/api/openapi.json | OpenAPI schema                             |

Useful commands:

```bash
docker compose ps                     # service health
docker compose logs -f backend        # follow API logs
docker compose exec db psql -U trippilot trippilot
docker compose down                   # stop (add -v to also delete the database volume)
```

## Local development (without Docker for the app)

**Backend** (needs a reachable PostgreSQL; set `POSTGRES_*` in `.env` — the backend reads
`backend/.env` or the environment):

```bash
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload            # http://localhost:8000/api/docs
```

To use the Compose database from the host, publish its port in a git-ignored
`compose.override.yaml`:

```yaml
services:
  db:
    ports: ["127.0.0.1:5432:5432"]
```

**Frontend** (Node 24+):

```bash
cd frontend
npm install
npm run dev                              # http://localhost:5173, proxies /api → :8000
```

## Quality checks

```bash
# Frontend
cd frontend
npm run lint          # ESLint (typescript-eslint, react-hooks, react-refresh)
npm run typecheck     # tsc -b
npm run build         # typecheck + production build

# Backend
cd backend
ruff check . && ruff format --check .
pytest                # unit tests; integration tests auto-skip without PostgreSQL
```

Run the whole backend suite, including database integration tests, against the Compose database:

```bash
docker compose run --rm --no-deps --user root -v "$PWD/backend:/src" -w /src backend \
  sh -c "pip install -q -r requirements-dev.txt && pytest -p no:cacheprovider"
```

## Configuration

All configuration comes from environment variables — see [`.env.example`](.env.example). The
backend loads them through `app/core/config.py` (`Settings`). Secrets never go in source control:
`.env` is git-ignored and `POSTGRES_PASSWORD` is required by Compose.

| Variable                                       | Default        | Notes                              |
| ---------------------------------------------- | -------------- | ---------------------------------- |
| `ENVIRONMENT`                                  | `development`  | development/test/staging/production |
| `LOG_LEVEL`                                    | `INFO`         |                                    |
| `ENABLE_API_DOCS`                              | `true`         | Disable in production if preferred |
| `CORS_ORIGINS`                                 | _(empty)_      | Comma-separated origins            |
| `APP_PORT`                                     | `8080`         | Host port for Nginx                |
| `POSTGRES_DB` / `POSTGRES_USER`                | `trippilot`    |                                    |
| `POSTGRES_PASSWORD`                            | —              | **Required**                       |
| `POSTGRES_HOST` / `POSTGRES_PORT`              | `localhost`/`5432` | Compose overrides host to `db` |

## Project structure

```
trippilot/
├── frontend/            React SPA + Nginx image
│   ├── src/
│   │   ├── app/         store, router, root component
│   │   ├── assets/      static assets imported by code
│   │   ├── components/  shared presentational components
│   │   ├── features/    feature slices (state + feature UI), e.g. features/health
│   │   ├── hooks/       typed Redux hooks and shared hooks
│   │   ├── layouts/     page shells
│   │   ├── pages/       route-level components
│   │   ├── services/    API client + endpoint modules
│   │   ├── types/       shared TypeScript types (API contracts)
│   │   └── utils/       pure helpers
│   ├── Dockerfile       multi-stage: Node build → Nginx
│   └── nginx.conf       SPA fallback, /api proxy, caching, security headers
├── backend/             FastAPI service
│   ├── app/
│   │   ├── api/         routers (routes/) and dependencies
│   │   ├── core/        settings and logging
│   │   ├── db/          connection pool and checks
│   │   ├── models/      domain models (Phase 2+)
│   │   ├── repositories/ data access (Phase 2+)
│   │   ├── schemas/     Pydantic request/response models
│   │   ├── services/    business logic
│   │   └── main.py      app factory
│   ├── tests/
│   └── Dockerfile
├── compose.yaml
└── .env.example
```

## Roadmap

- **Phase 1** — project foundation ✅
- Destination discovery (data model, migrations, API, UI)
- AI travel chatbot (Gemini + RAG over destination content)
- Authentication

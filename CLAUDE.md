# CLAUDE.md

Guidance for AI coding agents working in this repository.

## Project

TripPilot — AI Travel Companion for exploring India. Monorepo with `frontend/` (React SPA)
and `backend/` (FastAPI), run together by `compose.yaml` (db → backend → frontend/Nginx).
**Phases 1–11** provide the project foundation, PostgreSQL migrations, destination API,
destination discovery site, catalog-backed Travel Buddy with optional Gemini synthesis,
username accounts with PostgreSQL-backed sessions, private bookmarks, and trip itineraries with
optional Gemini drafting and sharing.
**Phases 12–23** add saved Buddy conversations, dates and checklists, road routes,
collaboration, read-only offline copies for owners and accepted collaborators, and
in-trip nationwide destination search with quick add, mode-aware travel estimates, day schedules,
shared expense tracking, custom splits, repayment history and calendar export.

## Commands

```bash
# Full stack
docker compose up -d --build          # app on http://localhost:8080, API docs at /api/docs
docker compose ps                     # all three services should be (healthy)

# Frontend (cd frontend)
npm run lint && npm run typecheck && npm run build
npm test                             # Playwright against the Compose stack on :8080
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
- Put schema changes in new numbered SQL files under `app/db/migrations/`. Keep applied files
  immutable. The startup transaction applies migrations, records checksums and seeds the catalog
  while holding a PostgreSQL advisory lock.
- Update Tamil Nadu content in `app/data/destinations.json` or the nationwide starter guides in
  `app/data/india-destinations.json`. Startup matches records by canonical
  slug and refreshes aliases and highlights for those records. Renaming or removing a bundled
  slug requires a migration for existing databases.
- `GET /api/destinations` defaults to Tamil Nadu, accepts `state` to select another region,
  and accepts `state=all` to list or search across all supported regions.
  `GET /api/destinations/states` lists the supported regions. Use optional `q` for case-insensitive,
  whitespace-normalized name, slug and alias search. `GET /api/destinations/{slug}` fetches one
  record by canonical slug. Maintain the OpenAPI metadata in the destination router.
- `POST /api/buddy/chat` answers from the existing destination service. Keep alias matching
  and topic selection in `app/services/buddy.py`, and return canonical slugs for guide links.
- Account session cookies are HTTP-only and scoped to the API. Keep the catalog and Buddy
  available to guests.
- Saved destination routes use the current session’s account ID. The saved list spans all
  regions and bookmark mutations require the same request header as account mutations.
- Trip routes are account-scoped. Replace ordered stops and update the trip revision in the
  same transaction. Reject stale revisions before making any changes.
- Keep the full expense ledger private and online. Private print can optionally show a summary.
  Public links may include only the SharedBudget fields when the owner enables share_budget.
  Default to false, reset on revocation and never add financial data to offline downloads.
  Owners and accepted editors write under the trip lock using the independent expense revision.
  Accepted viewers can read. Store exact shares in paise and percentage shares in basis points
  in participant order. Allocate extra paise in participant order for equal splits and by largest
  remainder for percentages. Never add route estimates or repayments to recorded expenses.
  Validate repayments against locked balances. Preserve payment history on expense replacement.
- Trip schedules use the existing trip revision. Day start times align with itinerary days,
  and visit durations travel with individual stops when moved. Only private trip responses
  include the new schedule inputs. Use recorded route or manual travel durations to derive
  arrival times. Keep unknown times visible when required inputs are missing.
- Generate calendar files locally from private trips and saved copies. Reuse buildDaySchedule
  with matching route data, interpret timed visits in India Standard Time and export untimed
  stops as all-day entries. Keep notes, finances, account data and share links out of exports.
  Preserve UTF-8 characters when folding iCalendar lines at 75 octets.
- Transport settings use the same revision and write lock as itinerary edits. A leg override
  is scoped to the two ordered destination slugs and their itinerary days. Prune overrides when
  the pair ceases to be consecutive. Assign cross-day legs to their arrival day and keep
  transport settings private. Keep straight-line fallback values distinct from network routes.
- Offline trip downloads live in IndexedDB and never grant server access. Only fall back
  when disconnected. Recheck access before saving or refreshing. Reconcile downloads against
  the complete authenticated trip list on reconnect. If that endpoint becomes paginated or
  filtered, fetch all accessible IDs before pruning. Keep API responses, public share pages
  and map tiles out of the service worker cache. Test offline reloads against the Compose build.
- Trip drafts use canonical catalog stops and remain transient until the traveler saves a trip.
  Apply saved-only filters before any provider call, and validate that every returned slug
  came from the destination candidates sent to Gemini.
- Trip sharing is off by default. Only the owner can manage the link. The public resolver
  accepts the token in a request body and returns the public itinerary without account data.
- Request/response bodies are Pydantic models in `app/schemas/`.
- Tests build the app with `create_app(settings=..., database=FakeDatabase())`; mark tests that
  need PostgreSQL with `@pytest.mark.integration`. Destination integration tests use a disposable
  schema and require permission to create schemas.
- Python 3.12, ruff for lint + format (line length 100).

### Frontend
- Feature code goes in `src/features/<feature>/` (slice + feature components). Register
  reducers in `src/app/store.ts`; use `useAppDispatch`/`useAppSelector` from `@/hooks/store`.
- All HTTP goes through `src/services/apiClient.ts` (relative `/api` base); one service module
  per backend area. Keep API types in `src/types/` in sync with `backend/app/schemas/`.
- Routes are declared in `src/app/router.tsx` (React Router, data router). Page components live
  in `src/pages/`, shells in `src/layouts/`.
- Destination queries use Redux Toolkit Query with `destinationService.ts` and the shared API
  client. Keep search and collection selections in the URL. Use API data for destination content.
- Keep photo author, source and license details in `src/assets/photos/credits.json`. Home and
  destination guides link to the photographer and license beside the image.
- Styling: Tailwind CSS v4 (CSS-first config in `src/index.css`, brand colours `brand-*`,
  `saffron-*`). Import with the `@/` alias.
- TypeScript is pinned to ~6.0 because typescript-eslint doesn't support TS 7 yet.

## Rules
- Never commit secrets. `.env` is git-ignored; add new variables to `.env.example` with a
  placeholder and to `Settings`.
- Don't publish the backend or database ports in `compose.yaml`; local overrides go in the
  git-ignored `compose.override.yaml`.
- Reference repositories (Gradworthy and Tamil Nadu Travel Buddy) are read-only.

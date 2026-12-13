# TripPilot — AI Travel Companion

TripPilot helps visitors explore India. It provides 59 searchable destination guides, including 15 in Tamil Nadu,
English and Tamil place names, photography, and a catalog-backed Travel Buddy with optional
Gemini synthesis.

Travelers can create a username-based account. Destination guides and Travel Buddy also work
without an account.

| Layer          | Stack                                                                   |
| -------------- | ----------------------------------------------------------------------- |
| Frontend       | React 19, TypeScript, Vite, Redux Toolkit, React Router, Tailwind CSS 4 |
| Backend        | Python 3.12, FastAPI, Pydantic (v2 + pydantic-settings), Uvicorn        |
| Database       | PostgreSQL 17 via psycopg 3 (connection pool)                           |
| Infrastructure | Docker Compose, Nginx (SPA hosting + `/api` reverse proxy)              |
| AI             | Google Gen AI SDK and PostgreSQL catalog retrieval                      |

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
| http://localhost:8080/destinations     | Search and browse the destination catalog |
| http://localhost:8080/buddy            | Catalog-backed travel chat                |
| http://localhost:8080/api/health       | Health report incl. database (503 if down) |
| http://localhost:8080/api/health/live  | Liveness only (no dependencies)            |
| http://localhost:8080/api/destinations | Destination list and search               |
| http://localhost:8080/api/docs         | Swagger UI (`ENABLE_API_DOCS=true`)        |
| http://localhost:8080/api/openapi.json | OpenAPI schema                             |

Useful commands:

```bash
docker compose ps                     # service health
docker compose logs -f backend        # follow API logs
docker compose exec db psql -U trippilot trippilot
docker compose down                   # stop (add -v to also delete the database volume)
```

## Destination API

| Endpoint | Returns |
| --- | --- |
| `GET /api/destinations` | Tamil Nadu destinations in English-name order |
| `GET /api/destinations?q=Kovai` | Matching destinations, or `[]` when there are no matches |
| `GET /api/destinations?state=kerala&q=Alleppey` | Alias search scoped to Kerala |
| `GET /api/destinations?state=all&q=Alleppey` | Nationwide search across all supported states and territories |
| `GET /api/destinations/states` | All 28 states and 8 union territories |
| `GET /api/destinations/coimbatore` | One destination across all regions by canonical slug, or HTTP 404 |

Open **States & Territories** beside **Destinations** to choose a region from the `/states` directory.
Home and Destinations share the selection, including through links and reloads, for example `/?state=kerala` and
`/destinations?state=kerala`.
The nationwide starter guides cover key attractions. The editorial collections focus on Tamil
Nadu. [Ministry of Tourism state directory](https://www.prod.incredibleindia.gov.in/content/incredible-india-v2/en/destinations/states.html)

Each guide includes a state slug, name, district, description, aliases, and highlight lists.
Tamil names and visiting seasons are included where available.

Search matches literal substrings of the English name, Tamil name, slug or aliases. It ignores
case and normalizes surrounding and repeated whitespace. For example, `q=Kovai` finds
Coimbatore and `q=Cape%20Comorin` finds Kanyakumari. Search terms must contain non-whitespace
text, have at most 100 characters and contain no NUL characters. Slugs use lowercase ASCII letters
and digits, optionally separated by single hyphens, and have at most 100 characters. Invalid input
returns HTTP 422. A database connection failure returns HTTP 503.

## AI Travel Buddy

Open **Travel Buddy** in the bottom corner or go to `/buddy`. Both views share a conversation
and draft while you browse. Select a follow-up to send it, stop a response to retry it later,
or select **New chat** to clear your conversation. Press Enter to send or Shift+Enter for a new line.

`POST /api/buddy/chat` accepts a JSON body with a `message` of up to 500 characters.
For example, `{"message":"What should I do in Trichy?"}` returns a short answer and guide
references keyed by canonical destination slug. The `/buddy` page links those references to
the destination guides. It sends `previous_destination_slug` after an answer about one place
or `previous_destination_slugs` for up to five places. A short question such as “What about
food?” can reuse that context.

The response includes `message` and `guides`. Each guide has a canonical `slug`, a `name`, and
`sections` containing `title` and `items`. Guide links point to `/destinations/{slug}`. Optional
`suggested_topics` list follow-ups with supporting information in the guides.

Buddy searches the nationwide PostgreSQL catalog and matches English and Tamil names and aliases.
Ask “Where should I go in Kerala?” for a few guides from a region or name destinations to compare.
For a comparison, Buddy gives each matched destination a turn when filling the model context.

Buddy also responds to greetings, common small talk, and general itinerary planning questions.
A social reply has an empty `guides` array and can include `preserve_destination_context: true`
so the chat can keep the previous destination for the next travel question.

With Gemini enabled, the backend sends the current question and bounded guide excerpts to the Gemini
Developer API using the Google Gen AI SDK. It validates the structured JSON and the model’s section
references. Guide names, slugs, and displayed source sections come from the retrieved catalog.
Clear evidence gaps get a clarification or a catalog-gap message. Suggested visiting seasons
describe typical travel conditions. Live weather, ticket prices, and opening hours require current
information from elsewhere.

The rules-based answer is used when Gemini is disabled or has no key, the context limits cannot
cover the destinations, or the model call fails, times out, is rate-limited, or returns invalid
output. The app starts without credentials. Guest conversation history stays in memory until you
start a new chat, reload, or leave the app. Signed-in travelers can save and resume conversations
in PostgreSQL, including guide links and destination follow-up context, with rename, delete, and
idempotent turn retries.

| Endpoint | Behavior |
| --- | --- |
| `POST /api/buddy/chat` | Stateless Travel Buddy reply for guests and quick queries |
| `GET /api/buddy/conversations` | List the signed-in account’s saved Buddy conversations |
| `POST /api/buddy/conversations` | Start a saved conversation and persist its first turn |
| `GET /api/buddy/conversations/{id}` | Load a saved conversation and its ordered turns |
| `POST /api/buddy/conversations/{id}/turns` | Ask a follow-up question and persist the completed turn |
| `PATCH /api/buddy/conversations/{id}` | Rename a saved conversation |
| `DELETE /api/buddy/conversations/{id}` | Delete a saved conversation and its turns |

To enable Gemini, set `BUDDY_GEMINI_ENABLED=true` and add `GEMINI_API_KEY` to the git-ignored
`.env` used by Compose (or the backend environment for local development), then run
`docker compose up -d backend` to apply environment changes to an existing build. The key is passed
only to the backend. TripPilot logs fallback reasons without the key, question, or provider output.
[Google Gen AI SDK structured JSON](https://googleapis.github.io/python-genai/#json-response-schema)

## Accounts

Open `/login` to sign in or follow **Create an account**. When signed in, use **Sign out** next
to **AI Travel Buddy** or on the account page to open the sign-out confirmation.
Usernames are case-insensitive and use 3–32 ASCII letters, digits, or underscores. New
passwords require at least 8 characters.
The homepage sends signed-out visitors to `/login`. Use **Continue as a guest** to open the
public destination catalog. Sign-in, registration, and sign-out use a standalone layout.

| Endpoint | Behavior |
| --- | --- |
| `POST /api/auth/register` | Create an account from `username` and `password` |
| `POST /api/auth/login` | Verify credentials and set a session cookie |
| `GET /api/auth/me` | Return the signed-in username or HTTP 401 |
| `POST /api/auth/logout` | Revoke the session and clear the cookie |

Account POST requests from the SPA include `X-TripPilot-Auth: 1`. Browsers require a successful
CORS preflight for cross-origin requests with that header. The session cookie is HTTP-only,
SameSite Strict, and scoped to `/api`. PostgreSQL stores Argon2id password hashes and SHA-256
digests of opaque session tokens. Signing in again rotates the browser’s session. Signing out
revokes the session on the server. Nginx rate-limits sign-in and registration by client IP.

The default HTTP Compose setup is for local development. Use HTTPS for staging and production,
where secure cookies are enforced. Account recovery is future work.

## Saved destinations

Signed-in travelers can save a place from a destination card or guide. The **Saved** tab
shows the account’s bookmarks from all regions, with the most recently saved places first.
Bookmarks persist in PostgreSQL across sign-ins and devices.

| Endpoint | Behavior |
| --- | --- |
| `GET /api/saved-destinations` | List the signed-in account’s saved destinations |
| `PUT /api/saved-destinations/{slug}` | Save a canonical destination slug, or return HTTP 404 if it is unknown |
| `DELETE /api/saved-destinations/{slug}` | Remove the bookmark if it exists |

All three endpoints require a valid session. Saving and removing require
`X-TripPilot-Auth: 1` and return HTTP 204 on success, including on repeated requests.

## Trip Planner

Open **Trips** to create a private itinerary. Set an optional start date to display calendar dates
beside each day, pick a day and search across all Indian destinations (or filter by state/territory)
under **Search destinations**, add from **Saved destinations**, or use **Add to trip** from a saved
card or destination guide. Attach an optional planned time and personal note to each stop — both move with
the stop when you reorder it or move it to another day. Use the **Trip checklist** to track packing
and pre-trip items alongside your itinerary. Owners and editors can add days or choose
**Delete day** on the selected day. Confirming removes its stops and shifts any later days
and dates one day earlier. Every trip keeps at least one day. Open **Trip settings** to
rename the trip or change its start date. Trip plans are stored in PostgreSQL and use
canonical catalog destinations across all regions.

The **Trip route** map follows the order of your itinerary, including connections between days.
Switch to the selected day for a closer look. Place markers use the guide coordinates and, when
OpenRouteService road routing is enabled on the backend, solid lines show driving routes with
estimated distance and duration (based on static road speeds without live traffic). When a road
route is disabled or cannot be reached (such as island legs or a provider outage), dashed lines
preserve the stop order and **Directions** opens Google Maps driving directions independently of
trip saving. Map tiles come from OpenStreetMap.

### Plan a day schedule

Choose a day, set its **Day start time**, then open a stop’s time and note controls to enter a
planned arrival or visit duration. Enter **0 minutes** for a departure point with no visit.
TripPilot calculates arrival and departure times using available route durations and manual
travel-time entries. It shows gaps for unknown times, flags arrivals after a stop’s planned
time, and labels visits that run past midnight. Times are local to the itinerary.

Travel between days counts toward the arrival day. Its start time is when you leave the
previous day’s last stop. If you arrive early, the visit starts at the planned time.
Reordering or moving stops recalculates the schedule. Deleting a day shifts the later days’
start times with them. The private print view and fresh offline downloads include the
schedule. Public links omit day start times and visit durations.

### Export a trip to your calendar

Set a **Start date** under **Trip settings** and add at least one stop. Choose **Export
calendar** next to **Print view** to preview the events. Select travel between stops if
you want it on the calendar, choose an optional reminder for timed events, then select
**Download .ics**. Import the file into your preferred calendar.

- Trip times use India Standard Time (UTC+05:30). A calendar set to another time zone
  may display them in that zone. Visits can run past midnight.
- Visits use the scheduled start and any known duration. A zero-minute visit marks a
  departure. Stops without a start time become all-day entries that leave the day free.
  Empty days are skipped. Travel requires both a departure and an arrival time.
- Owners and accepted collaborators can export from a private trip or its saved offline
  copy. Offline exports reflect the last download. Public links have no export control.
- The browser creates the file locally. It contains the trip title, places, times and
  event identifiers. It excludes notes, checklists, expenses, account details and share links.
  Choose a private calendar when importing sensitive plans.

This is a one-time export. Edits and revoked access do not change downloaded files or
imported events. Check your calendar for duplicates before importing a revised itinerary.
Reminder support depends on the calendar app.

### Track a group budget

Open **Budget & expenses** below the trip route. Set an optional INR budget, then add
actual expenses with a category, payer and comma-separated list of people sharing the cost.
Include the payer in that list if they owe a share. Use consistent names across expenses.
Names ignore case and are independent of TripPilot accounts. For two people with the same
name, use distinct labels. Choose a split method for each expense.

- **Equal shares** divides the cost evenly. Extra paise go to the first names listed.
- **Exact amounts** accepts rupee amounts with up to two decimals that total the expense.
- **Percentages** requires a total of 100%. TripPilot assigns leftover paise to the largest
  fractional remainders, breaking ties in participant order.

The panel shows spending by category, money left or over budget, and each person's net
balance. For example, if Mira pays ₹101 for herself and Dev, Mira gets back ₹50.50 and Dev
owes ₹50.50. TripPilot does not transfer money. Route estimates appear separately and
never count as spending. Clear the budget by saving an empty amount.

Under **Suggested repayments**, select **Record repayment** after someone has paid.
Confirm the full amount or enter a partial payment. Open **Repayment history** to undo
a mistaken entry. The panel keeps up to 500 records per trip. Editing or deleting expenses
preserves previous payments and recalculates who owes what. For example, removing an
already settled expense may mean the original payer now owes a refund.

Owners and accepted editors can change the budget and up to 200 expenses. Accepted viewers
can read them. The full ledger stays online and private to these members. Reopen it to
refresh. If a save conflicts, reload and reapply the change.

To print a summary privately, select **Include budget and balances** in the online **Print view**.
This choice applies only to that view. To include a summary on a public itinerary, the owner
can select **Share trip → Include budget and balances** after creating a link. Both options
start off. Anyone with an enabled link can view and print the budget, spending by category,
traveler names, balances and suggested repayments, including future changes on reload.
Traveler names may be account usernames. Expense descriptions, individual splits and
repayment history remain private. Offline downloads exclude the summary. Disabling the
option hides the summary on future loads. Previously printed or downloaded PDFs cannot
be recalled.

### Trip API

| Endpoint | Behavior |
| --- | --- |
| `GET /api/trips` | List the signed-in account’s trips |
| `GET /api/trips/{id}/expenses` | Read the private budget, expenses, totals, balances, repayment history, suggestions and expense revision |
| `PUT /api/trips/{id}/expenses` | Send the current expense revision and either the budget and ordered expenses, a repayment (`record`) or a repayment ID (`undo`). Stale writes return 409 |
| `POST /api/trips` | Create a trip with a title, day count, and optional start date, stops, or checklist |
| `GET /api/trips/{id}` | Read the ordered itinerary, dates, stop details, checklist, and current revision |
| `GET /api/trips/{id}/route` | Read road route geometry, distance, and duration estimates (optional `day`) |
| `PUT /api/trips/{id}` | Replace the title, dates, ordered stops (with planned times/notes), and checklist using the current revision |
| `DELETE /api/trips/{id}` | Delete a trip and its stops |

Trip mutations require `X-TripPilot-Auth: 1`. Each itinerary supports up to 30 days,
30 destinations per day, and up to 50 checklist items. A destination may appear on different days.
Updates are atomic and return HTTP 409 if another request has already updated the submitted
revision.

### Journey estimates and vehicles

On a trip, use **Default transport** and **Vehicle and costs** to save the usual mode, fuel type,
efficiency, unit price, travelers, and planned tolls or parking. Use **Edit segment** for a
different mode, manual distance or duration, or a per-traveler bus or train fare. Owners and
accepted editors can save changes. Viewers can read the private plan. Public share links do
not include transport data. Saved offline itineraries show the journey summary from download.

On HTTPS or localhost, set `ROUTING_ORS_ENABLED=true` and `ROUTING_ORS_API_KEY` in the backend
environment (or Compose `.env`) and recreate the backend to enable provider routes. Car, cycling,
and walking use their own OpenRouteService profiles. Motorcycle, bus, and train accept manual
estimates. If coordinates are available when routing fails or is disabled, the fallback shows
straight-line distance. Distance-based fuel costs use a routed or entered distance. Travel time
uses the provider duration or a manual entry. Provider time
excludes live traffic, stops, and overnight stays.

A journey between days belongs to the arrival day. Tolls and parking are trip-level expenses
shown in the whole-trip view. Fuel or energy = route distance ÷ efficiency. Costs use user-entered
prices in INR and are rounded to paise per leg before summation. The displayed totals identify
straight-line distances and missing values. Editing the itinerary removes overrides for pairs
of stops that no longer occur consecutively on their recorded days.

| Endpoint | Behavior |
| --- | --- |
| `GET /api/trips/{id}/route?journey=true` | Read route geometry, labeled estimates, mode totals, and costs. Optional `day` filters by arrival day. |
| `GET /api/trips/{id}/transport` | Read the default vehicle and leg overrides. |
| `PUT /api/trips/{id}/transport` | Replace transport settings and overrides using the trip’s current revision. |

### Draft a trip with Travel Buddy

Ask Buddy for an itinerary, such as “Plan a 3-day Kerala trip using my saved places,” then
choose **Review trip draft**. The draft is also available from **Trips**. Pick a state or union
territory if the request is ambiguous, and review, reorder, or remove stops before saving.
Drafts cover one region and one to seven days. With fewer qualifying places, some days may
remain open. The saved-only option uses the signed-in account’s bookmarks within that region.

`POST /api/trips/draft` requires a signed-in session and `X-TripPilot-Auth: 1`. It returns
canonical catalog stops without creating a trip. When enabled, Gemini receives the preferences
and a bounded set of catalog candidates. The backend validates its ordered slugs against the
retrieved set. If Gemini is unavailable or returns invalid output, TripPilot provides a catalog
draft. Saving sends the edited itinerary as the optional `days` field of `POST /api/trips`,
which creates the trip and its stops atomically. Trip Drafts reuse the existing Buddy Gemini
settings. [Google Gen AI structured output](https://googleapis.github.io/python-genai/#json-response-schema)

### Collaborate or share a trip

Trip owners can invite existing TripPilot accounts under **Collaborators** with **Viewer**
(read-only) or **Editor** (can edit itinerary stops and title) access, change roles, or revoke
server access immediately. Invited travelers see pending invitations on **Trips** and only gain access
after accepting. Edits check the current trip revision so collaborators do not silently overwrite
one another. Public share links remain strictly owner-managed and read-only.

Open a trip and choose **Share trip** to create a read-only link. Anyone with the link can view
the title, dates, and current itinerary without an account. Personal stop notes, budget summaries and trip
checklist items stay private by default unless the owner explicitly chooses to include them in the
share settings. The shared page links to destination guides and includes a print button. **Turn off
sharing** blocks future loads of that link and resets those opt-in visibility settings. Re-enabling
sharing creates a new link. **Print view** opens the same day-by-day layout privately for the owner,
including personal notes and checklist items.

| Endpoint | Behavior |
| --- | --- |
| `GET /api/trips/invitations` | List pending trip invitations for the signed-in account |
| `POST /api/trips/invitations/{id}/accept` | Accept a pending trip invitation |
| `DELETE /api/trips/invitations/{id}` | Decline an invitation or leave a shared trip |
| `GET /api/trips/{id}/collaborators` | Owner-only list of invited and accepted collaborators |
| `POST /api/trips/{id}/collaborators` | Owner-only invite for an existing account (`viewer` or `editor`) |
| `PATCH /api/trips/{id}/collaborators/{username}` | Owner-only collaborator role update |
| `DELETE /api/trips/{id}/collaborators/{username}` | Owner-only immediate access revocation |
| `GET /api/trips/{id}/share` | Read the owner’s current share token (or null) and note, checklist and budget share flags |
| `PUT /api/trips/{id}/share` | Enable sharing or update note, checklist and budget visibility options |
| `DELETE /api/trips/{id}/share` | Revoke the current share link and reset all optional visibility settings |
| `POST /api/shared-trips/resolve` | Read the public itinerary for an active token |

Share and collaborator settings require the owner’s session. Mutations require `X-TripPilot-Auth: 1`. The
public resolver returns the title, day and stop counts, optional start date, ordered catalog stops
(including planned times, and notes only when shared), and any enabled checklist or budget summary. Share
links keep the token in the URL fragment and the browser sends it to the resolver in the request
body. Responses use `Cache-Control: no-store`.

### Offline itinerary access

In the production build on HTTPS or localhost, owners and accepted collaborators can choose
**Trip settings → Offline access → Save for offline**. Open **Your trips**, `/trips/{id}`, or `/trips/{id}/print`
in the same browser profile to read downloaded dates, stops, notes and checklists. All roles
are read-only offline. Use **Refresh offline copy** while connected to download later edits.
Public links and pending invitations cannot create downloads.

The browser stores snapshots in IndexedDB. Use a trusted device because anyone with access
to that browser profile may be able to read them. The service worker caches the application
shell and static assets. It skips API responses, public share pages and external map tiles.

Revocation takes effect on the server immediately. A disconnected device can still display
the last downloaded copy until TripPilot reaches the server. On startup and reconnection,
TripPilot checks downloads against the account’s complete trip list. A denied or missing
itinerary also removes its download. Leaving or deleting a trip removes its copy, and signing
out, detecting an expired session or changing accounts clears all downloads. Use **Remove
download** to delete just one copy without changing the server itinerary.

## Database migrations and catalog

On startup, the backend runs the SQL files in `backend/app/db/migrations/` in filename order.
`schema_migrations` records each applied filename, SHA-256 checksum and timestamp. Add new
numbered files for future schema changes and keep applied files immutable.

The schema stores one row per destination in `destinations`, alternate names in
`destination_aliases` and ordered entries in `destination_highlights`. Slugs and normalized
aliases are unique. Foreign keys cascade on destination deletion, and PostgreSQL enforces
highlight categories, positive positions and uniqueness within each category.

Migrations and catalog seeding share a transaction protected by a PostgreSQL advisory lock.
Startup upserts bundled destinations by slug and refreshes their aliases and highlights from
[destinations.json](backend/app/data/destinations.json) and [india-destinations.json](backend/app/data/india-destinations.json).
Removing or renaming an existing slug also requires a migration to update or remove
the existing row. If PostgreSQL is unreachable at startup, the app can still serve liveness and
the next destination request retries initialization.

The Tamil Nadu catalog adapts the destination JSON and travel notes from the original Tamil Nadu Travel
Buddy repository at revision `c8b8fd7`. The bundled notice preserves its MIT attribution.
[Catalog notice](backend/app/data/NOTICE.txt)

Selected heritage and festival details were checked against UNESCO and government tourism or
municipal sources. [Great Living Chola Temples](https://whc.unesco.org/en/list/250/),
[Mahabalipuram monuments](https://whc.unesco.org/en/list/249/),
[Mountain Railways of India](https://whc.unesco.org/en/list/944/),
[Thyagaraja Aradhana](https://utsav.gov.in/view-event/thiruvaiyaru-thiyagaraja-aradhana-thanjavur-1),
[Kumari Amman Temple](https://www.incredibleindia.gov.in/en/tamil-nadu/kanniyakumari/kumari-amman-temple),
[Kanchipuram temple festivals](https://www.tnurbantree.tn.gov.in/kancheepuram/places-of-interest/),
[Rameswaram festivals](https://www.tnurbantree.tn.gov.in/rameswaram/events-and-festivals/),
[Yercaud Summer Festival](https://www.incredibleindia.gov.in/en/festivals-and-events/tamil-nadu/yercaud-flower-festival)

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

## Frontend and photography

`frontend/src/index.css` defines the ivory and forest-green palette, typography, spacing and
layout tokens. Fraunces, DM Sans and Noto Sans Tamil are served locally. Destination data comes
from the API and is cached with Redux Toolkit Query. Search and collection selections live in
the URL, so results can be bookmarked or reloaded.

Home and destination guides display resized WebP photographs from Wikimedia Commons.
Their captions link directly to the source and license with the photographer’s name.
About TripPilot introduces the planning workflow with a sample weekend and answers
questions about guides, Travel Buddy, sharing, expenses and offline access.
[Photography credits manifest](frontend/src/assets/photos/credits.json)

Destination guides show a location map using the OpenStreetMap embed. The map loads as it
approaches the viewport and links to the full map. Bundled map centres use Wikimedia destination
coordinates. A guide without coordinates links directly to an OpenStreetMap search.
[OpenStreetMap embed](https://wiki.openstreetmap.org/wiki/Export)

## Quality checks

```bash
# Frontend
cd frontend
npm run lint          # ESLint (typescript-eslint, react-hooks, react-refresh)
npm run typecheck     # tsc -b
npm run build         # typecheck + production build
npx playwright install chromium
npm test              # run browser tests against the running Compose stack

# Backend
cd backend
ruff check . && ruff format --check .
pytest                # unit tests; integration tests auto-skip without PostgreSQL
```

Playwright uses `http://127.0.0.1:8080` by default. Set `TRIPPILOT_TEST_URL` to test another
origin or `PLAYWRIGHT_CHANNEL=chrome` to use an installed Google Chrome.

Run the whole backend suite, including database integration tests, against the Compose database.
Destination integration tests create and drop an isolated schema, so the test role needs permission
to create schemas in the configured database.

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
| `BUDDY_GEMINI_ENABLED`                         | `false`        | Enable Gemini synthesis |
| `GEMINI_API_KEY`                               | _(empty)_      | Backend-only Gemini Developer API key |
| `BUDDY_GEMINI_MODEL`                           | `gemini-3.5-flash-lite` | Gemini model with structured output support |
| `BUDDY_GEMINI_TIMEOUT_SECONDS`                 | `8`            | Request deadline, up to 30 seconds |
| `BUDDY_GEMINI_MAX_CONTEXT_SECTIONS`            | `12`           | Maximum catalog excerpts per request |
| `BUDDY_GEMINI_MAX_CONTEXT_CHARS`               | `6000`         | Maximum characters of serialized catalog excerpts |
| `ROUTING_ORS_ENABLED`                          | `false`        | Enable backend OpenRouteService road routing |
| `ROUTING_ORS_API_KEY`                          | _(empty)_      | Backend-only OpenRouteService API key |
| `ROUTING_ORS_BASE_URL`                         | `https://api.heigit.org/openrouteservice` | OpenRouteService API base URL |
| `ROUTING_ORS_TIMEOUT_SECONDS`                  | `8`            | Request deadline, up to 30 seconds |
| `AUTH_SESSION_SECONDS`                        | `604800`       | Session lifetime in seconds, one week by default |
| `AUTH_COOKIE_SECURE`                          | `false`        | Require HTTPS for the session cookie, always enabled in staging and production |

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
│   │   ├── data/        bundled destination catalog and attribution
│   │   ├── db/          pool, versioned SQL migrations and seeding
│   │   ├── models/      domain models (Phase 2+)
│   │   ├── repositories/ data access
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
- **Phase 2** — PostgreSQL schema and migrations ✅
- **Phase 3** — destination catalog, seeding and search API ✅
- **Phase 4** — destination discovery site and design system ✅
- **Phase 5** — catalog-backed AI Travel Buddy ✅
- **Phase 6** — Gemini and retrieval-augmented generation over destination content ✅
- **Phase 7** — username accounts and cookie-backed sessions ✅
- **Phase 8** — account-scoped saved destinations ✅
- **Phase 9** — private, day-by-day trip itineraries ✅
- **Phase 10** — editable, catalog-grounded trip drafts with Travel Buddy ✅
- **Phase 11** — revocable trip links and printable itineraries ✅
- **Phase 12** — saved account-scoped Travel Buddy conversations ✅
- **Phase 13** — trip dates, stop details, and checklists ✅
- **Phase 14** — OpenRouteService road routes and travel estimates ✅
- **Phase 15** — collaborative trip planning with invitations, roles, and revocation ✅
- **Phase 16** — read-only offline itinerary access on device ✅
- **Phase 17** — shared offline itineraries and access checks on reconnect ✅
- **Phase 18** — in-trip destination search and quick add ✅
- **Phase 19** — transport selection, distance, travel time, and trip cost estimates ✅
- **Phase 20** — day schedules, visit durations, and travel-time conflict warnings ✅
- **Phase 21** — trip budgets, categorized expenses and equal splits ✅
- **Phase 22** — exact and percentage splits, repayment suggestions and history ✅
- **Phase 23** — private calendar export with travel segments and optional reminders ✅

# Schedule Master

Shift scheduling web app. Managers build weekly schedules; employees view their own shifts.

## Commands
- Full stack (dev, with hot reload): `docker compose up --build` → app :5173, API :8000 (`/docs`). Production-like (nginx, no reload, non-root, `migrate` one-shot, healthchecks): `docker compose -f docker-compose.yml up --build -d` (skips `docker-compose.override.yml`).
- Backend tests: `cd backend && pip install -r requirements-dev.txt && pytest` (in-memory SQLite, no DB needed). With `TEST_DATABASE_URL` set to a Postgres URL whose database name ends in `_test` (it is wiped), `tests/test_postgres.py` also runs: migrations, `alembic check`, the shift overlap/`end > start` constraints and a concurrency test.
- Lint: `cd backend && ruff check .`. Frontend tests: `cd frontend && npm test` (Vitest, pure helpers in `src/dates.ts` and `src/schedule.ts`).
- CI (`.github/workflows/ci.yml`): backend job against a Postgres 16 service (ruff + pytest), frontend job (`npm ci`, tests, build).
- Migrations: `cd backend && alembic upgrade head`; seed manager: `python -m app.seed`
- Frontend: `cd frontend && npm install && npm run dev`; typecheck+build: `npm run build`
- Local run without Docker: set `DATABASE_URL=sqlite:///some.db` for the backend.

## Conventions and rules
- Roles: `manager` (full control) and `employee` (read-only, own shifts only). Enforce on the backend with `require_manager` / `current_user`; the frontend hiding things is not security.
- Drafts: `shifts.published` — shifts created via the API (manually, copy-week, auto-schedule) start as drafts that only managers see; `POST /shifts/publish-week` publishes (or, with `published: false`, unpublishes) every shift *starting* in a week. Employees' `GET /shifts` returns published shifts only, and their hour warnings ignore drafts. Editing an already-published shift keeps it published. Shifts that existed before migration 0005 are published.
- Sessions: every JWT carries the user's `token_version`; changing a password (`POST /auth/change-password`, which returns a fresh token for the caller) or a manager resetting it (`PATCH /users/{id}`) bumps it and so signs the user out everywhere else. A wrong current password is a 400, never a 401, because the frontend treats any 401 as an expired session and signs out. Users can rename themselves (`PATCH /auth/me`); the email can't be changed.
- Exports: `GET /shifts/export.csv` and `/export.ics` (`from`/`to`, same 31-day cap) return exactly what `GET /shifts` would for the caller (shared `_visible_shifts`), so employees only get their own published shifts. CSV times use the offset of `from`; ICS uses UTC with stable UIDs. CSV cells starting with `= + - @` are prefixed with `'` (formula injection). The frontend fetches them as blobs because a link can't send the Bearer header.
- UI feedback: never use `window.alert/confirm/prompt`. Confirmations use `components/ConfirmButton.tsx` (shadcn AlertDialog), action outcomes are `toast.*` from `sonner`; form validation and load errors stay inline. Auto-schedule options and its result live in `components/AutoScheduleDialog.tsx` (a shadcn Dialog).
- Selects: never a native `<select>`; use `components/Dropdown.tsx` (Radix Select). Its list is portalled and marked `data-dropdown-list`, which `FiltersMenu` treats as part of itself.
- Styling: plain CSS in `src/styles.css` (in `@layer base`). Tailwind v4 exists only for the shadcn components in `src/components` (no preflight, only that folder is scanned), so don't style pages with utility classes or name a class after one (`grid`, `inline`). `components/ui/*` is shadcn CLI output with small local edits (React 18 `forwardRef` on overlays, button border, no theme switching) — re-apply them if you regenerate.
- Drag and drop (managers, `pages/Schedule.tsx`): native HTML5 drag moves a shift to another day and/or employee via the ordinary `PUT /shifts/{id}`, keeping wall-clock times (`movedShift` in `schedule.ts`). Optimistic, rolled back on error, with an Undo toast. A published shift stays published. Keyboard and touch users edit through the shift dialog.
- Manager defaults: `users.default_shift/default_days/default_location_id`, set per employee via `PUT /users/{id}/defaults` (list: `GET /users/defaults`), both manager-only. They are a fallback: the employee's own preference wins (`User.effective_shift/effective_days`, used by auto-schedule). Never add them to `UserOut`, which employees receive about themselves.
- Employees list: the manager-only `GET /users/search` filters and pages on the server (`q` name/email, `shift` id or `none`, `days` weekday names, all of which must be in the person's days, like `mon,wed`, `page`, `limit`); shift/days match the *effective* preference (own, else manager default) and rows carry the manager `defaults`. The page keeps `q/shift/days/page/limit` in the URL (commas unescaped) (`src/employees.ts`); the search box is debounced 250 ms.
- Paging: both lists take `limit` = 1-100 or `all` (default 10; the footer offers 10 / 30 / All, `LIMITS` in `src/employees.ts`).
- Schedule rows: the server orders and pages them. `GET /users/schedule?from&to&order&page&limit` (`?page=&limit=` are always in the URL, page resets to 1 when the week, order or limit changes; same `components/Pager.tsx` as Employees). `order=days` (default) lists everyone whose first shift in the window is on the first day first, then the second day, and so on (within a day by start time, then name), people with no shift last; `name`; `shifts` / `hours` = most first, hours counted inside the window. A shift that began before `from` counts from `from`. Rows are the active people plus anyone inactive who still has a shift that week; employees only get themselves. The shift dialog's employee list comes from plain `GET /users`. After any shift change the frontend invalidates `users` too (`src/refresh.ts`).
- Shift types: `shift_types` rows (name, `"HH:MM"` start/end, end <= start = next day), managed by managers at `/shift-types` and the Settings tab; everyone can list them. `users.preferred_shift/default_shift` are their ids. Auto-schedule fills every type. They are templates: calendar `shifts` store their own times and are never changed by editing a type. Delete clears the references explicitly (SQLite ignores FKs). Tests get types 1 and 2 from `conftest.py`.
- All datetimes are timezone-aware and stored/compared in UTC. Request schemas reject naive datetimes. The UI converts to the viewer's local time.
- Conflict detection lives in `services/conflicts.py`: overlap = hard error (409 with `conflicting_shift`); adjacent shifts are allowed; daily/weekly hour limits are soft warnings returned in `ShiftOut.warnings`.
- Schema changes need a new Alembic migration; test it on SQLite and note that Postgres is the real target (the `role` enum is a native PG type).
- Add a pytest case in `backend/tests/test_api.py` for any new endpoint or conflict rule.

## Gotchas
- Local Python 3.15 has no `psycopg[binary]` wheel; Docker uses Python 3.12. Install `requirements-dev.txt` minus the psycopg line for local tests.
- The seeded manager password (`SEED_MANAGER_PASSWORD`) and `SECRET_KEY` in `.env` must be changed outside local dev.
- Migrations verified on Postgres 16 (upgrade, downgrade, re-upgrade; `alembic check` shows no drift). The API has not been exercised by hand against Postgres through `docker compose up`.

## Out of scope (so far)
Availability/time-off, notifications/email, multi-tenant, cloud deployment.

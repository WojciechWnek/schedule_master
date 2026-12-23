# Schedule Master

Shift scheduling: managers build weekly schedules (by hand, by drag and drop, or automatically from preferences), employees see their own published shifts and book time off, and admins manage all the data in an admin panel. FastAPI + PostgreSQL backend, React + TypeScript (Vite) frontend, Tailwind and shadcn/ui.

**Features:** weekly grid with drafts and publishing · auto-schedule · people filters, sorting and paging (all on the server, kept in the URL) · shift types and locations · preferences and manager overrides · time off · CSV and calendar export · three roles · admin panel with history.

## Demo
[![Schedule Master demo: auto-schedule, time off, an employee's view and the admin panel](demo/demo.gif)](demo/schedule-master-demo.webm)

*About 50 seconds of highlights: a manager auto-schedules a week, looks up a shift's ID and books time off; an employee sees only their own shifts; the admin panel. The picture links to the full 3-minute tour ([WebM](demo/schedule-master-demo.webm); GitHub doesn't play it in the browser, so download it or use View raw).*

| Manager | Employee | Admin |
|---|---|---|
| [![Manager's weekly grid with draft shifts](demo/screens/manager.png)](demo/screens/manager.png) | [![An employee sees only their own published shifts](demo/screens/employee.png)](demo/screens/employee.png) | [![The admin panel's shift list](demo/screens/admin.png)](demo/screens/admin.png) |

## Run
```
cp .env.example .env   # set SECRET_KEY
docker compose up --build
```
- App: http://localhost:5173 — sign in with the seeded manager (`SEED_MANAGER_EMAIL` / `SEED_MANAGER_PASSWORD` in `.env`; change the password).
- API docs: http://localhost:8000/docs

`docker compose up --build` is the **development** setup: it also loads `docker-compose.override.yml` (backend `--reload`, Vite dev server with hot reload).

### Production-like run
```
docker compose -f docker-compose.yml up --build -d
```
Ignores the override file: the backend runs without `--reload` as a non-root user, the frontend is a built bundle served by nginx, and a one-shot `migrate` service applies migrations and seeds before the backend starts. Both app services have healthchecks (`/health` also checks the database).
Before exposing it: set `ENVIRONMENT=production` (the app then refuses to start with the default `SECRET_KEY`, the default manager password, or demo seeding on), change `POSTGRES_PASSWORD`, and set `VITE_API_URL` to the API's public address and `CORS_ORIGINS` to the frontend's. `VITE_API_URL` is baked into the bundle, so rebuild after changing it. Put TLS in front (reverse proxy); nothing here terminates HTTPS.

## Test users (local dev only)
Created by `python -m app.seed` (also run on startup in Docker). Change these passwords outside local dev.

| Role | Email | Password |
|---|---|---|
| Admin | `admin@example.com` | `admin1234` (defaults from `.env.example`) |
| Manager | `lead@example.com` | `password123` |
| Employee | `alice@example.com` | `password123` |
| Employee | `bob@example.com` | `password123` |
| Employee | `carol@example.com` | `password123` |
| Employee | `dave@example.com` | `password123` |

The admin's credentials follow `SEED_MANAGER_EMAIL` / `SEED_MANAGER_PASSWORD` in your `.env` (the names are historical: the account seeded this way is the admin; `lead@example.com` is the manager, without the admin panel). Demo locations (Downtown, Airport, Warehouse) are seeded too.

## Roles
Each role can do everything the one below it can.
- **Admin**: everything a manager does, plus the [admin panel](#admin-panel). Only an admin can make someone an admin or change an admin's account.
- **Manager**: manage people, shifts and locations, create/edit/delete shifts in the weekly grid, and auto-schedule a week.
- **Employee**: read-only view of their own *published* shifts. The only things they can change are their own preferences (preferred shift, any number of working days and locations), their own [time off](#time-off), display name and password.
- Anyone can sign up from the landing page; self-registered accounts are always employees.
- Everyone can change their display name and password under **Account**. Changing a password signs the account out on every other device (a manager resetting someone's password does the same).

## Default preferences
On the **Employees** page, **Edit** sets a person's shift, working days and locations. What a manager sets wins over the person's own preferences and is what auto-schedule uses; **Reset to preferred** hands the choice back. Only managers can see these changes (the table marks them with a manager icon).

## Schedule view
The grid shows one week (kept in the URL, so a link opens the same week). Managers see everyone, drafts included; employees see only themselves. The rows are ordered and paged by the server: by first working day, name, number of shifts or hours; 10, 30 or all per page. Managers can narrow the rows with the same search and filters as the Employees list (shift, days, location). A red mark beside someone's weekly hours explains any warnings (hour limits, time off) in a tooltip. Click a shift to edit it; the dialog shows the shift's **ID**, with a button to copy it.

## Time off
Everyone has a **Time off** tab. Employees add and delete their own days off (whole days, a range, optional note); managers see everyone's and can book for anyone. Ranges that overlap are refused.
- Auto-schedule leaves those days empty, and doesn't use that person to fill coverage gaps.
- Nothing stops a manager from scheduling a shift on a day off (or copying a week onto one): the shift is saved with a warning, shown in the grid, and the cell is hatched.
- Booking time off over existing shifts keeps them and tells you how many there are (employees are told about published shifts only).
- Days are counted in UTC, like the daily hour limit, so a shift just after local midnight can fall on the neighbouring day.

## Settings
The **Settings** tab (managers) adds, edits and deletes **shifts** (name, start and end; an earlier end means the next day) and **locations**. Changing or deleting a shift never alters what is already on the calendar; deleting one clears it from people's preferences.

## Admin panel
Admins get an **Admin** tab, laid out like Django admin: the models (users, shifts, shift types, locations) and the history in a menu on the left, and whatever you open (a list, a form) on the right. Lists show each row's **ID**; shifts can be found by it in the search box (`362` or `#362`, the number shown in the shift dialog). Admins can change anything there, including emails, passwords, roles, and a shift's publication or author; search, filter and sort the lists; act on many rows at once; and see a **History** of every change made in the panel. The database's own rules still apply (unique names and emails, no overlapping shifts, a shift ends after it starts), and you can't change your own role or deactivate yourself.

On an existing database the first active manager becomes the admin; a fresh one seeds `SEED_MANAGER_EMAIL` as the admin. To make someone else an admin, set their role in the panel, or run `docker compose exec backend python -m app.make_admin someone@example.com`.

## Exporting
Everyone has **Export CSV** and **Add to calendar (.ics)** buttons above the grid for the week on screen. Managers get every shift (CSV includes Draft/Published); employees get only their own published shifts. Times in the CSV are in your local time; the calendar file stores UTC so events land at the right time in any calendar app, and re-importing updates events instead of duplicating them.

## Drafts and publishing
New shifts (added by hand, copied from a previous week, or auto-scheduled) are **drafts**: only managers see them, with a dashed outline. Managers use **Publish N draft shifts** to release a week to employees, and **Unpublish week** to take it back. A shift belongs to the week it *starts* in. Editing a shift that is already published keeps it published. Managers can also **Copy previous week** (skips anything that would overlap) and **Clear week**, and **drag a shift** to another day or person (times stay the same; overlaps are refused; the message that appears has an Undo button). Moving a published shift is visible to employees straight away.

## Auto-schedule
Managers can fill a week from everyone's preferences, using the shifts defined under **Settings** (initially 1st shift 06:00–14:00 and
2nd shift 14:00–22:00), in the manager's local time.
- *Follow preferences*: each person gets exactly their preferred shift on their preferred days.
- *Ensure coverage*: the same, then gaps are filled so every shift has someone, within the hour limits.

Existing shifts are never changed; a shift that would overlap one, or that falls on someone's time off, is skipped and reported.

## Conflict rules
- Overlapping shifts for the same employee are rejected (HTTP 409). Back-to-back shifts are allowed.
- Exceeding daily/weekly hour limits (UTC day / ISO week; `MAX_DAILY_HOURS`, `MAX_WEEKLY_HOURS`) saves the shift but returns warnings. A shift that crosses midnight counts toward each day it touches. Shifts over a limit are flagged in the grid.
- A shift on a day of the person's time off is saved too, with a warning.

## Tests
```
cd backend && pip install -r requirements-dev.txt && pytest   # in-memory SQLite
cd backend && ruff check .
cd frontend && npm test
```
Set `TEST_DATABASE_URL` to a Postgres database whose name ends in `_test` (it is wiped) and the Postgres tests run too: migrations, `alembic check`, the database's shift constraints and a concurrency test. GitHub Actions runs all of this on every push (`.github/workflows/ci.yml`).

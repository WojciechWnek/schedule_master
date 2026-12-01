# Schedule Master

Shift scheduling web app. Managers build weekly schedules; employees view their own shifts.

## Stack
- Backend: FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 16, JWT auth (PyJWT + bcrypt) — `backend/`
- Frontend: React 18 + TypeScript + Vite, TanStack Query, React Router — `frontend/`
- Run via Docker Compose (`db`, `backend`, `frontend`); config in `.env` (copy from `.env.example`)

## Commands
- Full stack: `docker compose up --build` → app :5173, API :8000 (`/docs`)
- Backend tests: `cd backend && pytest` (in-memory SQLite, no DB needed)
- Migrations: `cd backend && alembic upgrade head`; seed manager: `python -m app.seed`
- Frontend: `cd frontend && npm install && npm run dev`; typecheck+build: `npm run build`
- Local run without Docker: set `DATABASE_URL=sqlite:///some.db` for the backend.

## Layout
- `backend/app/`: `models.py`, `schemas.py`, `deps.py` (auth/role guards), `routers/{auth,users,shifts}.py`, `services/conflicts.py`, `seed.py`
- `backend/alembic/versions/`: migrations (hand-written; keep in sync with `models.py`)
- `frontend/src/`: `api.ts` (all HTTP calls), `auth.tsx`, `pages/{Login,Schedule,ShiftDialog,Employees}.tsx`

## Conventions and rules
- Roles: `manager` (full control) and `employee` (read-only, own shifts only). Enforce on the backend with `require_manager` / `current_user`; the frontend hiding things is not security.
- All datetimes are timezone-aware and stored/compared in UTC. Request schemas reject naive datetimes. The UI converts to the viewer's local time.
- Conflict detection lives in `services/conflicts.py`: overlap = hard error (409 with `conflicting_shift`); adjacent shifts are allowed; daily/weekly hour limits are soft warnings returned in `ShiftOut.warnings`.
- Schema changes need a new Alembic migration; test it on SQLite and note that Postgres is the real target (the `role` enum is a native PG type).
- Add a pytest case in `backend/tests/test_api.py` for any new endpoint or conflict rule.

## Gotchas
- Local Python 3.15 has no `psycopg[binary]` wheel; Docker uses Python 3.12. Install requirements without psycopg for local tests.
- The seeded manager password (`SEED_MANAGER_PASSWORD`) and `SECRET_KEY` in `.env` must be changed outside local dev.
- Not yet verified against real Postgres in Docker.

## Out of scope (so far)
Availability/time-off, notifications/email, multi-tenant, drag-and-drop, cloud deployment.

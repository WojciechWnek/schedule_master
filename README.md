# Schedule Master

Shift scheduling: FastAPI + PostgreSQL backend, React + TypeScript (Vite) frontend.

## Run
```
cp .env.example .env   # set SECRET_KEY
docker compose up --build
```
- App: http://localhost:5173 — sign in with the seeded manager (`SEED_MANAGER_EMAIL` / `SEED_MANAGER_PASSWORD` in `.env`; change the password).
- API docs: http://localhost:8000/docs

## Roles
- **Manager**: manage people, create/edit/delete shifts in the weekly grid.
- **Employee**: read-only view of their own shifts.

## Conflict rules
- Overlapping shifts for the same employee are rejected (HTTP 409). Back-to-back shifts are allowed.
- Exceeding daily/weekly hour limits (UTC day / ISO week; `MAX_DAILY_HOURS`, `MAX_WEEKLY_HOURS`) saves the shift but returns warnings.

## Tests
```
cd backend && pip install -r requirements.txt && pytest
```
Tests run against in-memory SQLite.

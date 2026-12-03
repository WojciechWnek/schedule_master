# Schedule Master

Shift scheduling: FastAPI + PostgreSQL backend, React + TypeScript (Vite) frontend.

## Run
```
cp .env.example .env   # set SECRET_KEY
docker compose up --build
```
- App: http://localhost:5173 — sign in with the seeded manager (`SEED_MANAGER_EMAIL` / `SEED_MANAGER_PASSWORD` in `.env`; change the password).
- API docs: http://localhost:8000/docs

## Test users (local dev only)
Created by `python -m app.seed` (also run on startup in Docker). Change these passwords outside local dev.

| Role | Email | Password |
|---|---|---|
| Manager | `manager@example.com` | `manager123` (defaults from `.env.example`) |
| Employee | `alice@example.com` | `password123` |
| Employee | `bob@example.com` | `password123` |
| Employee | `carol@example.com` | `password123` |
| Employee | `dave@example.com` | `password123` |

The manager credentials follow `SEED_MANAGER_EMAIL` / `SEED_MANAGER_PASSWORD` in your `.env`. Demo locations (Downtown, Airport, Warehouse) are seeded too.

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

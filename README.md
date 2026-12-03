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
- **Manager**: manage people and locations, create/edit/delete shifts in the weekly grid, and auto-schedule a week.
- **Employee**: read-only view of their own shifts, plus their own scheduling preferences (preferred shift, 5 working days, optional location).
- Anyone can sign up from the landing page; self-registered accounts are always employees.

## Auto-schedule
Managers can fill a week from everyone's preferences. 1st shift is 06:00–14:00 and 2nd shift 14:00–22:00 in the manager's local time
(configurable with `SHIFT1_START_HOUR`, `SHIFT1_END_HOUR`, `SHIFT2_START_HOUR`, `SHIFT2_END_HOUR`).
- *Follow preferences*: each person gets exactly their preferred shift on their preferred days.
- *Ensure coverage*: the same, then gaps are filled so every shift has someone, within the hour limits.

Existing shifts are never changed; a shift that would overlap one is skipped and reported.

## Conflict rules
- Overlapping shifts for the same employee are rejected (HTTP 409). Back-to-back shifts are allowed.
- Exceeding daily/weekly hour limits (UTC day / ISO week; `MAX_DAILY_HOURS`, `MAX_WEEKLY_HOURS`) saves the shift but returns warnings. A shift that crosses midnight counts toward each day it touches. Shifts over a limit are flagged in the grid.

## Tests
```
cd backend && pip install -r requirements.txt && pytest
```
Tests run against in-memory SQLite.

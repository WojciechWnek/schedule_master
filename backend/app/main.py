from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from .routers import admin, auth, locations, shift_types, shifts, time_off, users

app = FastAPI(title="Schedule Master")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(shifts.router)
app.include_router(locations.router)
app.include_router(shift_types.router)
app.include_router(time_off.router)
app.include_router(admin.router)


@app.get("/health")
def health(db: Session = Depends(get_db)):
    """Liveness plus database reachability (used by the container healthcheck)."""
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        raise HTTPException(503, "database unavailable") from None
    return {"status": "ok"}

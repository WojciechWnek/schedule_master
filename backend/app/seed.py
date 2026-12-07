from sqlalchemy import select

from .config import settings
from .db import SessionLocal
from .models import Location, Role, ShiftType, User
from .security import hash_password

# Demo employees for local dev. Change the password outside local dev.
DEMO_PASSWORD = "password123"
# (email, name, preferred shift: 1st or 2nd of the day, preferred days Mon=0..Sun=6)
DEMO_EMPLOYEES = [
    ("alice@example.com", "Alice Johnson", 1, [0, 1, 2, 3, 4]),
    ("bob@example.com", "Bob Smith", 2, [0, 1, 2, 3, 4]),
    ("carol@example.com", "Carol Davis", 1, [1, 2, 3, 4, 5]),
    ("dave@example.com", "Dave Wilson", 2, [2, 3, 4, 5, 6]),
]

DEMO_LOCATIONS = ["Downtown", "Airport", "Warehouse"]


def main() -> None:
    manager_email = settings.seed_manager_email.lower()  # login lower-cases the email it is given
    with SessionLocal() as db:
        if not db.scalar(select(User).where(User.role == Role.manager)):
            db.add(User(email=manager_email, name="Manager",
                        hashed_password=hash_password(settings.seed_manager_password), role=Role.manager))
            print(f"Seeded manager {manager_email}")
        if not settings.seed_demo_data:
            db.commit()
            return
        for loc in DEMO_LOCATIONS:
            if not db.scalar(select(Location).where(Location.name == loc)):
                db.add(Location(name=loc))
                print(f"Seeded location {loc}")
        shifts = db.scalars(select(ShiftType).order_by(ShiftType.start_time, ShiftType.id)).all()
        for email, name, nth, days in DEMO_EMPLOYEES:
            shift = shifts[nth - 1].id if nth <= len(shifts) else None
            if not db.scalar(select(User).where(User.email == email)):
                db.add(User(email=email, name=name,
                            hashed_password=hash_password(DEMO_PASSWORD), role=Role.employee,
                            preferred_shift=shift, preferred_days=days))
                print(f"Seeded employee {email}")
        db.commit()


if __name__ == "__main__":
    main()

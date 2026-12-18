from sqlalchemy import select

from .config import settings
from .db import SessionLocal
from .models import Location, Role, ShiftType, User
from .security import hash_password

# Demo employees for local dev. Change the password outside local dev.
DEMO_PASSWORD = "password123"
DEMO_MANAGER = ("lead@example.com", "Martha Lead")  # a manager without the admin panel
# (email, name, preferred shift: 1st or 2nd of the day, preferred days Mon=0..Sun=6)
DEMO_EMPLOYEES = [
    ("alice@example.com", "Alice Johnson", 1, [0, 1, 2, 3, 4]),
    ("bob@example.com", "Bob Smith", 2, [0, 1, 2, 3, 4]),
    ("carol@example.com", "Carol Davis", 1, [1, 2, 3, 4, 5]),
    ("dave@example.com", "Dave Wilson", 2, [2, 3, 4, 5, 6]),
]

DEMO_LOCATIONS = ["Downtown", "Airport", "Warehouse"]

# More people so the Employees list has a second page. They have no preferences of their own; the manager's defaults
# (the fallback auto-schedule uses) are set instead.
# (email, name, default shift: 1st or 2nd of the day or None, default days, default location name or None)
MOCK_EMPLOYEES = [
    ("emma.nowak@example.com", "Emma Nowak", 1, [0, 1, 2, 3, 4], "Airport"),
    ("liam.kowalski@example.com", "Liam Kowalski", 2, [1, 2, 3, 4, 5], "Downtown"),
    ("olivia.wisniewska@example.com", "Olivia Wiśniewska", 1, [0, 2, 4, 5, 6], "Warehouse"),
    ("noah.wojcik@example.com", "Noah Wójcik", None, None, None),
    ("ava.kaminska@example.com", "Ava Kamińska", 1, [2, 3, 4, 5, 6], "Downtown"),
    ("lucas.lewandowski@example.com", "Lucas Lewandowski", 2, [0, 1, 2, 3, 4], "Warehouse"),
    ("mia.zielinska@example.com", "Mia Zielińska", 1, [1, 2, 3, 4, 5], "Airport"),
    ("ethan.szymanski@example.com", "Ethan Szymański", None, None, None),
    ("zoe.dabrowska@example.com", "Zoe Dąbrowska", 1, [0, 1, 2, 3, 4], "Warehouse"),
    ("jakub.kozlowski@example.com", "Jakub Kozłowski", 2, [2, 3, 4, 5, 6], "Airport"),
]


def main() -> None:
    manager_email = settings.seed_manager_email.lower()  # login lower-cases the email it is given
    with SessionLocal() as db:
        if not db.scalar(select(User).where(User.role.in_([Role.manager, Role.admin]))):
            db.add(User(email=manager_email, name="Admin",
                        hashed_password=hash_password(settings.seed_manager_password), role=Role.admin))
            print(f"Seeded admin {manager_email}")
        if not settings.seed_demo_data:
            db.commit()
            return
        email, name = DEMO_MANAGER
        if not db.scalar(select(User).where(User.email == email)):
            db.add(User(email=email, name=name, hashed_password=hash_password(DEMO_PASSWORD), role=Role.manager))
            print(f"Seeded manager {email}")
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
        db.flush()  # so the locations added above can be looked up by name
        location_ids = {loc.name: loc.id for loc in db.scalars(select(Location))}
        for email, name, nth, days, location in MOCK_EMPLOYEES:
            if not db.scalar(select(User).where(User.email == email)):
                db.add(User(email=email, name=name,
                            hashed_password=hash_password(DEMO_PASSWORD), role=Role.employee,
                            default_shift=shifts[nth - 1].id if nth and nth <= len(shifts) else None,
                            default_days=days, default_location_ids=[location_ids[location]] if location in location_ids else None))
                print(f"Seeded employee {email}")
        db.commit()


if __name__ == "__main__":
    main()

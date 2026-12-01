from sqlalchemy import select

from .config import settings
from .db import SessionLocal
from .models import Role, User
from .security import hash_password


def main() -> None:
    with SessionLocal() as db:
        if db.scalar(select(User).where(User.role == Role.manager)):
            return
        db.add(User(email=settings.seed_manager_email, name="Manager",
                    hashed_password=hash_password(settings.seed_manager_password), role=Role.manager))
        db.commit()
        print(f"Seeded manager {settings.seed_manager_email}")


if __name__ == "__main__":
    main()

"""Give an existing account access to the admin panel: python -m app.make_admin someone@example.com"""
import sys

from sqlalchemy import select

from .db import SessionLocal
from .models import Role, User


def main(email: str) -> None:
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email.lower()))
        if not user:
            sys.exit(f"No account with email {email}")
        user.is_admin, user.role, user.is_active = True, Role.manager, True
        db.commit()
    print(f"{email} is now an admin")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: python -m app.make_admin <email>")
    main(sys.argv[1])

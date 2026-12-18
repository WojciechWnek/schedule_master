from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from .db import get_db
from .models import Role, User
from .security import decode_access_token

oauth2 = OAuth2PasswordBearer(tokenUrl="/auth/login")


def current_user(token: str = Depends(oauth2), db: Session = Depends(get_db)) -> User:
    claims = decode_access_token(token)
    user = db.get(User, claims[0]) if claims else None
    # A token from before the last password change/reset carries an older version and is rejected.
    if not user or not user.is_active or user.token_version != claims[1]:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid credentials")
    return user


def require_manager(user: User = Depends(current_user)) -> User:
    if user.role != Role.manager:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Manager role required")
    return user


def require_admin(user: User = Depends(current_user)) -> User:
    if not user.is_admin or user.role != Role.manager:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin access required")
    return user

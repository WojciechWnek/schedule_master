from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..deps import current_user
from ..models import Role, User
from ..ratelimit import auth_rate_limit
from ..schemas import PasswordChange, ProfileUpdate, Token, UserOut, UserRegister
from ..security import DUMMY_HASH, create_access_token, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=Token, dependencies=[Depends(auth_rate_limit)])
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == form.username.lower()))
    password_ok = verify_password(form.password, user.hashed_password if user else DUMMY_HASH)
    if not user or not user.is_active or not password_ok:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
    return Token(access_token=create_access_token(user.id, user.token_version))


@router.post("/register", response_model=UserOut, status_code=201, dependencies=[Depends(auth_rate_limit)])
def register(data: UserRegister, db: Session = Depends(get_db)):
    if not settings.allow_registration:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Registration is disabled; ask a manager for an account")
    email = data.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")
    user = User(email=email, name=data.name, hashed_password=hash_password(data.password), role=Role.employee)
    db.add(user)
    db.commit()
    return user


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user


@router.patch("/me", response_model=UserOut)
def update_me(data: ProfileUpdate, db: Session = Depends(get_db), user: User = Depends(current_user)):
    """Edit your own profile. Only the display name: the email is the login and isn't verified, so it can't change."""
    user.name = data.name
    db.commit()
    return user


@router.post("/change-password", response_model=Token, dependencies=[Depends(auth_rate_limit)])
def change_password(data: PasswordChange, db: Session = Depends(get_db), user: User = Depends(current_user)):
    """Change your own password. Every other session is signed out; the response is a fresh token for this one."""
    # 400, not 401: the frontend treats any 401 as an expired session and signs the user out.
    if not verify_password(data.current_password, user.hashed_password):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is incorrect")
    if data.new_password == data.current_password:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "New password must be different from the current one")
    user.hashed_password = hash_password(data.new_password)
    user.token_version += 1
    db.commit()
    return Token(access_token=create_access_token(user.id, user.token_version))

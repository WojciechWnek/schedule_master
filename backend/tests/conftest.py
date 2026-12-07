import os

os.environ["DATABASE_URL"] = "sqlite://"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import ratelimit
from app.db import Base, get_db
from app.main import app
from app.models import Role, ShiftType, User
from app.security import hash_password

engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
Session = sessionmaker(bind=engine, expire_on_commit=False)


@pytest.fixture()
def client():
    ratelimit.reset()
    Base.metadata.create_all(engine)

    def override():
        with Session() as db:
            yield db

    app.dependency_overrides[get_db] = override
    with Session() as db:
        db.add(ShiftType(id=1, name="1st shift", start_time="06:00", end_time="14:00"))
        db.add(ShiftType(id=2, name="2nd shift", start_time="14:00", end_time="22:00"))
        db.add(User(email="boss@x.com", name="Boss", hashed_password=hash_password("password1"), role=Role.manager))
        db.add(User(email="emp@x.com", name="Emp", hashed_password=hash_password("password1"), role=Role.employee))
        db.add(User(email="emp2@x.com", name="Emp2", hashed_password=hash_password("password1"), role=Role.employee))
        db.commit()
    yield TestClient(app)
    app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)


def login(client, email):
    r = client.post("/auth/login", data={"username": email, "password": "password1"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture()
def manager(client):
    return login(client, "boss@x.com")


@pytest.fixture()
def employee(client):
    return login(client, "emp@x.com")

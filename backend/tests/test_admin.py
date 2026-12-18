import pytest
from sqlalchemy import select

from app.models import User

from .conftest import Session, login


def _by_email(email):
    with Session() as db:
        return db.scalar(select(User).where(User.email == email))


@pytest.fixture()
def admin(client):
    """Boss is the admin; a second manager exists to check what a plain manager can't do."""
    with Session() as db:
        db.scalar(select(User).where(User.email == "boss@x.com")).is_admin = True
        db.commit()
    headers = login(client, "boss@x.com")
    r = client.post("/users", headers=headers, json={"email": "mgr@x.com", "name": "Mgr", "password": "password1", "role": "manager"})
    assert r.status_code == 201 and r.json()["is_admin"] is False
    return headers


def test_managers_cannot_take_over_an_admin(client, admin):
    manager = login(client, "mgr@x.com")
    boss = _by_email("boss@x.com").id
    for body in ({"password": "stolen-password"}, {"is_active": False}, {"role": "employee"}, {"name": "x"}):
        assert client.patch(f"/users/{boss}", headers=manager, json=body).status_code == 403, body
    assert client.delete(f"/users/{boss}", headers=manager).status_code == 403
    assert client.get("/auth/me", headers=admin).json()["is_admin"] is True


def test_admin_flag_cannot_be_set_through_ordinary_endpoints(client, admin):
    emp = _by_email("emp@x.com").id
    assert client.patch(f"/users/{emp}", headers=admin, json={"is_admin": True}).status_code == 200
    r = client.post("/auth/register", json={"email": "new@x.com", "name": "N", "password": "password1", "is_admin": True})
    assert r.status_code == 201 and r.json()["is_admin"] is False
    assert _by_email("emp@x.com").is_admin is False

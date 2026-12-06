from datetime import UTC, datetime, timedelta

import jwt

from app import ratelimit
from app.config import settings
from app.security import ALGORITHM


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def login(client, email="emp@x.com", password="password1"):
    r = client.post("/auth/login", data={"username": email, "password": password})
    return r.json()["access_token"] if r.status_code == 200 else None


def change(client, headers, current="password1", new="brand-new-pw"):
    return client.post("/auth/change-password", json={"current_password": current, "new_password": new}, headers=headers)


def test_change_password_signs_out_old_sessions_and_returns_a_fresh_token(client):
    phone, laptop = login(client), login(client)  # two sessions for the same person
    r = change(client, bearer(laptop))
    assert r.status_code == 200
    fresh = r.json()["access_token"]
    assert client.get("/auth/me", headers=bearer(phone)).status_code == 401  # other sessions are signed out
    assert client.get("/auth/me", headers=bearer(laptop)).status_code == 401  # ...and so is the token that was used
    assert client.get("/auth/me", headers=bearer(fresh)).json()["email"] == "emp@x.com"  # the fresh one works
    assert login(client, password="password1") is None
    assert login(client, password="brand-new-pw") is not None


def test_wrong_current_password_is_a_400_not_a_401_and_keeps_the_session(client):
    tok = login(client)
    r = change(client, bearer(tok), current="not-my-password")
    assert r.status_code == 400 and "incorrect" in r.json()["detail"]  # 401 would sign the user out in the UI
    assert client.get("/auth/me", headers=bearer(tok)).status_code == 200
    assert login(client, password="password1") is not None  # unchanged


def test_new_password_is_validated(client):
    h = bearer(login(client))
    assert change(client, h, new="short").status_code == 422
    assert change(client, h, new="x" * 73).status_code == 422  # bcrypt reads 72 bytes
    assert change(client, h, new="password1").status_code == 400  # same as the current one
    assert change(client, h, current="").status_code == 422
    assert change(client, h, new="x" * 72).status_code == 200


def test_change_password_requires_login_and_is_rate_limited(client, monkeypatch):
    assert client.post("/auth/change-password", json={"current_password": "a", "new_password": "bbbbbbbb"}).status_code == 401
    ratelimit.reset()  # the unauthenticated attempt above counted too
    monkeypatch.setattr(settings, "auth_rate_limit", 2)
    h = bearer(login(client))
    assert [change(client, h, current="wrong1234").status_code for _ in range(2)] == [400, 400]
    assert change(client, h, current="wrong1234").status_code == 429


def test_manager_password_reset_signs_the_user_out(client, manager):
    emp = login(client)
    assert client.patch("/users/2", json={"password": "reset-by-boss"}, headers=manager).status_code == 200
    assert client.get("/auth/me", headers=bearer(emp)).status_code == 401
    assert login(client, password="reset-by-boss") is not None
    assert client.get("/auth/me", headers=manager).status_code == 200  # the manager's own session is untouched
    # editing something other than the password doesn't sign anyone out
    tok = login(client, password="reset-by-boss")
    client.patch("/users/2", json={"name": "Renamed"}, headers=manager)
    assert client.get("/auth/me", headers=bearer(tok)).status_code == 200


def test_token_version_must_match(client):
    def make(ver):
        payload = {"sub": "2", "exp": datetime.now(UTC) + timedelta(hours=1)}
        if ver is not None:
            payload["ver"] = ver
        return jwt.encode(payload, settings.secret_key, algorithm=ALGORITHM)

    assert client.get("/auth/me", headers=bearer(make(None))).status_code == 200  # tokens from before versions: version 0
    assert client.get("/auth/me", headers=bearer(make(0))).status_code == 200
    assert client.get("/auth/me", headers=bearer(make(1))).status_code == 401
    assert client.get("/auth/me", headers=bearer(make("x"))).status_code == 401


def test_update_own_profile_name(client, manager, employee):
    r = client.patch("/auth/me", json={"name": "  New Name  "}, headers=employee)
    assert r.status_code == 200 and r.json()["name"] == "New Name"
    assert client.get("/auth/me", headers=employee).json()["name"] == "New Name"
    assert [u["name"] for u in client.get("/users", headers=manager).json() if u["id"] == 2] == ["New Name"]
    assert client.patch("/auth/me", json={"name": ""}, headers=employee).status_code == 422
    assert client.patch("/auth/me", json={"name": "   "}, headers=employee).status_code == 422
    assert client.patch("/auth/me", json={"name": "x" * 121}, headers=employee).status_code == 422
    assert client.patch("/auth/me", json={"name": "A"}).status_code == 401


def test_profile_update_cannot_change_role_or_email(client, employee):
    r = client.patch("/auth/me", json={"name": "Same", "role": "manager", "email": "evil@x.com", "is_active": False}, headers=employee)
    assert r.status_code == 200
    me = client.get("/auth/me", headers=employee).json()
    assert (me["role"], me["email"], me["is_active"]) == ("employee", "emp@x.com", True)

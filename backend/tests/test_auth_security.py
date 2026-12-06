from datetime import UTC, datetime, timedelta

import jwt

from app.config import settings
from app.security import ALGORITHM


def _token(sub, secret=None, exp_delta=timedelta(hours=1), **extra):
    exp = datetime.now(UTC) + exp_delta
    return jwt.encode({"sub": str(sub), "exp": exp, **extra}, secret or settings.secret_key, algorithm=ALGORITHM)


def _me(client, token):
    return client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})


def test_valid_hand_made_token_is_accepted(client):
    # sanity check for the negative cases below: only the thing being broken differs
    assert _me(client, _token(1)).status_code == 200


def test_expired_token_is_rejected(client):
    assert _me(client, _token(1, exp_delta=timedelta(seconds=-5))).status_code == 401


def test_token_signed_with_another_key_is_rejected(client):
    assert _me(client, _token(1, secret="not-the-server-key-" + "x" * 20)).status_code == 401


def test_tampered_payload_is_rejected(client):
    header, _, sig = _token(2).split(".")
    forged = jwt.encode({"sub": "1", "exp": datetime.now(UTC) + timedelta(hours=1)}, "other" * 8, ALGORITHM)
    assert _me(client, f"{header}.{forged.split('.')[1]}.{sig}").status_code == 401


def test_unsigned_alg_none_token_is_rejected(client):
    unsigned = jwt.encode({"sub": "1", "exp": datetime.now(UTC) + timedelta(hours=1)}, None, algorithm="none")
    assert _me(client, unsigned).status_code == 401


def test_garbage_and_malformed_subjects_are_rejected(client):
    assert _me(client, "not-a-jwt").status_code == 401
    assert _me(client, _token("abc")).status_code == 401
    assert client.get("/auth/me", headers={"Authorization": "Basic abc"}).status_code == 401


def test_token_for_deleted_user_is_rejected(client, manager, employee):
    assert client.delete("/users/2", headers=manager).status_code == 204
    assert client.get("/auth/me", headers=employee).status_code == 401


def test_token_for_unknown_user_id_is_rejected(client):
    assert _me(client, _token(9999)).status_code == 401


def test_emails_are_case_insensitive_for_login_and_registration(client):
    r = client.post("/auth/login", data={"username": "BOSS@X.COM", "password": "password1"})
    assert r.status_code == 200
    body = {"email": "EMP@x.com", "name": "Dup", "password": "password1"}
    assert client.post("/auth/register", json=body).status_code == 409


def test_register_rejects_bad_input(client):
    ok = {"email": "new@x.com", "name": "New", "password": "password1"}
    assert client.post("/auth/register", json={**ok, "email": "not-an-email"}).status_code == 422
    assert client.post("/auth/register", json={**ok, "name": ""}).status_code == 422
    assert client.post("/auth/register", json={**ok, "password": "short"}).status_code == 422


def test_employee_is_forbidden_from_every_manager_endpoint(client, employee):
    D = "2030-01-07T08:00:00Z"
    shift = {"employee_id": 2, "start": D, "end": "2030-01-07T16:00:00Z", "position": "x"}
    calls = [
        ("post", "/users", {"email": "n@x.com", "name": "N", "password": "password1"}),
        ("patch", "/users/3", {"name": "Z"}),
        ("delete", "/users/3", None),
        ("post", "/shifts", shift),
        ("put", "/shifts/1", shift),
        ("delete", "/shifts/1", None),
        ("post", "/shifts/auto-schedule", {"week_start": "2030-01-07T00:00:00Z", "mode": "coverage"}),
        ("post", "/locations", {"name": "L"}),
        ("put", "/locations/1", {"name": "L"}),
        ("delete", "/locations/1", None),
    ]
    for method, path, body in calls:
        r = getattr(client, method)(path, headers=employee, **({"json": body} if body is not None else {}))
        assert r.status_code == 403, (method, path, r.status_code)


def test_employee_cannot_edit_someone_elses_preferences(client, employee):
    r = client.put("/users/3/preferences", json={"shift": 1, "days": [0, 1, 2, 3, 4]}, headers=employee)
    assert r.status_code == 403


def test_missing_resources_are_404(client, manager):
    assert client.patch("/users/999", json={"name": "Z"}, headers=manager).status_code == 404
    assert client.put("/users/999/preferences", json={"shift": 1, "days": [0, 1, 2, 3, 4]}, headers=manager).status_code == 404
    assert client.put("/locations/999", json={"name": "Z"}, headers=manager).status_code == 404


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_all_protected_routes_require_a_token(client):
    for method, path in [("get", "/users"), ("get", "/locations"), ("get", "/shifts?from=2030-01-01T00:00:00Z&to=2030-01-02T00:00:00Z"),
                         ("post", "/shifts"), ("get", "/auth/me")]:
        assert getattr(client, method)(path).status_code == 401, path


def test_health_reports_database_outage_as_503(client, monkeypatch):
    from sqlalchemy.orm import Session

    def boom(self, *a, **kw):
        raise RuntimeError("db down")

    monkeypatch.setattr(Session, "execute", boom)
    assert client.get("/health").status_code == 503

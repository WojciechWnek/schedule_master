from datetime import UTC


def shift(emp, s, e):
    return {"employee_id": emp, "start": s, "end": e, "position": "Cashier"}


D = "2030-01-07T"  # a Monday


def test_login_and_me(client, manager):
    r = client.get("/auth/me", headers=manager)
    assert r.json()["role"] == "manager"
    assert client.post("/auth/login", data={"username": "boss@x.com", "password": "bad"}).status_code == 401
    assert client.get("/auth/me").status_code == 401


def test_role_guards(client, manager, employee):
    assert client.post("/shifts", json=shift(2, D + "08:00:00Z", D + "16:00:00Z"), headers=employee).status_code == 403
    assert client.post("/users", json={"email": "n@x.com", "name": "N", "password": "password1"}, headers=employee).status_code == 403
    assert len(client.get("/users", headers=employee).json()) == 1
    assert len(client.get("/users", headers=manager).json()) == 3


def test_overlap_rejected_adjacent_ok(client, manager):
    assert client.post("/shifts", json=shift(2, D + "08:00:00Z", D + "16:00:00Z"), headers=manager).status_code == 201
    r = client.post("/shifts", json=shift(2, D + "15:00:00Z", D + "20:00:00Z"), headers=manager)
    assert r.status_code == 409 and r.json()["detail"]["conflicting_shift"]["employee_id"] == 2
    assert client.post("/shifts", json=shift(2, D + "16:00:00Z", D + "20:00:00Z"), headers=manager).status_code == 201
    # a different employee may work the same hours
    assert client.post("/shifts", json=shift(3, D + "08:00:00Z", D + "16:00:00Z"), headers=manager).status_code == 201


def test_cross_midnight_overlap(client, manager):
    assert client.post("/shifts", json=shift(2, D + "22:00:00Z", "2030-01-08T06:00:00Z"), headers=manager).status_code == 201
    r = client.post("/shifts", json=shift(2, "2030-01-08T05:00:00Z", "2030-01-08T09:00:00Z"), headers=manager)
    assert r.status_code == 409


def test_timezone_offsets_normalised(client, manager):
    # 10:00+02:00 == 08:00Z, so this overlaps the 08-16Z shift
    client.post("/shifts", json=shift(2, D + "08:00:00Z", D + "16:00:00Z"), headers=manager)
    r = client.post("/shifts", json=shift(2, D + "10:00:00+02:00", D + "12:00:00+02:00"), headers=manager)
    assert r.status_code == 409


def test_update_ignores_self_and_validation(client, manager):
    sid = client.post("/shifts", json=shift(2, D + "08:00:00Z", D + "16:00:00Z"), headers=manager).json()["id"]
    assert client.put(f"/shifts/{sid}", json=shift(2, D + "09:00:00Z", D + "17:00:00Z"), headers=manager).status_code == 200
    assert client.post("/shifts", json=shift(2, D + "20:00:00Z", D + "19:00:00Z"), headers=manager).status_code == 422
    assert client.post("/shifts", json=shift(2, "2030-01-09T08:00:00", "2030-01-09T09:00:00"), headers=manager).status_code == 422


def test_employee_sees_only_own_shifts(client, manager, employee):
    client.post("/shifts", json=shift(2, D + "08:00:00Z", D + "16:00:00Z"), headers=manager)
    client.post("/shifts", json=shift(3, D + "08:00:00Z", D + "16:00:00Z"), headers=manager)
    client.post("/shifts/publish-week", json={"week_start": "2030-01-07T00:00:00Z"}, headers=manager)  # shifts start as drafts
    q = {"from": "2030-01-01T00:00:00Z", "to": "2030-02-01T00:00:00Z"}
    assert len(client.get("/shifts", params=q, headers=manager).json()) == 2
    own = client.get("/shifts", params=q, headers=employee).json()
    assert [s["employee_id"] for s in own] == [2]


def test_hour_warning(client, manager):
    r = client.post("/shifts", json=shift(2, D + "00:00:00Z", D + "14:00:00Z"), headers=manager)
    assert r.status_code == 201 and any("Daily" in w for w in r.json()["warnings"])


def test_public_register_creates_employee_only(client, manager):
    body = {"email": "New@X.com", "name": "New", "password": "password1", "role": "manager"}
    r = client.post("/auth/register", json=body)
    assert r.status_code == 201 and r.json()["role"] == "employee" and r.json()["email"] == "new@x.com"
    assert client.post("/auth/register", json=body).status_code == 409
    assert client.post("/auth/register", json={**body, "email": "a@x.com", "password": "short"}).status_code == 422
    tok = client.post("/auth/login", data={"username": "new@x.com", "password": "password1"}).json()["access_token"]
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {tok}"}).json()["role"] == "employee"


def test_preferences(client, manager, employee):
    ok = {"shift": 2, "days": [4, 0, 1, 2, 3]}
    r = client.put("/users/2/preferences", json=ok, headers=employee)
    assert r.status_code == 200
    assert r.json()["preferred_shift"] == 2 and r.json()["preferred_days"] == [0, 1, 2, 3, 4]
    assert client.get("/auth/me", headers=employee).json()["preferred_shift"] == 2
    # validation: shift 1|2 only, distinct days in 0..6
    assert client.put("/users/2/preferences", json={**ok, "shift": 3}, headers=employee).status_code == 422
    assert client.put("/users/2/preferences", json={**ok, "days": [0, 0, 1, 2, 3]}, headers=employee).status_code == 422
    assert client.put("/users/2/preferences", json={**ok, "days": [0, 1, 2, 3, 7]}, headers=employee).status_code == 422
    # any number of days, none meaning "not set"
    for days, stored in (([5], [5]), ([6, 5, 4, 3, 2, 1, 0], [0, 1, 2, 3, 4, 5, 6]), ([], None)):
        r = client.put("/users/2/preferences", json={**ok, "days": days}, headers=employee)
        assert r.status_code == 200 and r.json()["preferred_days"] == stored, days
    # no preference at all is allowed, for the shift too
    r = client.put("/users/2/preferences", json={"days": [1]}, headers=employee)
    assert r.status_code == 200 and r.json()["preferred_shift"] is None and r.json()["preferred_days"] == [1]
    r = client.put("/users/2/preferences", json={"shift": None, "days": [], "location_ids": []}, headers=employee)
    got = r.json()
    assert r.status_code == 200 and (got["preferred_shift"], got["preferred_days"], got["preferred_location_ids"]) == (None, None, None)
    # employees can't edit others; managers can
    assert client.put("/users/1/preferences", json=ok, headers=employee).status_code == 403
    assert client.put("/users/2/preferences", json={"shift": 1, "days": [2, 3, 4, 5, 6]}, headers=manager).status_code == 200
    assert client.put("/users/99/preferences", json=ok, headers=manager).status_code == 404


def test_locations_and_location_preference(client, manager, employee):
    # only managers configure locations; everyone logged in can list them
    assert client.post("/locations", json={"name": "Downtown"}, headers=employee).status_code == 403
    lid = client.post("/locations", json={"name": "Downtown"}, headers=manager).json()["id"]
    assert client.post("/locations", json={"name": "downtown"}, headers=manager).status_code == 409
    assert client.post("/locations", json={"name": "  "}, headers=manager).status_code == 422
    assert [loc["name"] for loc in client.get("/locations", headers=employee).json()] == ["Downtown"]
    assert client.put(f"/locations/{lid}", json={"name": "HQ"}, headers=manager).json()["name"] == "HQ"

    base = {"shift": 1, "days": [0, 1, 2, 3, 4]}
    # location is optional
    r = client.put("/users/2/preferences", json=base, headers=employee)
    assert r.status_code == 200 and r.json()["preferred_location_ids"] is None
    r = client.put("/users/2/preferences", json={**base, "location_ids": [lid]}, headers=employee)
    assert r.json()["preferred_location_ids"] == [lid]
    assert client.put("/users/2/preferences", json={**base, "location_ids": [999]}, headers=employee).status_code == 422

    # any number of locations; repeats are dropped
    other = client.post("/locations", json={"name": "Dock"}, headers=manager).json()["id"]
    r = client.put("/users/2/preferences", json={**base, "location_ids": [other, lid, other]}, headers=employee)
    assert r.json()["preferred_location_ids"] == [other, lid]
    # a location filter matches any of them
    for wanted in (lid, other):
        found = client.get("/users/search", params={"location": str(wanted)}, headers=manager).json()["items"]
        assert [u["id"] for u in found] == [2]
    assert client.delete(f"/locations/{other}", headers=manager).status_code == 204
    assert client.get("/auth/me", headers=employee).json()["preferred_location_ids"] == [lid]

    # deleting a location clears it from users' preferences
    assert client.delete(f"/locations/{lid}", headers=employee).status_code == 403
    assert client.delete(f"/locations/{lid}", headers=manager).status_code == 204
    assert client.get("/auth/me", headers=employee).json()["preferred_location_ids"] is None
    assert client.delete(f"/locations/{lid}", headers=manager).status_code == 404


def _prefs(client, headers, uid, shift, days):
    assert client.put(f"/users/{uid}/preferences", json={"shift": shift, "days": days}, headers=headers).status_code == 200


WEEK = "2030-01-07T00:00:00Z"  # Monday


def test_auto_schedule_follows_preferences(client, manager, employee):
    _prefs(client, manager, 2, 2, [0, 1, 2, 3, 4])  # emp: 2nd shift Mon-Fri; emp2 (id 3) has no preferences
    r = client.post("/shifts/auto-schedule", json={"week_start": WEEK, "mode": "preferences"}, headers=manager)
    assert r.status_code == 200
    body = r.json()
    assert len(body["created"]) == 5 and body["uncovered"] == []
    assert all(s["employee_id"] == 2 for s in body["created"])
    assert body["created"][0]["start"].startswith("2030-01-07T14:00") and body["created"][0]["end"].startswith("2030-01-07T22:00")
    assert any("Emp2" in m and "no preferences" in m for m in body["skipped"])
    # re-running never duplicates or moves shifts: everything is reported as overlapping
    again = client.post("/shifts/auto-schedule", json={"week_start": WEEK, "mode": "preferences"}, headers=manager).json()
    assert again["created"] == [] and sum("overlaps" in m for m in again["skipped"]) == 5


def test_auto_schedule_coverage_fills_gaps(client, manager, employee):
    _prefs(client, manager, 2, 1, [0, 1, 2, 3, 4])  # 1st shift Mon-Fri
    _prefs(client, manager, 3, 2, [0, 1, 2, 3, 4])  # 2nd shift Mon-Fri
    r = client.post("/shifts/auto-schedule", json={"week_start": WEEK, "mode": "coverage"}, headers=manager).json()
    # weekend is empty after preferences; the two people can take one weekend shift each before hitting 48h/week
    assert len(r["created"]) == 12
    assert sorted(m.split(":")[0] for m in r["uncovered"]) == ["Sun 1st shift", "Sun 2nd shift"]
    # nobody is double-booked and weekly limits are respected (no warnings)
    assert all(s["warnings"] == [] for s in r["created"])
    # the weekend shifts went to the person who prefers that shift
    sat = [s for s in r["created"] if s["start"].startswith("2030-01-12")]
    assert {(s["employee_id"], s["start"][11:13]) for s in sat} == {(2, "06"), (3, "14")}


def test_auto_schedule_guards(client, manager, employee):
    body = {"week_start": WEEK, "mode": "coverage"}
    assert client.post("/shifts/auto-schedule", json=body, headers=employee).status_code == 403
    assert client.post("/shifts/auto-schedule", json={**body, "week_start": "2030-01-08T00:00:00Z"}, headers=manager).status_code == 422
    assert client.post("/shifts/auto-schedule", json={**body, "week_start": "2030-01-07T00:00:00"}, headers=manager).status_code == 422
    assert client.post("/shifts/auto-schedule", json={**body, "mode": "nope"}, headers=manager).status_code == 422


def test_auto_schedule_uses_the_viewers_utc_offset(client, manager, employee):
    # The UI sends local Monday 00:00 with its offset; in UTC+1 that is still Sunday 23:00Z, which must be accepted.
    _prefs(client, manager, 2, 1, [0, 1, 2, 3, 4])
    r = client.post("/shifts/auto-schedule", json={"week_start": "2030-01-07T00:00:00+01:00", "mode": "preferences"}, headers=manager)
    assert r.status_code == 200, r.text
    first = r.json()["created"][0]
    assert first["start"].startswith("2030-01-07T05:00") and first["end"].startswith("2030-01-07T13:00")  # 06-14 local


def test_listed_shifts_carry_hour_warnings(client, manager, employee):
    client.post("/shifts", json=shift(2, D + "00:00:00Z", D + "14:00:00Z"), headers=manager)
    client.post("/shifts", json=shift(3, D + "08:00:00Z", D + "16:00:00Z"), headers=manager)
    q = {"from": "2030-01-01T00:00:00Z", "to": "2030-02-01T00:00:00Z"}
    by_emp = {s["employee_id"]: s["warnings"] for s in client.get("/shifts", params=q, headers=manager).json()}
    assert any("Daily" in w for w in by_emp[2]) and by_emp[3] == []


def test_hour_limits_count_each_day_of_a_night_shift_separately(client, manager):
    assert client.post("/shifts", json=shift(2, D + "08:00:00Z", D + "16:00:00Z"), headers=manager).status_code == 201
    # 22:00-06:00 puts only 2h on Monday (8h + 2h = 10h <= 12h) and 6h on Tuesday
    r = client.post("/shifts", json=shift(2, D + "22:00:00Z", "2030-01-08T06:00:00Z"), headers=manager)
    assert r.status_code == 201 and r.json()["warnings"] == []


def test_weekly_hour_warning(client, manager):
    for day in range(7, 12):  # Mon-Fri 8h = 40h
        client.post("/shifts", json=shift(2, f"2030-01-{day:02d}T08:00:00Z", f"2030-01-{day:02d}T16:00:00Z"), headers=manager)
    r = client.post("/shifts", json=shift(2, "2030-01-12T08:00:00Z", "2030-01-12T17:00:00Z"), headers=manager)
    assert [w.split()[0] for w in r.json()["warnings"]] == ["Weekly"]


def test_shift_update_and_delete(client, manager, employee):
    sid = client.post("/shifts", json=shift(2, D + "08:00:00Z", D + "16:00:00Z"), headers=manager).json()["id"]
    assert client.put(f"/shifts/{sid}", json=shift(2, D + "09:00:00Z", D + "17:00:00Z"), headers=employee).status_code == 403
    assert client.delete(f"/shifts/{sid}", headers=employee).status_code == 403
    assert client.put("/shifts/999", json=shift(2, D + "09:00:00Z", D + "17:00:00Z"), headers=manager).status_code == 404
    assert client.post("/shifts", json=shift(99, D + "09:00:00Z", D + "17:00:00Z"), headers=manager).status_code == 422
    assert client.delete(f"/shifts/{sid}", headers=manager).status_code == 204
    assert client.delete(f"/shifts/{sid}", headers=manager).status_code == 404


def test_user_management_guards(client, manager, employee):
    # manager can't demote, deactivate or delete themselves
    assert client.patch("/users/1", json={"role": "employee"}, headers=manager).status_code == 400
    assert client.patch("/users/1", json={"is_active": False}, headers=manager).status_code == 400
    assert client.delete("/users/1", headers=manager).status_code == 400
    assert client.patch("/users/2", json={"name": "Renamed"}, headers=employee).status_code == 403
    assert client.patch("/users/2", json={"name": "Renamed"}, headers=manager).json()["name"] == "Renamed"
    # a deactivated user can no longer use their token or log in
    assert client.patch("/users/2", json={"is_active": False}, headers=manager).json()["is_active"] is False
    assert client.get("/auth/me", headers=employee).status_code == 401
    assert client.post("/auth/login", data={"username": "emp@x.com", "password": "password1"}).status_code == 401
    # inactive people can't be given shifts
    assert client.post("/shifts", json=shift(2, D + "08:00:00Z", D + "16:00:00Z"), headers=manager).status_code == 422


def test_delete_user_removes_their_shifts(client, manager):
    client.post("/shifts", json=shift(2, D + "08:00:00Z", D + "16:00:00Z"), headers=manager)
    client.post("/shifts", json=shift(3, D + "08:00:00Z", D + "16:00:00Z"), headers=manager)
    assert client.delete("/users/2", headers=manager).status_code == 204
    q = {"from": "2030-01-01T00:00:00Z", "to": "2030-02-01T00:00:00Z"}
    assert [s["employee_id"] for s in client.get("/shifts", params=q, headers=manager).json()] == [3]
    assert client.delete("/users/2", headers=manager).status_code == 404


def test_passwords_are_limited_to_what_bcrypt_reads(client, manager):
    body = {"email": "p@x.com", "name": "P", "password": "x" * 73}
    assert client.post("/auth/register", json=body).status_code == 422
    assert client.post("/auth/register", json={**body, "password": "x" * 72}).status_code == 201


def test_list_shifts_requires_timezone(client, manager):
    q = {"from": "2030-01-01T00:00:00", "to": "2030-02-01T00:00:00Z"}
    assert client.get("/shifts", params=q, headers=manager).status_code == 422
    assert client.get("/health").json() == {"status": "ok"}


def test_login_is_rate_limited(client, monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "auth_rate_limit", 3)
    bad = {"username": "boss@x.com", "password": "wrong"}
    assert [client.post("/auth/login", data=bad).status_code for _ in range(3)] == [401, 401, 401]
    r = client.post("/auth/login", data=bad)
    assert r.status_code == 429 and int(r.headers["Retry-After"]) >= 1


def test_registration_can_be_disabled(client, monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "allow_registration", False)
    body = {"email": "n@x.com", "name": "N", "password": "password1"}
    assert client.post("/auth/register", json=body).status_code == 403


def test_unknown_user_login_is_401(client):
    assert client.post("/auth/login", data={"username": "nobody@x.com", "password": "password1"}).status_code == 401


def test_weak_secrets_rejected_outside_dev():
    import pytest
    from pydantic import ValidationError

    from app.config import Settings
    with pytest.raises(ValidationError):
        Settings(environment="production")
    ok = Settings(environment="production", secret_key="x" * 40, seed_manager_password="a-strong-one", seed_demo_data=False)
    assert ok.environment == "production"


def test_shift_query_window_is_capped(client, manager):
    ok = {"from": "2030-01-01T00:00:00Z", "to": "2030-02-01T00:00:00Z"}  # exactly 31 days
    assert client.get("/shifts", params=ok, headers=manager).status_code == 200
    wide = {"from": "2030-01-01T00:00:00Z", "to": "2030-02-01T00:00:01Z"}
    assert client.get("/shifts", params=wide, headers=manager).status_code == 422


def test_users_and_locations_pagination(client, manager):
    assert [u["name"] for u in client.get("/users", params={"limit": 2}, headers=manager).json()] == ["Boss", "Emp"]
    assert [u["name"] for u in client.get("/users", params={"limit": 2, "offset": 2}, headers=manager).json()] == ["Emp2"]
    assert client.get("/users", params={"limit": 0}, headers=manager).status_code == 422
    assert client.get("/users", params={"limit": 501}, headers=manager).status_code == 422
    for n in ("B", "A", "C"):
        client.post("/locations", json={"name": n}, headers=manager)
    assert [x["name"] for x in client.get("/locations", params={"limit": 2, "offset": 1}, headers=manager).json()] == ["B", "C"]


def test_db_rejected_overlap_race_becomes_409(client, manager, monkeypatch):
    """Simulates losing the check-then-insert race: the pre-check misses, the DB constraint rejects the commit."""
    from sqlalchemy.exc import IntegrityError
    from sqlalchemy.orm import Session

    from app.routers import shifts as shifts_router

    assert client.post("/shifts", json=shift(2, D + "08:00:00Z", D + "16:00:00Z"), headers=manager).status_code == 201
    real_find, calls = shifts_router.find_overlap, {"n": 0}

    def find_once_blind(*a, **kw):
        calls["n"] += 1
        return None if calls["n"] == 1 else real_find(*a, **kw)

    def failing_commit(self):
        monkeypatch.undo()
        raise IntegrityError("INSERT", {}, Exception("ex_shifts_no_overlap"))

    monkeypatch.setattr(shifts_router, "find_overlap", find_once_blind)
    monkeypatch.setattr(Session, "commit", failing_commit)
    r = client.post("/shifts", json=shift(2, D + "12:00:00Z", D + "20:00:00Z"), headers=manager)
    assert r.status_code == 409 and r.json()["detail"]["conflicting_shift"]["employee_id"] == 2


def test_end_after_start_check_constraint():
    from datetime import datetime

    from sqlalchemy.exc import IntegrityError

    from app.db import Base
    from app.models import Role, Shift, User
    from tests.conftest import Session as TestSession
    from tests.conftest import engine
    Base.metadata.create_all(engine)
    try:
        with TestSession() as db:
            db.add(User(email="c@x.com", name="C", hashed_password="x", role=Role.employee))
            db.commit()
            t = datetime(2030, 1, 7, 8, tzinfo=UTC)
            db.add(Shift(employee_id=1, start=t, end=t))
            import pytest
            with pytest.raises(IntegrityError):
                db.commit()
    finally:
        Base.metadata.drop_all(engine)


def test_manager_default_preferences_are_manager_only(client, manager, employee):
    body = {"shift": 2, "days": [4, 3, 2, 1, 0], "location_ids": None}
    assert client.put("/users/2/defaults", json=body, headers=employee).status_code == 403
    assert client.get("/users/defaults", headers=employee).status_code == 403
    r = client.put("/users/2/defaults", json=body, headers=manager)
    assert r.json() == {"user_id": 2, "shift": 2, "days": [0, 1, 2, 3, 4], "location_ids": None}
    # nothing about them reaches the employee, or the ordinary user objects
    for url in ("/auth/me", "/users"):
        assert "default" not in client.get(url, headers=employee).text
    assert "default" not in client.get("/users", headers=manager).text


def test_manager_defaults_validate_and_clear(client, manager):
    def put(**body):
        return client.put("/users/2/defaults", json=body, headers=manager)

    assert put(days=[0, 0]).status_code == 422
    assert put(days=[1, 0]).json()["days"] == [0, 1]
    assert put(shift=3).status_code == 422
    assert put(location_ids=[999]).status_code == 422
    assert client.put("/users/999/defaults", json={}, headers=manager).status_code == 404
    loc = client.post("/locations", json={"name": "Dock"}, headers=manager).json()["id"]
    assert put(shift=1, location_ids=[loc]).json()["location_ids"] == [loc]
    assert client.delete(f"/locations/{loc}", headers=manager).status_code == 204
    mine = next(d for d in client.get("/users/defaults", headers=manager).json() if d["user_id"] == 2)
    assert mine == {"user_id": 2, "shift": 1, "days": None, "location_ids": None}
    assert put().json() == {"user_id": 2, "shift": None, "days": None, "location_ids": None}


def test_auto_schedule_prefers_what_the_manager_set(client, manager):
    for user_id in (2, 3):
        client.put(f"/users/{user_id}/preferences", json={"shift": 1, "days": [2, 3, 4, 5, 6]}, headers=manager)
    client.put("/users/3/defaults", json={"shift": 2, "days": [0, 1, 2, 3, 4]}, headers=manager)
    r = client.post("/shifts/auto-schedule", json={"week_start": "2030-01-07T00:00:00Z", "mode": "preferences"}, headers=manager)
    made = {}
    for s in r.json()["created"]:
        made.setdefault(s["employee_id"], []).append((s["start"][8:10], s["start"][11:13]))
    assert sorted(made[2]) == [(d, "06") for d in ("09", "10", "11", "12", "13")]  # their own choice
    assert sorted(made[3]) == [(d, "14") for d in ("07", "08", "09", "10", "11")]  # the manager's


def test_only_what_differs_from_own_preferences_is_stored(client, manager):
    lids = [client.post("/locations", json={"name": n}, headers=manager).json()["id"] for n in ("A", "B")]
    client.put("/users/2/preferences", json={"shift": 1, "days": [0, 1], "location_ids": lids}, headers=manager)

    def put(**body):
        return client.put("/users/2/defaults", json=body, headers=manager).json()

    same = put(shift=1, days=[1, 0], location_ids=lids[::-1])
    assert (same["shift"], same["days"], same["location_ids"]) == (None, None, None)
    changed = put(shift=1, days=[0, 5], location_ids=lids[:1])
    assert (changed["shift"], changed["days"], changed["location_ids"]) == (None, [0, 5], lids[:1])
    # the filters follow what the manager set
    found = client.get("/users/search", params={"days": "sat", "location": str(lids[1])}, headers=manager).json()
    assert found["total"] == 0
    assert client.get("/users/search", params={"days": "sat"}, headers=manager).json()["total"] == 1

def test_only_managers_change_shift_types(client, manager, employee):
    body = {"name": "Night", "start_time": "22:00", "end_time": "06:00"}
    assert [t["name"] for t in client.get("/shift-types", headers=employee).json()] == ["1st shift", "2nd shift"]
    assert client.post("/shift-types", json=body, headers=employee).status_code == 403
    assert client.put("/shift-types/1", json=body, headers=employee).status_code == 403
    assert client.delete("/shift-types/1", headers=employee).status_code == 403


def test_shift_type_crud_and_validation(client, manager):
    def post(name, start="08:00", end="16:00"):
        return client.post("/shift-types", json={"name": name, "start_time": start, "end_time": end}, headers=manager)

    assert post("  ").status_code == 422
    assert post("Bad", start="24:00").status_code == 422
    assert post("Bad", start="9:00").status_code == 422
    assert post("Empty", start="08:00", end="08:00").status_code == 422
    assert post("1ST SHIFT").status_code == 409
    made = post(" Mid ", "10:00", "18:00").json()
    assert made["name"] == "Mid"
    r = client.put(f"/shift-types/{made['id']}", json={"name": "Mid", "start_time": "11:00", "end_time": "19:00"}, headers=manager)
    assert r.json()["start_time"] == "11:00"
    assert client.delete(f"/shift-types/{made['id']}", headers=manager).status_code == 204
    assert client.delete(f"/shift-types/{made['id']}", headers=manager).status_code == 404


def test_deleting_a_shift_type_clears_it_from_people_but_keeps_the_calendar(client, manager):
    days = [0, 1, 2, 3, 4]
    client.put("/users/2/preferences", json={"shift": 2, "days": days}, headers=manager)
    client.put("/users/3/defaults", json={"shift": 2, "days": days}, headers=manager)
    week = {"week_start": "2030-01-07T00:00:00Z", "mode": "preferences"}
    assert len(client.post("/shifts/auto-schedule", json=week, headers=manager).json()["created"]) == 10
    assert client.delete("/shift-types/2", headers=manager).status_code == 204
    emp = next(u for u in client.get("/users", headers=manager).json() if u["id"] == 2)
    assert emp["preferred_shift"] is None and emp["preferred_days"] == days
    assert next(d for d in client.get("/users/defaults", headers=manager).json() if d["user_id"] == 3)["shift"] is None
    window = {"from": "2030-01-07T00:00:00Z", "to": "2030-01-14T00:00:00Z"}
    assert len(client.get("/shifts", params=window, headers=manager).json()) == 10
    assert client.put("/users/2/preferences", json={"shift": 2, "days": days}, headers=manager).status_code == 422


def test_auto_schedule_follows_edited_and_overnight_shift_types(client, manager):
    night = client.post("/shift-types", json={"name": "Night", "start_time": "22:00", "end_time": "06:30"}, headers=manager).json()
    client.put("/users/2/preferences", json={"shift": night["id"], "days": [0, 1, 2, 3, 4]}, headers=manager)
    week = {"week_start": "2030-01-07T00:00:00+01:00", "mode": "preferences"}
    first = min(client.post("/shifts/auto-schedule", json=week, headers=manager).json()["created"], key=lambda s: s["start"])
    assert (first["start"][:16], first["end"][:16]) == ("2030-01-07T21:00", "2030-01-08T05:30")


# --- GET /users/search: the manager's filtered, paged Employees list ---


def _people(client, manager):
    """Boss, Emp, Emp2 (from conftest) plus: Ann (own shift 1, Mon-Fri), Bob (default shift 2, Wed-Sun), Cy (nothing set)."""
    ids = {}
    for name, email in (("Ann Lee", "ann@x.com"), ("Bob 100%", "bob@x.com"), ("Cy_Dee", "cy@x.com")):
        r = client.post("/users", json={"name": name, "email": email, "password": "password1", "role": "employee"}, headers=manager)
        assert r.status_code == 201, r.text
        ids[name] = r.json()["id"]
    own = {"shift": 1, "days": [0, 1, 2, 3, 4], "location_ids": None}
    assert client.put(f"/users/{ids['Ann Lee']}/preferences", json=own, headers=manager).status_code == 200
    fallback = {"shift": 2, "days": [2, 3, 4, 5, 6], "location_ids": None}
    assert client.put(f"/users/{ids['Bob 100%']}/defaults", json=fallback, headers=manager).status_code == 200
    return ids


def search(client, headers, **params):
    return client.get("/users/search", params=params, headers=headers)


def test_user_search_is_manager_only(client, manager, employee):
    assert search(client, employee).status_code == 403
    assert client.get("/users/search").status_code == 401
    assert search(client, manager).status_code == 200


def test_user_search_without_filters_pages_everyone_with_defaults(client, manager):
    ids = _people(client, manager)
    body = search(client, manager).json()
    assert (body["total"], body["page"], body["pages"], body["page_size"]) == (6, 1, 1, 10)
    assert [u["name"] for u in body["items"]] == sorted(u["name"] for u in body["items"])
    bob = next(u for u in body["items"] if u["id"] == ids["Bob 100%"])
    assert bob["defaults"] == {"user_id": bob["id"], "shift": 2, "days": [2, 3, 4, 5, 6], "location_ids": None}
    assert "hashed_password" not in search(client, manager).text


def test_user_search_matches_name_or_email_and_escapes_wildcards(client, manager):
    _people(client, manager)
    names = lambda **p: [u["name"] for u in search(client, manager, **p).json()["items"]]  # noqa: E731
    assert names(q="ann") == ["Ann Lee"]
    assert names(q="  BOB@X ") == ["Bob 100%"]
    assert names(q="%") == ["Bob 100%"]  # a literal percent sign, not "match everything"
    assert names(q="_") == ["Cy_Dee"]  # a literal underscore
    assert names(q="nobody") == []


def test_user_search_shift_uses_own_preference_then_default(client, manager):
    ids = _people(client, manager)
    got = lambda shift: {u["id"] for u in search(client, manager, shift=shift).json()["items"]}  # noqa: E731
    assert got("1") == {ids["Ann Lee"]}
    assert got("2") == {ids["Bob 100%"]}  # only a manager default
    assert ids["Cy_Dee"] in got("none") and ids["Ann Lee"] not in got("none")
    assert len(got("none")) == 4  # Boss, Emp, Emp2, Cy
    assert search(client, manager, shift="abc").status_code == 422
    assert search(client, manager, shift="-1").status_code == 422


def test_user_search_days_must_include_every_selected_day_of_the_effective_days(client, manager):
    ids = _people(client, manager)
    got = lambda days: {u["id"] for u in search(client, manager, days=days).json()["items"]}  # noqa: E731
    assert got("mon") == {ids["Ann Lee"]}
    assert got("sun") == {ids["Bob 100%"]}
    assert got("wed") == {ids["Ann Lee"], ids["Bob 100%"]}
    assert got("wed,fri") == {ids["Ann Lee"], ids["Bob 100%"]}  # both work Wed and Fri
    assert got("mon,tue") == {ids["Ann Lee"]}  # only Ann works Monday as well
    assert got("thu,sun") == {ids["Bob 100%"]}
    assert got("mon,sun") == set()  # nobody works both: every selected day has to match
    assert got("mon,mon") == got("mon")
    assert got(" Wed , FRI ") == got("wed,fri")  # case and spaces don't matter
    for bad in ("0", "7", "monday", "mon,,tue", "mon;tue", "-1"):
        assert search(client, manager, days=bad).status_code == 422, bad


def test_user_search_combines_filters_and_total_counts_all_pages(client, manager):
    ids = _people(client, manager)
    body = search(client, manager, q="b", shift="2", days="sat").json()
    assert [u["id"] for u in body["items"]] == [ids["Bob 100%"]] and body["total"] == 1
    assert search(client, manager, q="ann", shift="2").json()["total"] == 0


def test_user_search_pagination(client, manager):
    _people(client, manager)  # 6 people in total
    first = search(client, manager, limit=4).json()
    second = search(client, manager, limit=4, page=2).json()
    assert (first["total"], first["pages"], len(first["items"]), len(second["items"])) == (6, 2, 4, 2)
    assert not {u["id"] for u in first["items"]} & {u["id"] for u in second["items"]}
    # a page past the end is clamped to the last one, and filtering by days pages the same way
    assert search(client, manager, limit=4, page=99).json()["page"] == 2
    paged = search(client, manager, days="wed,thu", limit=1, page=2).json()
    assert (paged["total"], paged["pages"], paged["page"], len(paged["items"])) == (2, 2, 2, 1)
    for bad in ({"page": 0}, {"limit": 0}, {"limit": 101}, {"limit": "most"}):
        assert search(client, manager, **bad).status_code == 422


# --- GET /users/schedule: the schedule grid's rows, ordered and paged by the server ---

ORDER_WINDOW = {"from": "2030-01-07T00:00:00+00:00", "to": "2030-01-14T00:00:00+00:00"}


def _add_user(client, manager, name):
    body = {"name": name, "email": f"{name.lower()}@x.com", "password": "password1", "role": "employee"}
    r = client.post("/users", json=body, headers=manager)
    assert r.status_code == 201, r.text
    return r.json()["id"]


def _page(client, headers, **params):
    r = client.get("/users/schedule", params={**ORDER_WINDOW, **params}, headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


def _names(client, headers, **params):
    return [u["name"] for u in _page(client, headers, limit="all", **params)["items"]]


def _post_shift(client, manager, emp, day, start, end):
    d = f"2030-01-{day:02d}T"
    r = client.post("/shifts", json=shift(emp, f"{d}{start:02d}:00:00Z", f"{d}{end:02d}:00:00Z"), headers=manager)
    assert r.status_code == 201, r.text


def test_schedule_rows_default_order_is_first_day_worked(client, manager):
    amy, zed = _add_user(client, manager, "Amy"), _add_user(client, manager, "Zed")  # Boss, Emp, Emp2 are ids 1-3
    _post_shift(client, manager, 2, 9, 9, 17)  # Emp: Wednesday ...
    _post_shift(client, manager, 2, 8, 9, 17)  # ... and Tuesday: Tuesday is their first day
    _post_shift(client, manager, 3, 7, 14, 22)  # Emp2: Monday afternoon
    _post_shift(client, manager, amy, 7, 6, 14)  # Amy: Monday morning
    assert zed
    # Monday morning, Monday afternoon, Tuesday, then nobody-scheduled alphabetically (Boss, Zed)
    assert _names(client, manager) == ["Amy", "Emp2", "Emp", "Boss", "Zed"]
    assert _names(client, manager, order="days") == ["Amy", "Emp2", "Emp", "Boss", "Zed"]
    assert _names(client, manager, order="name") == ["Amy", "Boss", "Emp", "Emp2", "Zed"]


def test_schedule_rows_window_inactive_people_and_drafts(client, manager):
    amy = _add_user(client, manager, "Amy")
    # Emp: a night shift that began Sunday evening counts from the start of the window; Amy starts Monday 06:00
    assert client.post("/shifts", json=shift(2, "2030-01-06T22:00:00Z", "2030-01-07T05:00:00Z"), headers=manager).status_code == 201
    _post_shift(client, manager, amy, 7, 6, 14)
    _post_shift(client, manager, 3, 14, 6, 14)  # Emp2's only shift is a week later: outside the window
    assert _names(client, manager) == ["Emp", "Amy", "Boss", "Emp2"]
    # an inactive person is a row only while they still have a shift in the window
    _post_shift(client, manager, 3, 8, 6, 14)
    assert client.patch("/users/3", json={"is_active": False}, headers=manager).status_code == 200
    assert "Emp2" in _names(client, manager)
    assert client.patch("/users/2", json={"is_active": False}, headers=manager).status_code == 200
    assert _names(client, manager, order="name") == ["Amy", "Boss", "Emp", "Emp2"]  # Emp still has a shift
    assert client.delete("/shifts/1", headers=manager).status_code == 204  # Emp's only shift
    assert _names(client, manager, order="name") == ["Amy", "Boss", "Emp2"]


def test_schedule_rows_by_most_shifts_or_hours(client, manager):
    amy = _add_user(client, manager, "Amy")
    for emp, day, start, end in (
        (2, 7, 9, 12), (2, 8, 9, 12), (2, 9, 9, 12),  # Emp: 3 shifts, 9 hours
        (3, 7, 8, 18), (3, 8, 8, 18),  # Emp2: 2 shifts, 20 hours
        (amy, 7, 8, 10), (amy, 8, 8, 10), (amy, 9, 8, 10),  # Amy: 3 shifts, 6 hours
    ):
        _post_shift(client, manager, emp, day, start, end)
    # most shifts: Amy and Emp tie on 3 (alphabetical), then Emp2, then Boss with none
    assert _names(client, manager, order="shifts") == ["Amy", "Emp", "Emp2", "Boss"]
    # most hours: Emp2 20h, Emp 9h, Amy 6h, Boss 0
    assert _names(client, manager, order="hours") == ["Emp2", "Emp", "Amy", "Boss"]


def test_schedule_rows_hours_count_only_time_inside_the_window(client, manager):
    # Emp works 4h inside the window (a night shift across `from`); Emp2 works 6h inside it
    assert client.post("/shifts", json=shift(2, "2030-01-06T20:00:00Z", "2030-01-07T04:00:00Z"), headers=manager).status_code == 201
    _post_shift(client, manager, 3, 8, 8, 14)
    assert _names(client, manager, order="hours")[:2] == ["Emp2", "Emp"]
    assert _names(client, manager, order="shifts")[:2] == ["Emp", "Emp2"]  # one each: alphabetical


def test_schedule_rows_are_paged(client, manager):
    for name in ("Amy", "Bea", "Cal", "Dee", "Eli", "Fay", "Gus"):
        _add_user(client, manager, name)  # 10 people in all
    first = _page(client, manager, order="name", limit=4)
    last = _page(client, manager, order="name", limit=4, page=3)
    assert (first["total"], first["pages"], first["page"], first["page_size"]) == (10, 3, 1, 4)
    assert [u["name"] for u in first["items"]] == ["Amy", "Bea", "Boss", "Cal"]
    assert [u["name"] for u in last["items"]] == ["Fay", "Gus"]
    assert _page(client, manager, order="name", limit=4, page=99)["page"] == 3  # clamped to the last page
    # every order pages the same people exactly once
    for order in ("days", "name", "shifts", "hours"):
        seen = [u["name"] for p in (1, 2, 3) for u in _page(client, manager, order=order, limit=4, page=p)["items"]]
        assert len(seen) == 10 and len(set(seen)) == 10, order


def test_schedule_rows_validation_and_employees(client, manager, employee):
    for params in ({}, {"from": ORDER_WINDOW["from"]}, {**ORDER_WINDOW, "order": "bogus"}, {**ORDER_WINDOW, "page": 0},
                   {**ORDER_WINDOW, "limit": 0}, {**ORDER_WINDOW, "limit": 101}, {**ORDER_WINDOW, "limit": "most"},
                   {"from": "2030-01-07T00:00:00", "to": "2030-01-14T00:00:00"},  # no offset
                   {"from": "2030-01-01T00:00:00+00:00", "to": "2030-03-01T00:00:00+00:00"}):  # too wide
        assert client.get("/users/schedule", params=params, headers=manager).status_code == 422, params
    assert client.get("/users/schedule", params=ORDER_WINDOW).status_code == 401
    only_me = _page(client, employee)
    assert [u["name"] for u in only_me["items"]] == ["Emp"] and only_me["total"] == 1  # employees only ever see themselves


def test_lists_can_be_limited_to_30_or_all(client, manager):
    for i in range(32):
        _add_user(client, manager, f"P{i:02d}")  # 35 people with Boss, Emp and Emp2
    for get in (lambda **p: _page(client, manager, **p), lambda **p: search(client, manager, **p).json()):
        assert len(get()["items"]) == 10  # the default
        second = get(limit=30, page=2)
        assert (len(second["items"]), second["pages"], second["page_size"]) == (5, 2, 30)
        every = get(limit="all", page=3)
        assert (len(every["items"]), every["total"], every["page"], every["pages"]) == (35, 35, 1, 1)


def test_schedule_rows_take_the_employee_list_filters(client, manager, employee):
    airport = client.post("/locations", json={"name": "Airport"}, headers=manager).json()["id"]

    def add(name, shift, days, location=None):
        account = {"email": f"{name}@example.com", "name": name, "password": "password123"}
        uid = client.post("/users", json=account, headers=manager).json()["id"]
        defaults = {"shift": shift, "days": days, "location_ids": [location] if location else None}
        assert client.put(f"/users/{uid}/defaults", json=defaults, headers=manager).status_code == 200

    add("zed", 1, [0, 1, 2, 3, 4], airport)
    add("yan", 2, [2, 3, 4, 5, 6])

    def names(headers=manager, **params):
        r = client.get("/users/schedule", params={**ORDER_WINDOW, "order": "name", "limit": "all", **params}, headers=headers)
        assert r.status_code == 200, r.text
        assert r.json()["total"] == len(r.json()["items"])
        return [u["name"] for u in r.json()["items"]]

    assert names(q="ZED") == ["zed"]
    assert names(shift="2") == ["yan"]
    assert names(days="mon,tue") == ["zed"]
    assert names(days="wed", shift="1") == ["zed"]
    assert names(q="nobody") == []
    assert names(location=str(airport)) == ["zed"]
    assert "zed" not in names(location="none") and "yan" in names(location="none")
    assert [u["name"] for u in client.get("/users/search", params={"location": str(airport)}, headers=manager).json()["items"]] == ["zed"]
    assert client.get("/users/search", params={"location": "x"}, headers=manager).status_code == 422
    assert client.get("/users/schedule", params={**ORDER_WINDOW, "days": "noday"}, headers=manager).status_code == 422
    # an employee still gets their own row, whatever the filters say
    assert len(names(headers=employee, q="nobody", shift="2")) == 1

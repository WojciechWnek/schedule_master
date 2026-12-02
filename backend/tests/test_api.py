from tests.conftest import login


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
    # validation: shift 1|2 only, exactly 5 distinct days in 0..6
    assert client.put("/users/2/preferences", json={**ok, "shift": 3}, headers=employee).status_code == 422
    assert client.put("/users/2/preferences", json={**ok, "days": [0, 1, 2, 3]}, headers=employee).status_code == 422
    assert client.put("/users/2/preferences", json={**ok, "days": [0, 0, 1, 2, 3]}, headers=employee).status_code == 422
    assert client.put("/users/2/preferences", json={**ok, "days": [0, 1, 2, 3, 7]}, headers=employee).status_code == 422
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
    assert [l["name"] for l in client.get("/locations", headers=employee).json()] == ["Downtown"]
    assert client.put(f"/locations/{lid}", json={"name": "HQ"}, headers=manager).json()["name"] == "HQ"

    base = {"shift": 1, "days": [0, 1, 2, 3, 4]}
    # location is optional
    r = client.put("/users/2/preferences", json=base, headers=employee)
    assert r.status_code == 200 and r.json()["preferred_location_id"] is None
    r = client.put("/users/2/preferences", json={**base, "location_id": lid}, headers=employee)
    assert r.json()["preferred_location_id"] == lid
    assert client.put("/users/2/preferences", json={**base, "location_id": 999}, headers=employee).status_code == 422

    # deleting a location clears it from users' preferences
    assert client.delete(f"/locations/{lid}", headers=employee).status_code == 403
    assert client.delete(f"/locations/{lid}", headers=manager).status_code == 204
    assert client.get("/auth/me", headers=employee).json()["preferred_location_id"] is None
    assert client.delete(f"/locations/{lid}", headers=manager).status_code == 404

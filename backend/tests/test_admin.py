import pytest
from sqlalchemy import select

from app.models import Role, User

from .conftest import Session, login


def _by_email(email):
    with Session() as db:
        return db.scalar(select(User).where(User.email == email))


@pytest.fixture()
def admin(client):
    """Boss is the admin; a second manager exists to check what a plain manager can't do."""
    with Session() as db:
        db.scalar(select(User).where(User.email == "boss@x.com")).role = Role.admin
        db.commit()
    headers = login(client, "boss@x.com")
    r = client.post("/users", headers=headers, json={"email": "mgr@x.com", "name": "Mgr", "password": "password1", "role": "manager"})
    assert r.status_code == 201
    return headers


def test_managers_cannot_take_over_an_admin(client, admin):
    manager = login(client, "mgr@x.com")
    boss = _by_email("boss@x.com").id
    for body in ({"password": "stolen-password"}, {"is_active": False}, {"role": "employee"}, {"name": "x"}):
        assert client.patch(f"/users/{boss}", headers=manager, json=body).status_code == 403, body
    assert client.delete(f"/users/{boss}", headers=manager).status_code == 403
    assert client.get("/auth/me", headers=admin).json()["role"] == "admin"


def test_only_an_admin_can_make_an_admin(client, admin):
    manager = login(client, "mgr@x.com")
    emp, mgr = _by_email("emp@x.com").id, _by_email("mgr@x.com").id
    boss2 = {"email": "boss2@x.com", "name": "B", "password": "password1", "role": "admin"}
    assert client.post("/users", headers=manager, json=boss2).status_code == 403
    assert client.patch(f"/users/{emp}", headers=manager, json={"role": "admin"}).status_code == 403
    assert client.patch(f"/users/{mgr}", headers=manager, json={"role": "admin"}).status_code == 400  # not yourself
    r = client.post("/auth/register", json={"email": "new@x.com", "name": "N", "password": "password1", "role": "admin"})
    assert r.status_code == 201 and r.json()["role"] == "employee"
    assert client.patch(f"/users/{emp}", headers=admin, json={"role": "admin"}).json()["role"] == "admin"
    assert client.get("/admin", headers=login(client, "emp@x.com")).status_code == 200


def test_an_admin_can_do_what_a_manager_can(client, admin):
    emp = _by_email("emp@x.com").id
    assert client.get("/users/search", headers=admin).status_code == 200
    shift = {"employee_id": emp, "start": "2030-01-07T08:00:00Z", "end": "2030-01-07T16:00:00Z"}
    assert client.post("/shifts", headers=admin, json=shift).status_code == 201
    # drafts included, everyone's
    window = {"from": "2030-01-07T00:00:00Z", "to": "2030-01-08T00:00:00Z"}
    assert len(client.get("/shifts", headers=admin, params=window).json()) == 1
    assert client.post("/locations", headers=admin, json={"name": "Quay"}).status_code == 201
    assert len(client.get("/users", headers=admin).json()) > 1


def test_only_admins_reach_the_panel(client, admin):
    for who in ("mgr@x.com", "emp@x.com"):
        headers = login(client, who)
        for method, path in (("get", "/admin"), ("get", "/admin/users"), ("get", "/admin/choices"), ("delete", "/admin/users/1")):
            assert getattr(client, method)(path, headers=headers).status_code == 403, (who, path)
    assert client.get("/admin").status_code == 401
    assert client.get("/admin/nothing", headers=admin).status_code == 404
    models = {m["name"]: m for m in client.get("/admin", headers=admin).json()}
    assert set(models) == {"users", "shifts", "shift_types", "locations"} and models["users"]["count"] == 4
    assert "hashed_password" not in str(client.get("/admin/users", headers=admin).json())


def test_admin_user_crud(client, admin):
    place = client.post("/admin/locations", headers=admin, json={"name": " Depot "}).json()
    assert place["values"] == {"name": "Depot"}
    body = {"email": "New@x.com", "name": "New", "password": "password1", "role": "employee",
            "preferred_shift": 1, "preferred_location_ids": [place["id"]], "default_shift": 1, "default_days": [2, 0]}
    r = client.post("/admin/users", headers=admin, json=body)
    assert r.status_code == 201, r.text
    row = r.json()
    assert row["values"]["email"] == "new@x.com" and row["values"]["default_days"] == [0, 2]
    assert row["values"]["default_shift"] is None  # same as their own choice
    assert row["refs"]["preferred_location_ids"] == ["Depot"]
    login(client, "new@x.com")

    assert client.post("/admin/users", headers=admin, json=body).status_code == 409
    assert client.post("/admin/users", headers=admin, json={**body, "email": "o@x.com", "password": None}).status_code == 422
    r = client.post("/admin/users", headers=admin, json={**body, "email": "bad", "name": " "})
    assert r.status_code == 422 and any(e["msg"].startswith("Email:") for e in r.json()["detail"])
    assert client.put(f"/admin/users/{row['id']}", headers=admin, json={**body, "preferred_shift": 99}).status_code == 422

    # changing the email and password: the old sign-in stops working, the old token too
    old = login(client, "new@x.com")
    changed = {**body, "email": "renamed@x.com", "password": "password1"}
    assert client.put(f"/admin/users/{row['id']}", headers=admin, json=changed).status_code == 200
    assert client.get("/auth/me", headers=old).status_code == 401
    login(client, "renamed@x.com")


def test_admin_cannot_lock_themselves_out(client, admin):
    boss = _by_email("boss@x.com").id
    body = {"email": "boss@x.com", "name": "Boss", "role": "admin"}
    for change in ({"role": "manager"}, {"is_active": False}, {"password": "password2"}):
        assert client.put(f"/admin/users/{boss}", headers=admin, json={**body, **change}).status_code == 400, change
    assert client.delete(f"/admin/users/{boss}", headers=admin).status_code == 400
    assert client.put(f"/admin/users/{boss}", headers=admin, json={**body, "name": "Chief"}).status_code == 200


def test_admin_shifts_search_filter_sort_and_delete(client, admin):
    emp, emp2 = _by_email("emp@x.com").id, _by_email("emp2@x.com").id

    def add(employee, day, **more):
        return client.post("/admin/shifts", headers=admin, json={
            "employee_id": employee, "start": f"2030-01-{day:02}T08:00:00Z", "end": f"2030-01-{day:02}T16:00:00Z", **more})

    first, second = add(emp, 7, position="till"), add(emp2, 8, published=True)
    assert first.status_code == 201 and second.status_code == 201, first.text
    assert add(emp, 7).status_code == 409
    assert client.post("/admin/shifts", headers=admin, json={
        "employee_id": emp, "start": "2030-01-09T08:00:00Z", "end": "2030-01-09T07:00:00Z"}).status_code == 422

    def ids(query):
        r = client.get(f"/admin/shifts?{query}", headers=admin)
        assert r.status_code == 200, r.text
        return [i["id"] for i in r.json()["items"]]

    a, b = first.json()["id"], second.json()["id"]
    assert ids("") == [b, a]
    assert ids("sort=employee_id") == [a, b]
    assert ids("q=till") == [a] and ids("q=emp2") == [b] and ids("q=%25") == []
    assert ids(f"q={a}") == [a] and ids(f"q=%23{b}") == [b] and ids("q=999999999999") == []
    assert ids("published=true") == [b] and ids(f"employee_id={emp}") == [a]
    assert ids("from=2030-01-08") == [b] and ids("to=2030-01-07") == [a]
    # 08:00 UTC on the 7th is still the 6th for someone ten hours behind
    assert ids("to=2030-01-06&tz=-600") == [a]
    assert ids("sort=start&limit=1&page=2") == [b]
    assert client.get("/admin/shifts?sort=hashed_password", headers=admin).status_code == 422

    assert client.get(f"/admin/users/{emp}", headers=admin).json()["related"] == ["Also deletes 1 of their shifts"]
    assert client.delete(f"/admin/users/{emp}", headers=admin).status_code == 204
    assert ids("") == [b]
    assert client.delete(f"/admin/shifts/{b}", headers=admin).status_code == 204
    assert client.delete(f"/admin/shifts/{b}", headers=admin).status_code == 404


def test_admin_shift_types_and_locations(client, admin):
    emp = _by_email("emp@x.com").id
    body = {"name": "Night", "start_time": "22:00", "end_time": "06:00"}
    night = client.post("/admin/shift_types", headers=admin, json=body).json()["id"]
    assert client.post("/admin/shift_types", headers=admin, json={**body, "name": "night"}).status_code == 409
    place = client.post("/admin/locations", headers=admin, json={"name": "Pier"}).json()["id"]
    user = {"email": "emp@x.com", "name": "Emp", "preferred_shift": night, "preferred_location_ids": [place]}
    assert client.put(f"/admin/users/{emp}", headers=admin, json=user).status_code == 200
    assert client.get(f"/admin/shift_types/{night}", headers=admin).json()["related"] == ["Cleared as the shift of 1 people"]
    assert client.delete(f"/admin/shift_types/{night}", headers=admin).status_code == 204
    assert client.delete(f"/admin/locations/{place}", headers=admin).status_code == 204
    after = _by_email("emp@x.com")
    assert after.preferred_shift is None and after.preferred_location_ids is None


def test_admin_bulk_actions_are_all_or_nothing(client, admin):
    boss, emp, emp2 = (_by_email(e).id for e in ("boss@x.com", "emp@x.com", "emp2@x.com"))

    def bulk(model, action, ids):
        return client.post(f"/admin/{model}/bulk", headers=admin, json={"action": action, "ids": ids})

    session = login(client, "emp@x.com")
    assert bulk("users", "sign_out", [emp]).json() == {"changed": 1}
    assert client.get("/auth/me", headers=session).status_code == 401
    assert bulk("users", "deactivate", [emp, boss]).status_code == 400
    assert _by_email("emp@x.com").is_active is True  # nothing was applied
    assert bulk("users", "deactivate", [emp, emp2, emp]).json() == {"changed": 2}
    assert _by_email("emp2@x.com").is_active is False
    assert bulk("users", "activate", [emp, emp2]).status_code == 200
    assert bulk("users", "delete", [emp, 999]).status_code == 404 and _by_email("emp@x.com")
    assert bulk("users", "publish", [emp]).status_code == 422 and bulk("users", "delete", []).status_code == 422

    shift = {"employee_id": emp, "start": "2030-01-07T08:00:00Z", "end": "2030-01-07T16:00:00Z"}
    made = client.post("/admin/shifts", headers=admin, json=shift).json()["id"]
    assert bulk("shifts", "publish", [made]).status_code == 200
    assert client.get(f"/admin/shifts/{made}", headers=admin).json()["values"]["published"] is True
    assert bulk("users", "delete", [emp, emp2]).json() == {"changed": 2}
    assert client.get("/admin/shifts", headers=admin).json()["total"] == 0
    places = [client.post("/admin/locations", headers=admin, json={"name": n}).json()["id"] for n in ("A", "B")]
    assert bulk("locations", "delete", places).json() == {"changed": 2}


def test_admin_changes_are_logged(client, admin):
    emp = _by_email("emp@x.com").id
    place = client.post("/admin/locations", headers=admin, json={"name": "Dock"}).json()["id"]
    user = {"email": "emp@x.com", "name": "Emp", "password": "password9", "preferred_location_ids": [place]}
    assert client.put(f"/admin/users/{emp}", headers=admin, json=user).status_code == 200
    assert client.put(f"/admin/users/{emp}", headers=admin, json={**user, "email": "boss@x.com"}).status_code == 409
    assert client.post("/admin/users/bulk", headers=admin, json={"action": "deactivate", "ids": [emp]}).status_code == 200
    assert client.delete(f"/admin/locations/{place}", headers=admin).status_code == 204

    log = client.get("/admin/log", headers=admin).json()
    assert [(e["action"], e["model"]) for e in log["items"]] == [
        ("delete", "locations"), ("deactivate", "users"), ("change", "users"), ("add", "locations")]  # the 409 left nothing
    deleted, deactivated, changed, added = log["items"]
    assert added["changes"] == [{"field": "Name", "before": None, "after": "Dock"}] and added["actor"] == "Boss"
    assert changed["changes"] == [{"field": "Preferred locations", "before": "—", "after": "Dock"},
                                  {"field": "Password changed", "before": None, "after": None}]
    assert deactivated["changes"] == [{"field": "Active", "before": "Yes", "after": "No"}]
    assert deleted["label"] == "Dock" and deleted["changes"][0]["field"] == "Removed from 1 people"
    assert "password9" not in str(log)
    assert client.get("/admin/log?model=users&limit=1&page=2", headers=admin).json()["items"][0]["action"] == "change"
    assert client.get("/admin/log", headers=login(client, "mgr@x.com")).status_code == 403

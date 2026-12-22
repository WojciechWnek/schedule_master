"""Time off: who may book and see it, and what it does to shifts and auto-schedule."""
from tests.test_api import WEEK, D, _prefs, shift

EMP, EMP2 = 2, 3


def book(client, headers, start, end, **more):
    return client.post("/time-off", headers=headers, json={"start_date": start, "end_date": end, **more})


def test_book_list_and_delete_own_time_off(client, employee, manager):
    r = book(client, employee, "2030-01-08", "2030-01-09", note="  Dentist ")
    assert r.status_code == 201, r.text
    row = r.json()
    assert row["user_id"] == EMP and row["note"] == "Dentist" and row["warnings"] == []
    # their own, whatever they ask for
    assert [t["id"] for t in client.get("/time-off", headers=employee).json()] == [row["id"]]
    assert [t["user_id"] for t in client.get(f"/time-off?user_id={EMP2}", headers=employee).json()] == [EMP]
    # the range matches days it touches
    assert len(client.get("/time-off?from=2030-01-09&to=2030-01-20", headers=manager).json()) == 1
    assert client.get("/time-off?from=2030-01-10", headers=manager).json() == []
    assert client.get("/time-off?to=2030-01-07", headers=manager).json() == []
    assert client.delete(f"/time-off/{row['id']}", headers=employee).status_code == 204
    assert client.get("/time-off", headers=manager).json() == []


def test_time_off_is_validated(client, employee):
    assert book(client, employee, "2030-01-09", "2030-01-08").status_code == 422
    assert book(client, employee, "2030-01-01", "2031-06-01").status_code == 422
    assert book(client, employee, "2030-01-08", "2030-01-09").status_code == 201
    # touching days are an overlap; the next day is not
    assert book(client, employee, "2030-01-09", "2030-01-10").status_code == 409
    assert book(client, employee, "2030-01-10", "2030-01-10").status_code == 201


def test_only_managers_book_for_someone_else(client, employee, manager):
    assert book(client, employee, "2030-01-08", "2030-01-08", user_id=EMP2).status_code == 403
    r = book(client, manager, "2030-01-08", "2030-01-08", user_id=EMP2)
    assert r.status_code == 201 and r.json()["user_id"] == EMP2
    assert book(client, manager, "2030-01-08", "2030-01-08", user_id=999).status_code == 422
    # someone else's time off doesn't exist as far as an employee can tell
    assert client.delete(f"/time-off/{r.json()['id']}", headers=employee).status_code == 404
    assert client.get("/time-off", headers=employee).json() == []
    assert client.delete(f"/time-off/{r.json()['id']}", headers=manager).status_code == 204


def test_booking_over_shifts_warns(client, employee, manager):
    client.post("/shifts", json=shift(EMP, D + "08:00:00Z", D + "16:00:00Z"), headers=manager)
    # a draft: the employee can't see it, so it isn't counted for them; the manager is told
    first = book(client, employee, "2030-01-07", "2030-01-07").json()
    assert first["warnings"] == []
    assert book(client, manager, "2030-01-07", "2030-01-07", user_id=EMP2).json()["warnings"] == []
    client.delete(f"/time-off/{first['id']}", headers=employee)
    assert book(client, manager, "2030-01-06", "2030-01-08", user_id=EMP).json()["warnings"] == [
        "1 shift is already scheduled in this period"]
    client.post("/shifts/publish-week", json={"week_start": WEEK, "published": True}, headers=manager)
    assert book(client, employee, "2030-01-20", "2030-01-21").json()["warnings"] == []


def test_a_shift_on_time_off_gets_a_warning_everywhere(client, employee, manager):
    book(client, employee, "2030-01-08", "2030-01-08")
    made = client.post("/shifts", json=shift(EMP, "2030-01-08T08:00:00Z", "2030-01-08T16:00:00Z"), headers=manager)
    assert made.status_code == 201 and made.json()["warnings"] == ["Time off on Tue 8 Jan"]
    ok = client.post("/shifts", json=shift(EMP, D + "08:00:00Z", D + "16:00:00Z"), headers=manager)
    assert ok.json()["warnings"] == []
    # the same text when listed, and when the shift is edited
    q = {"from": "2030-01-01T00:00:00Z", "to": "2030-02-01T00:00:00Z"}
    listed = {s["id"]: s["warnings"] for s in client.get("/shifts", params=q, headers=manager).json()}
    assert listed == {made.json()["id"]: ["Time off on Tue 8 Jan"], ok.json()["id"]: []}
    moved = client.put(f"/shifts/{ok.json()['id']}", json=shift(EMP, "2030-01-08T10:00:00Z", "2030-01-08T18:00:00Z"), headers=manager)
    assert moved.status_code == 409  # overlaps the first one: time off warns, it never blocks, overlap still does
    # a shift that runs into the day counts too
    night = client.post("/shifts", json=shift(EMP, "2030-01-07T22:00:00Z", "2030-01-08T04:00:00Z"), headers=manager)
    assert night.json()["warnings"] == ["Time off on Tue 8 Jan"]


def test_auto_schedule_skips_time_off(client, employee, manager):
    _prefs(client, manager, EMP, 2, [0, 1, 2, 3, 4])
    book(client, employee, "2030-01-08", "2030-01-09")  # Tue and Wed
    r = client.post("/shifts/auto-schedule", json={"week_start": WEEK, "mode": "preferences"}, headers=manager).json()
    assert [s["start"][:10] for s in r["created"]] == ["2030-01-07", "2030-01-10", "2030-01-11"]
    assert sum("time off" in m for m in r["skipped"]) == 2
    assert all(s["warnings"] == [] for s in r["created"])


def test_coverage_mode_does_not_give_the_gap_to_someone_on_time_off(client, employee, manager):
    _prefs(client, manager, EMP, 1, [0])
    book(client, employee, "2030-01-08", "2030-01-08")
    book(client, manager, "2030-01-08", "2030-01-08", user_id=EMP2)
    r = client.post("/shifts/auto-schedule", json={"week_start": WEEK, "mode": "coverage"}, headers=manager).json()
    assert not [s for s in r["created"] if s["start"].startswith("2030-01-08")]
    assert any(m.startswith("Tue") and "time off" in m for m in r["uncovered"])


def test_copy_week_copies_onto_time_off_with_a_warning(client, employee, manager):
    client.post("/shifts", json=shift(EMP, D + "08:00:00Z", D + "16:00:00Z"), headers=manager)
    book(client, employee, "2030-01-14", "2030-01-14")  # the Monday after
    r = client.post("/shifts/copy-week", json={"from_week_start": WEEK, "to_week_start": "2030-01-14T00:00:00Z"}, headers=manager).json()
    assert len(r["created"]) == 1 and r["created"][0]["warnings"] == ["Time off on Mon 14 Jan"]


def test_deleting_a_person_removes_their_time_off(client, employee, manager):
    book(client, employee, "2030-01-08", "2030-01-08")
    assert client.delete(f"/users/{EMP}", headers=manager).status_code in (200, 204)
    assert client.get("/time-off", headers=manager).json() == []

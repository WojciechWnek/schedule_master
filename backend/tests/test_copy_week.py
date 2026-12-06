from datetime import datetime, timedelta, timezone

SRC = "2030-01-07T00:00:00Z"  # Monday
DST = "2030-01-14T00:00:00Z"  # the following Monday


def shift(emp, s, e, position=""):
    return {"employee_id": emp, "start": s, "end": e, "position": position}


def mk(client, headers, emp, s, e, position=""):
    r = client.post("/shifts", json=shift(emp, s, e, position), headers=headers)
    assert r.status_code == 201, r.text
    return r.json()


def week(client, headers, start="2030-01-07T00:00:00Z", end="2030-01-14T00:00:00Z"):
    return client.get("/shifts", params={"from": start, "to": end}, headers=headers).json()


def test_copy_week_copies_shifts_a_week_later(client, manager):
    mk(client, manager, 2, "2030-01-07T08:00:00Z", "2030-01-07T16:00:00Z", "Till")
    mk(client, manager, 3, "2030-01-09T22:00:00Z", "2030-01-10T06:00:00Z", "Night")  # crosses midnight
    r = client.post("/shifts/copy-week", json={"from_week_start": SRC, "to_week_start": DST}, headers=manager)
    assert r.status_code == 200
    body = r.json()
    assert body["skipped"] == [] and len(body["created"]) == 2
    got = {(s["employee_id"], s["start"][:16], s["end"][:16], s["position"]) for s in week(client, manager, DST, "2030-01-21T00:00:00Z")}
    assert got == {
        (2, "2030-01-14T08:00", "2030-01-14T16:00", "Till"),
        (3, "2030-01-16T22:00", "2030-01-17T06:00", "Night"),
    }
    assert len(week(client, manager)) == 2  # the source week is untouched


def test_copy_week_never_changes_or_duplicates_existing_shifts(client, manager):
    mk(client, manager, 2, "2030-01-07T08:00:00Z", "2030-01-07T16:00:00Z")
    mk(client, manager, 2, "2030-01-08T08:00:00Z", "2030-01-08T16:00:00Z")
    mk(client, manager, 2, "2030-01-14T12:00:00Z", "2030-01-14T20:00:00Z")  # clashes with the first copy
    body = {"from_week_start": SRC, "to_week_start": DST}
    first = client.post("/shifts/copy-week", json=body, headers=manager).json()
    assert len(first["created"]) == 1  # only Tuesday's copy fits
    assert len(first["skipped"]) == 1 and "overlaps an existing shift" in first["skipped"][0] and "Emp" in first["skipped"][0]
    again = client.post("/shifts/copy-week", json=body, headers=manager).json()  # re-running adds nothing
    assert again["created"] == [] and len(again["skipped"]) == 2
    assert len(week(client, manager, DST, "2030-01-21T00:00:00Z")) == 2


def test_copy_week_skips_inactive_employees(client, manager):
    mk(client, manager, 2, "2030-01-07T08:00:00Z", "2030-01-07T16:00:00Z")
    client.patch("/users/2", json={"is_active": False}, headers=manager)
    body = client.post("/shifts/copy-week", json={"from_week_start": SRC, "to_week_start": DST}, headers=manager).json()
    assert body["created"] == [] and body["skipped"][0].endswith("employee is inactive")


def test_copy_week_reports_hour_warnings_but_still_copies(client, manager):
    for d in range(5):  # 5 x 12h = 60h > the 48h weekly limit; the long days also exceed nothing daily
        mk(client, manager, 2, f"2030-01-{7 + d:02d}T06:00:00Z", f"2030-01-{7 + d:02d}T18:00:00Z")
    body = client.post("/shifts/copy-week", json={"from_week_start": SRC, "to_week_start": DST}, headers=manager).json()
    assert len(body["created"]) == 5
    assert any("Weekly hours" in w for s in body["created"] for w in s["warnings"])


def test_copy_week_keeps_local_wall_clock_across_a_dst_change(client, manager):
    # Warsaw: +01:00 on Mon 25 Mar 2030, +02:00 on Mon 1 Apr 2030 (clocks changed on Sun 31 Mar)
    mk(client, manager, 2, "2030-03-25T08:00:00+01:00", "2030-03-25T16:00:00+01:00")
    body = {"from_week_start": "2030-03-25T00:00:00+01:00", "to_week_start": "2030-04-01T00:00:00+02:00"}
    created = client.post("/shifts/copy-week", json=body, headers=manager).json()["created"]
    start = datetime.fromisoformat(created[0]["start"]).astimezone(timezone(timedelta(hours=2)))
    assert (start.month, start.day, start.hour) == (4, 1, 8)  # still 08:00 on the wall clock


def test_copy_week_only_copies_shifts_that_start_in_the_source_week(client, manager):
    mk(client, manager, 2, "2030-01-06T22:00:00Z", "2030-01-07T06:00:00Z")  # starts the Sunday before: not copied
    mk(client, manager, 3, "2030-01-13T22:00:00Z", "2030-01-14T06:00:00Z")  # starts on this week's Sunday: copied
    body = client.post("/shifts/copy-week", json={"from_week_start": SRC, "to_week_start": DST}, headers=manager).json()
    assert [s["employee_id"] for s in body["created"]] == [3]


def test_copy_week_empty_source_and_validation(client, manager, employee):
    ok = {"from_week_start": SRC, "to_week_start": DST}
    assert client.post("/shifts/copy-week", json=ok, headers=manager).json() == {"created": [], "skipped": []}
    assert client.post("/shifts/copy-week", json={**ok, "to_week_start": SRC}, headers=manager).status_code == 422
    assert client.post("/shifts/copy-week", json={**ok, "to_week_start": "2030-01-15T00:00:00Z"}, headers=manager).status_code == 422
    assert client.post("/shifts/copy-week", json={**ok, "from_week_start": "2030-01-07T00:00:00"}, headers=manager).status_code == 422
    assert client.post("/shifts/copy-week", json=ok, headers=employee).status_code == 403
    assert client.post("/shifts/copy-week", json=ok).status_code == 401


def test_clear_week_deletes_only_shifts_starting_in_that_week(client, manager, employee):
    mk(client, manager, 2, "2030-01-06T22:00:00Z", "2030-01-07T06:00:00Z")  # runs in from the week before: kept
    mk(client, manager, 2, "2030-01-07T08:00:00Z", "2030-01-07T16:00:00Z")
    mk(client, manager, 3, "2030-01-13T22:00:00Z", "2030-01-14T06:00:00Z")  # starts Sunday night: deleted
    mk(client, manager, 3, "2030-01-14T08:00:00Z", "2030-01-14T16:00:00Z")  # next week: kept
    assert client.post("/shifts/clear-week", json={"week_start": SRC}, headers=employee).status_code == 403
    assert client.post("/shifts/clear-week", json={"week_start": SRC}, headers=manager).json() == {"deleted": 2}
    left = week(client, manager, "2030-01-01T00:00:00Z", "2030-01-30T00:00:00Z")
    assert sorted(s["start"][:16] for s in left) == ["2030-01-06T22:00", "2030-01-14T08:00"]
    assert client.post("/shifts/clear-week", json={"week_start": SRC}, headers=manager).json() == {"deleted": 0}
    assert client.post("/shifts/clear-week", json={"week_start": "2030-01-08T00:00:00Z"}, headers=manager).status_code == 422
    assert client.post("/shifts/clear-week", json={"week_start": "2030-01-07T00:00:00"}, headers=manager).status_code == 422

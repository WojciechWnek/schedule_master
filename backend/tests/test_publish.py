from datetime import UTC

from tests.conftest import Session

WEEK = "2030-01-07T00:00:00Z"  # Monday
NEXT = "2030-01-14T00:00:00Z"
RANGE = {"from": "2030-01-01T00:00:00Z", "to": "2030-01-31T00:00:00Z"}


def mk(client, headers, emp, s, e):
    r = client.post("/shifts", json={"employee_id": emp, "start": s, "end": e, "position": ""}, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()


def seen(client, headers):
    return client.get("/shifts", params=RANGE, headers=headers).json()


def publish(client, headers, week=WEEK, published=True):
    return client.post("/shifts/publish-week", json={"week_start": week, "published": published}, headers=headers)


def test_new_shifts_are_drafts_that_only_managers_see(client, manager, employee):
    made = mk(client, manager, 2, "2030-01-07T08:00:00Z", "2030-01-07T16:00:00Z")
    assert made["published"] is False
    assert [s["published"] for s in seen(client, manager)] == [False]
    assert seen(client, employee) == []


def test_publishing_a_week_makes_its_shifts_visible_to_their_owner_only(client, manager, employee):
    mk(client, manager, 2, "2030-01-07T08:00:00Z", "2030-01-07T16:00:00Z")
    mk(client, manager, 3, "2030-01-08T08:00:00Z", "2030-01-08T16:00:00Z")
    mk(client, manager, 2, "2030-01-14T08:00:00Z", "2030-01-14T16:00:00Z")  # next week stays a draft
    assert publish(client, manager).json() == {"changed": 2}
    mine = seen(client, employee)
    assert [(s["employee_id"], s["start"][:10], s["published"]) for s in mine] == [(2, "2030-01-07", True)]
    assert sorted((s["start"][:10], s["published"]) for s in seen(client, manager)) == [
        ("2030-01-07", True), ("2030-01-08", True), ("2030-01-14", False)]


def test_publish_is_idempotent_and_can_be_reverted(client, manager, employee):
    mk(client, manager, 2, "2030-01-07T08:00:00Z", "2030-01-07T16:00:00Z")
    assert publish(client, manager).json() == {"changed": 1}
    assert publish(client, manager).json() == {"changed": 0}
    assert len(seen(client, employee)) == 1
    assert publish(client, manager, published=False).json() == {"changed": 1}
    assert publish(client, manager, published=False).json() == {"changed": 0}
    assert seen(client, employee) == []
    assert [s["published"] for s in seen(client, manager)] == [False]


def test_only_shifts_starting_in_the_week_are_published(client, manager, employee):
    mk(client, manager, 2, "2030-01-06T22:00:00Z", "2030-01-07T06:00:00Z")  # starts the Sunday before
    mk(client, manager, 2, "2030-01-13T22:00:00Z", "2030-01-14T06:00:00Z")  # starts on this week's Sunday
    assert publish(client, manager).json() == {"changed": 1}
    assert [s["start"][:10] for s in seen(client, employee)] == ["2030-01-13"]


def test_editing_a_published_shift_keeps_it_published(client, manager, employee):
    sid = mk(client, manager, 2, "2030-01-07T08:00:00Z", "2030-01-07T16:00:00Z")["id"]
    publish(client, manager)
    body = {"employee_id": 2, "start": "2030-01-07T09:00:00Z", "end": "2030-01-07T17:00:00Z", "position": "Till"}
    r = client.put(f"/shifts/{sid}", json=body, headers=manager)
    assert r.status_code == 200 and r.json()["published"] is True
    assert [s["position"] for s in seen(client, employee)] == ["Till"]


def test_copy_week_and_auto_schedule_create_drafts(client, manager, employee):
    mk(client, manager, 2, "2030-01-07T08:00:00Z", "2030-01-07T16:00:00Z")
    publish(client, manager)
    copied = client.post("/shifts/copy-week", json={"from_week_start": WEEK, "to_week_start": NEXT}, headers=manager).json()
    assert [s["published"] for s in copied["created"]] == [False]
    client.put("/users/2/preferences", json={"shift": 1, "days": [0, 1, 2, 3, 4]}, headers=manager)
    auto = client.post("/shifts/auto-schedule", json={"week_start": "2030-01-21T00:00:00Z", "mode": "preferences"}, headers=manager).json()
    assert auto["created"] and all(s["published"] is False for s in auto["created"])
    assert [s["start"][:10] for s in seen(client, employee)] == ["2030-01-07"]  # the drafts stay hidden


def test_employees_hour_warnings_ignore_hidden_drafts(client, manager, employee):
    for d in range(4):  # 4 x 12h published = 48h: at the weekly limit, not over it
        mk(client, manager, 2, f"2030-01-{7 + d:02d}T06:00:00Z", f"2030-01-{7 + d:02d}T18:00:00Z")
    publish(client, manager)
    mk(client, manager, 2, "2030-01-11T06:00:00Z", "2030-01-11T18:00:00Z")  # a draft that pushes the week to 60h
    assert any("Weekly hours" in w for s in seen(client, manager) for w in s["warnings"])  # managers see the overrun
    assert all(s["warnings"] == [] for s in seen(client, employee))  # employees can't learn about the draft from it


def test_publish_week_permissions_and_validation(client, manager, employee):
    assert publish(client, employee).status_code == 403
    assert client.post("/shifts/publish-week", json={"week_start": WEEK}).status_code == 401
    assert publish(client, manager, week="2030-01-08T00:00:00Z").status_code == 422  # not a Monday
    assert client.post("/shifts/publish-week", json={"week_start": "2030-01-07T00:00:00"}, headers=manager).status_code == 422
    assert client.post("/shifts/publish-week", json={"week_start": WEEK}, headers=manager).json() == {"changed": 0}


def test_schema_default_for_rows_created_outside_the_api(client, manager, employee):
    # a row inserted without going through the API still gets a draft/published value, never NULL
    from datetime import datetime

    from app.models import Shift
    with Session() as db:
        t = datetime(2030, 1, 9, 8, tzinfo=UTC)
        db.add(Shift(employee_id=2, start=t, end=t.replace(hour=16)))
        db.commit()
    assert [s["published"] for s in seen(client, manager)] == [False]

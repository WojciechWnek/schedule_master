from datetime import UTC, datetime
from types import SimpleNamespace

from app.services.export import csv_safe, fold, shifts_ics

RANGE = {"from": "2030-01-07T00:00:00+01:00", "to": "2030-01-14T00:00:00+01:00"}
WEEK = "2030-01-07T00:00:00Z"


def mk(client, headers, emp, s, e, position=""):
    r = client.post("/shifts", json={"employee_id": emp, "start": s, "end": e, "position": position}, headers=headers)
    assert r.status_code == 201, r.text


def publish(client, headers):
    client.post("/shifts/publish-week", json={"week_start": WEEK, "published": True}, headers=headers)


def get(client, headers, kind, **extra):
    return client.get(f"/shifts/export.{kind}", params={**RANGE, **extra}, headers=headers)


def test_csv_uses_the_requested_offset_and_marks_drafts(client, manager):
    mk(client, manager, 2, "2030-01-07T08:00:00Z", "2030-01-07T16:30:00Z", "Bar")
    r = get(client, manager, "csv")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/csv")
    assert "attachment" in r.headers["content-disposition"]
    assert r.headers["cache-control"] == "no-store"
    lines = r.content.decode("utf-8-sig").splitlines()
    assert lines[0] == "Employee,Start date,Start time,End date,End time,Hours,Position,Status"
    assert lines[1].endswith(",2030-01-07,09:00,2030-01-07,17:30,8.50,Bar,Draft")  # +01:00 offset applied


def test_employee_export_has_only_own_published_shifts_and_no_status(client, manager, employee):
    mk(client, manager, 2, "2030-01-07T08:00:00Z", "2030-01-07T16:00:00Z")
    mk(client, manager, 3, "2030-01-08T08:00:00Z", "2030-01-08T16:00:00Z")
    assert len(get(client, employee, "csv").content.decode("utf-8-sig").splitlines()) == 1  # header only: still a draft
    assert "BEGIN:VEVENT" not in get(client, employee, "ics").text
    publish(client, manager)
    rows = get(client, employee, "csv").content.decode("utf-8-sig").splitlines()
    assert len(rows) == 2 and "Status" not in rows[0]
    assert get(client, employee, "ics").text.count("BEGIN:VEVENT") == 1
    assert get(client, employee, "csv", employee_id=3).content.decode("utf-8-sig").count("\n") == 2  # filter ignored


def test_export_requires_login_and_a_tz_aware_bounded_range(client, manager):
    assert client.get("/shifts/export.csv", params=RANGE).status_code == 401
    assert get(client, manager, "csv", **{"from": "2030-01-07T00:00:00"}).status_code == 422
    assert get(client, manager, "ics", **{"to": "2031-01-07T00:00:00Z"}).status_code == 422


def test_csv_neutralises_formulas(client, manager):
    mk(client, manager, 2, "2030-01-07T08:00:00Z", "2030-01-07T16:00:00Z", "=HYPERLINK(\"x\")")
    assert "'=HYPERLINK" in get(client, manager, "csv").content.decode("utf-8-sig")
    assert csv_safe("=1") == "'=1" and csv_safe("@a") == "'@a" and csv_safe("Anna") == "Anna"


def test_ics_has_utc_events_stable_uids_and_escaping(client, manager):
    mk(client, manager, 2, "2030-01-07T08:00:00Z", "2030-01-07T16:00:00Z", "Bar, floor; 1")
    first = get(client, manager, "ics")
    assert first.headers["content-type"].startswith("text/calendar")
    body = first.text
    assert body.startswith("BEGIN:VCALENDAR\r\n") and body.endswith("END:VCALENDAR\r\n")
    assert "DTSTART:20300107T080000Z" in body and "DTEND:20300107T160000Z" in body
    assert "\\, floor\\; 1 (draft)" in body
    assert "STATUS:TENTATIVE" in body
    uid = [x for x in body.split("\r\n") if x.startswith("UID:")]
    assert uid == [x for x in get(client, manager, "ics").text.split("\r\n") if x.startswith("UID:")]


def test_ics_folds_long_lines_without_splitting_characters():
    s = SimpleNamespace(id=1, start=datetime(2030, 1, 7, 8, tzinfo=UTC), end=datetime(2030, 1, 7, 9, tzinfo=UTC),
                        position="ł" * 100, published=True)
    out = shifts_ics([(s, "Zoë")], for_manager=True, now=datetime(2030, 1, 1, tzinfo=UTC))
    for line in out.split("\r\n"):
        assert len(line.encode()) <= 75
    unfolded = out.replace("\r\n ", "")
    assert "SUMMARY:Zoë: " + "ł" * 100 in unfolded
    assert fold("short") == "short"

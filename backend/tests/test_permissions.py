"""Who may call what. Every route that changes something, or shows other people, is listed by exclusion: a new endpoint
is closed to employees unless it is added here."""
import re

from fastapi.routing import APIRoute

from app.main import app

# All an employee may change: their own account, preferences and time off (the time-off routes check whose it is).
EMPLOYEE_WRITES = {("PATCH", "/auth/me"), ("POST", "/auth/change-password"), ("PUT", "/users/{user_id}/preferences"),
                   ("POST", "/time-off"), ("DELETE", "/time-off/{time_off_id}")}
PUBLIC = {("POST", "/auth/login"), ("POST", "/auth/register")}


def _routes():
    for route in app.routes:
        if isinstance(route, APIRoute):
            for method in route.methods:
                yield method, route.path


def _call(client, method, path, headers):
    url = re.sub(r"\{name\}", "users", path)
    url = re.sub(r"\{\w+\}", "999", url)
    return client.request(method, url, headers=headers, json={} if method != "GET" else None).status_code


def test_employees_can_change_only_their_own_things(client, employee):
    checked = 0
    for method, path in _routes():
        if method == "GET" or (method, path) in EMPLOYEE_WRITES | PUBLIC:
            continue
        assert _call(client, method, path, employee) == 403, (method, path)
        checked += 1
    assert checked > 15
    # someone else's preferences are not their own
    assert client.put("/users/999/preferences", headers=employee, json={}).status_code == 403


def test_managers_run_the_app_but_not_the_admin_panel(client, manager):
    for method, path in _routes():
        if (method, path) in PUBLIC:
            continue
        status = _call(client, method, path, manager)
        if path.startswith("/admin"):
            assert status == 403, (method, path)
        else:
            assert status != 403, (method, path)

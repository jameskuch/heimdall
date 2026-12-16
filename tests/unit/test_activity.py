"""The Settings tab's Activity (2.94.0): who is asking the server what, and the builds
each person started.  The user's request of 2026-12-15, as the site's admin."""

from __future__ import annotations

import threading
import time

import pytest
from fastapi.testclient import TestClient

from sbfsem_web.activity import ActivityLog, redact_query, request_kind
from sbfsem_web.api import admin
from sbfsem_web.auth import UserStore
from sbfsem_web.jobs import MeshJobStore

# --- the log ---------------------------------------------------------------------


class Clock:
    def __init__(self, t: float = 1000.0) -> None:
        self.t = t

    def __call__(self) -> float:
        return self.t


def test_a_request_is_a_page_a_poll_or_an_api_call():
    assert request_kind("GET", "/") == "page"
    assert request_kind("POST", "/login") == "page"
    assert request_kind("GET", "/api/mesh-jobs/abc123") == "poll"
    assert request_kind("DELETE", "/api/mesh-jobs/abc123") == "api", "a cancel is not a poll"
    assert request_kind("GET", "/api/build") == "poll"
    assert request_kind("GET", "/api/admin/activity") == "poll"
    assert request_kind("GET", "/api/neurons/RC1/1178/mesh-job") == "api"


def test_a_secret_in_a_query_string_is_never_kept():
    assert redact_query("") == ""
    assert redact_query("method=voxel2&copy=neighbor.1") == "method=voxel2&copy=neighbor.1"
    kept = redact_query("token=abc123&method=voxel2&api_key=zz&code=XYZ&state=s1&password=pw")
    for secret in ("abc123", "zz", "XYZ", "s1", "pw"):
        assert secret not in kept, secret
    assert kept.startswith("token=(hidden)&method=voxel2&api_key=(hidden)")
    assert len(redact_query("a=" + "x" * 1000)) == 240


def test_the_log_keeps_a_line_per_person_and_the_latest_requests():
    clock = Clock()
    log = ActivityLog(keep=5, clock=clock)
    a = log.begin("GET", "/api/neurons/RC1/1178/summary", "", "alice", "user")
    clock.t += 0.25
    log.end(a, 200)
    poll = log.begin("GET", "/api/mesh-jobs/x1", "wait=20", "alice", "user")
    waiting = log.begin("GET", "/api/neurons/RC2/5/mesh-job", "method=voxel2", "bob", "user")
    deploy = log.begin("GET", "/api/health", "", None, "machine")
    log.end(deploy, 200)
    failed = log.begin("GET", "/api/neurons/RC1/943/skeleton", "", "alice", "user")
    log.end(failed, 503)
    clock.t += 1.0

    report = log.report()
    people = {p["user"] or p["origin"]: p for p in report["people"]}
    assert list(people) == ["alice", "bob", "machine"], "the latest seen first"
    alice = people["alice"]
    assert (alice["requests"], alice["polls"], alice["failed"], alice["in_flight"]) == (2, 1, 1, 0)
    assert alice["cells"] == ["RC1 c943", "RC1 c1178"], "the latest cell first"
    assert people["bob"]["in_flight"] == 1
    assert [e["path"] for e in report["in_flight"]] == ["/api/neurons/RC2/5/mesh-job"], \
        "a poll in flight is listed only with the polls"
    assert report["recent"][-1]["ms"] == 250.0
    assert [e["path"] for e in report["recent"]] == [
        "/api/neurons/RC1/943/skeleton", "/api/neurons/RC1/1178/summary"], "newest first, no polls"
    with_polls = log.report(polls=True)
    assert "/api/health" in [e["path"] for e in with_polls["recent"]]
    assert "/api/mesh-jobs/x1" in [e["path"] for e in with_polls["in_flight"]]
    assert [e["user"] for e in log.report(user="bob")["in_flight"]] == ["bob"]
    assert log.report(user="machine", polls=True)["recent"][0]["origin"] == "machine"
    assert log.report(limit=1)["recent"][0]["path"] == "/api/neurons/RC1/943/skeleton"

    log.end(poll, 200)
    log.end(waiting, 200)
    for _ in range(10):
        log.end(log.begin("GET", "/api/volumes", "", "carol", "user"), 200)
    assert len(log.report(polls=True, limit=100)["recent"]) == 5, "the ring holds what it was told"
    assert {p["user"] for p in log.report()["people"]} >= {"alice", "bob", "carol"}, \
        "a person's line outlives their requests in the ring"


def test_the_last_five_minutes_count_only_requests_in_them():
    clock = Clock()
    log = ActivityLog(clock=clock)
    log.end(log.begin("GET", "/api/volumes", "", "alice", "user"), 200)
    clock.t += 301
    log.end(log.begin("GET", "/api/volumes", "", "alice", "user"), 200)
    (alice,) = log.report()["people"]
    assert (alice["requests"], alice["recent"]) == (2, 1)


# --- through the app --------------------------------------------------------------


@pytest.fixture()
def admin_alice(monkeypatch, tmp_path):
    """Sign-in on, alice an admin and signed in, bob signed in in another client."""
    from sbfsem_web.app import create_app

    auth_dir = tmp_path / "auth"
    store = UserStore(auth_dir / "users.json")
    store.add("alice", "sesame")
    store.add("bob", "opensesame")
    monkeypatch.setenv("SBFSEM_AUTH_DIR", str(auth_dir))
    monkeypatch.setenv(admin.ADMIN_ENV, "alice")
    monkeypatch.delenv("INVOCATION_ID", raising=False)
    app = create_app()
    with TestClient(app) as alice, TestClient(app) as bob:
        alice.post("/login", data={"username": "alice", "password": "sesame", "next": "/"})
        bob.post("/login", data={"username": "bob", "password": "opensesame", "next": "/"})
        yield alice, bob


def test_an_admin_sees_who_asked_what_and_nobody_else_does(admin_alice):
    alice, bob = admin_alice
    bob.get("/api/volumes")
    bob.get("/api/neurons/RC1/1178/summary?token=s3cret")
    bob.get("/api/build")
    assert bob.get("/api/admin/activity").status_code == 403, "an admin's only"

    report = alice.get("/api/admin/activity").json()
    assert report["viewer"] == "alice"
    people = {p["user"] or p["origin"]: p for p in report["people"]}
    assert {"alice", "bob", "guest"} <= set(people), "the sign-in page was a guest's"
    bobs = [e for e in report["recent"] if e["user"] == "bob"]
    assert [(e["method"], e["path"], e["status"]) for e in bobs[:2]] == [
        ("GET", "/api/neurons/RC1/1178/summary", 404),
        ("GET", "/api/volumes", 200),
    ], "newest first; his polls (the build stamp, the refused activity) are hidden"
    assert bobs[0]["query"] == "token=(hidden)"
    assert people["bob"]["cells"] == ["RC1 c1178"]
    assert not any(e["path"].startswith("/static/") for e in report["recent"])
    assert report["builds"] == {**report["builds"], "active": [], "ended": []}

    only_bob = alice.get("/api/admin/activity", params={"user": "bob", "polls": "true"}).json()
    assert {e["user"] for e in only_bob["recent"]} == {"bob"}
    assert only_bob["recent"][0]["path"] == "/api/admin/activity", "his refused poll, with the polls"
    # A path that needs no sign-in is not looked up: the build stamp is a guest's.
    guest = alice.get("/api/admin/activity", params={"user": "guest", "polls": "true"}).json()
    assert "/api/build" in [e["path"] for e in guest["recent"]]
    assert "/api/admin/activity" not in [e["path"] for e in alice.get("/api/admin/activity").json()["in_flight"]], \
        "the request asking is not listed as waiting"


def test_nobody_signed_out_sees_the_activity(monkeypatch, tmp_path):
    from sbfsem_web.app import create_app

    auth_dir = tmp_path / "auth"
    UserStore(auth_dir / "users.json").add("alice", "sesame")
    monkeypatch.setenv("SBFSEM_AUTH_DIR", str(auth_dir))
    monkeypatch.setenv(admin.ADMIN_ENV, "alice")
    with TestClient(create_app()) as client:
        assert client.get("/api/admin/activity").status_code == 401


# --- who started each build -----------------------------------------------------


def test_a_job_names_who_asked_for_it_and_who_joined_it():
    store = MeshJobStore(workers=1, memory_mb=1000)
    release = threading.Event()
    try:
        job = store.submit("k", lambda: release.wait(5) and "mesh", label="c1 RC1 voxel2", user="alice")
        joined = store.submit("k", lambda: "never", user="bob")
        again = store.submit("k", lambda: "never", user="alice")
        unnamed = store.submit("k", lambda: "never", user=None)
        assert job is joined is again is unnamed
        assert job.users == ["alice", "bob"] and job.waiters == 4
        report = store.report()
        (line,) = report["active"]
        assert (line["label"], line["users"], line["waiters"]) == ("c1 RC1 voxel2", ["alice", "bob"], 4)
        assert store.load()["active"][0]["users"] == ["alice", "bob"]
        release.set()
        deadline = time.time() + 5
        while not job.ended and time.time() < deadline:
            time.sleep(0.01)
        assert job.status == "done"
        (ended,) = store.report()["ended"]
        assert (ended["id"], ended["status"], ended["users"]) == (job.id, "done", ["alice", "bob"])
        assert ended["run_s"] is not None
        # A finished job handed to a later request is not that person's build.
        store.submit("k", lambda: "never", user="carol")
        assert job.users == ["alice", "bob"]
    finally:
        release.set()
        store.close()


def test_an_ended_job_is_listed_once_however_it_ended():
    store = MeshJobStore(workers=1, memory_mb=1000)
    hold = threading.Event()
    try:
        first = store.submit("a", lambda: hold.wait(5), user="alice")
        queued = store.submit("b", lambda: "never", kind="deviation", user="bob")
        assert store.cancel(queued.id) and queued.status == "cancelled"
        failing = store.submit("c", lambda: 1 / 0, user="carol")
        hold.set()
        deadline = time.time() + 5
        while not (first.ended and failing.ended) and time.time() < deadline:
            time.sleep(0.01)
        time.sleep(0.05)  # the cancelled job's own run returns too, and must not list it again
        ended = store.report()["ended"]
        assert sorted(e["id"] for e in ended) == sorted([first.id, queued.id, failing.id])
        by_id = {e["id"]: e for e in ended}
        assert by_id[queued.id]["status"] == "cancelled" and by_id[queued.id]["kind"] == "deviation"
        assert by_id[failing.id]["status"] == "error" and "division" in by_id[failing.id]["detail"]
    finally:
        hold.set()
        store.close()

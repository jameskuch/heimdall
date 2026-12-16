"""The Settings tab's Activity (2.94.0): who is asking the server what, and the builds
each person started.  The user's request of 2026-12-15, as the site's admin."""

from __future__ import annotations

import json
import threading
import time

import pytest
from fastapi.testclient import TestClient

from sbfsem_web.activity import (
    AGENT_MAX,
    ActivityDisk,
    ActivityLog,
    kept_on_disk,
    redact_query,
    request_kind,
)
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
    # A visible tab's minute check of its cells is a poll; Check Viking pressed is not.
    assert request_kind("POST", "/api/neurons/freshness", "timer=1") == "poll"
    assert request_kind("POST", "/api/neurons/freshness") == "api"
    assert request_kind("POST", "/api/neurons/freshness", "timer=10") == "api"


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
    # A path that needs no sign-in is not checked, but is credited to the name its cookie
    # carries (2.101.2): bob's build stamp is his, not a guest's.
    assert ("bob", "/api/build") in [(e["user"], e["path"]) for e in only_bob["recent"]]
    guest = alice.get("/api/admin/activity", params={"user": "guest", "polls": "true"}).json()
    assert "/api/build" not in [e["path"] for e in guest["recent"]]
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


# --- kept across restarts (2.96.0) -------------------------------------------------

DAY = 86400.0
#: 2026-12-16 10:00 UTC.
T0 = 1797415200.0


def _visit(log, user, path, status=200, clock=None, kind_path=None):
    entry = log.begin("GET", path, "", user, "user" if user else "machine")
    if clock is not None:
        clock.t += 0.05
    log.end(entry, status)
    return entry


def test_a_restart_reads_back_the_people_the_requests_and_the_builds(tmp_path):
    clock = Clock(T0)
    first = ActivityLog(clock=clock)
    first.attach(tmp_path, keep_days=30)
    _visit(first, "alice", "/api/neurons/RC1/1178/summary", clock=clock)
    _visit(first, "alice", "/api/volumes", status=404, clock=clock)
    _visit(first, "bob", "/api/neurons/RC2/5/skeleton", status=500, clock=clock)
    _visit(first, "alice", "/api/mesh-jobs/abc", clock=clock)
    first.record_job({"id": "j1", "kind": "mesh", "label": "c1178 RC1 voxel2", "status": "done",
                      "users": ["alice"], "finished": clock.t, "created": clock.t - 5})
    first.detach()
    assert (tmp_path / "state.json").exists()
    assert [d["day"] for d in ActivityDisk(tmp_path, clock=clock).days()] == ["2026-12-16"]

    clock.t += 120
    second = ActivityLog(clock=clock)
    second.attach(tmp_path, keep_days=30)
    try:
        report = second.report()
        people = {p["user"]: p for p in report["people"]}
        alice = people["alice"]
        assert (alice["requests"], alice["polls"], alice["refused"]) == (2, 1, 1)
        assert alice["cells"] == ["RC1 c1178"] and alice["first_seen"] == pytest.approx(T0)
        assert alice["recent"] == 2, "the last five minutes span the restart"
        assert people["bob"]["failed"] == 1
        assert [e["path"] for e in report["recent"]] == [
            "/api/neurons/RC2/5/skeleton", "/api/volumes", "/api/neurons/RC1/1178/summary"]
        assert [j["id"] for j in second.ended_jobs()] == ["j1"]
        assert report["history"]["on"] and report["history"]["first_day"] == "2026-12-16"
        # The ids go on from the last one read back.
        e = second.begin("GET", "/api/volumes", "", "carol", "user")
        assert e.id > max(r["id"] for r in report["recent"])
        second.end(e, 200)
    finally:
        second.detach()


def test_a_crash_loses_no_more_than_the_lines_not_yet_written(tmp_path):
    """The people are saved every minute; a start counts the requests written after."""
    clock = Clock(T0)
    first = ActivityLog(clock=clock)
    first.attach(tmp_path)
    _visit(first, "alice", "/api/volumes", clock=clock)
    first._disk.save_state()  # the minute's save
    clock.t += 10
    _visit(first, "alice", "/api/neurons/RC1/943/summary", clock=clock)
    deadline = time.time() + 5
    while first._disk.written < 2 and time.time() < deadline:
        time.sleep(0.02)
    # A crash: the thread is never stopped, nothing more is saved.
    second = ActivityLog(clock=clock)
    second.attach(tmp_path)
    try:
        (alice,) = [p for p in second.report()["people"] if p["user"] == "alice"]
        assert alice["requests"] == 2 and alice["cells"] == ["RC1 c943"]
    finally:
        second.detach()
        first.detach()


def test_past_days_are_gzipped_and_days_past_the_keep_removed(tmp_path):
    clock = Clock(T0 - 40 * DAY)
    disk = ActivityDisk(tmp_path, keep_days=30, clock=clock)
    disk._write([{"t": "req", "id": 1, "at": clock.t, "user": "old", "origin": "user", "method": "GET",
                  "path": "/api/volumes", "query": "", "kind": "api", "status": 200, "ms": 1}])
    clock.t = T0 - DAY
    disk._write([{"t": "req", "id": 2, "at": clock.t, "user": "alice", "origin": "user", "method": "GET",
                  "path": "/api/volumes", "query": "", "kind": "api", "status": 200, "ms": 1}])
    clock.t = T0
    disk._write([{"t": "req", "id": 3, "at": clock.t, "user": "alice", "origin": "user", "method": "GET",
                  "path": "/api/volumes", "query": "", "kind": "api", "status": 200, "ms": 1}])
    disk.close()
    names = sorted(p.name for p in tmp_path.iterdir())
    assert names == ["activity-2026-12-15.jsonl.gz", "activity-2026-12-16.jsonl"], names
    # A day written again after it was packed (a request that ended past midnight) is merged.
    clock.t = T0 - DAY + 100
    disk2 = ActivityDisk(tmp_path, keep_days=30, clock=clock)
    disk2._write([{"t": "req", "id": 4, "at": clock.t, "user": "bob", "origin": "user", "method": "GET",
                   "path": "/api/volumes", "query": "", "kind": "api", "status": 200, "ms": 1}])
    disk2.close()
    clock.t = T0
    ActivityDisk(tmp_path, keep_days=30, clock=clock).tidy()
    assert sorted(p.name for p in tmp_path.iterdir()) == ["activity-2026-12-15.jsonl.gz",
                                                          "activity-2026-12-16.jsonl"]
    ids = [r["id"] for r in ActivityDisk(tmp_path, clock=clock).records(T0 - 2 * DAY, T0 + 1)]
    assert ids == [2, 4, 3]


def test_a_cut_last_line_is_skipped_not_fatal(tmp_path):
    clock = Clock(T0)
    disk = ActivityDisk(tmp_path, clock=clock)
    disk._write([{"t": "req", "id": 1, "at": T0, "user": "alice", "origin": "user", "method": "GET",
                  "path": "/api/volumes", "query": "", "kind": "api", "status": 200, "ms": 1}])
    disk.close()
    with open(tmp_path / "activity-2026-12-16.jsonl", "a", encoding="utf-8") as fh:
        fh.write('{"t":"req","id":2,"at":17974')
    requests, _ = ActivityDisk(tmp_path, clock=clock).tail(100)
    assert [r["id"] for r in requests] == [1]


def test_history_answers_a_past_day_in_the_live_reports_shape(tmp_path):
    clock = Clock(T0 - DAY)
    log = ActivityLog(clock=clock)
    log.attach(tmp_path)
    try:
        _visit(log, "alice", "/api/neurons/RC1/1178/summary", clock=clock)
        _visit(log, "alice", "/api/mesh-jobs/x", clock=clock)
        _visit(log, "bob", "/api/volumes", status=403, clock=clock)
        log.record_job({"id": "j1", "kind": "mesh", "label": "c1178", "status": "error", "users": ["alice"],
                        "created": clock.t - 3, "finished": clock.t})
        clock.t = T0
        _visit(log, "carol", "/api/volumes", clock=clock)
        deadline = time.time() + 5
        while log._disk.written < 5 and time.time() < deadline:
            time.sleep(0.02)

        past = log.history(T0 - DAY - 60, T0 - DAY + 3600)
        assert past["range"] == [T0 - DAY - 60, T0 - DAY + 3600]
        assert [p["user"] for p in past["people"]] == ["bob", "alice"], "only who was seen in the span"
        alice = next(p for p in past["people"] if p["user"] == "alice")
        assert (alice["requests"], alice["polls"], alice["recent"], alice["in_flight"]) == (1, 1, None, None)
        assert [r["path"] for r in past["recent"]] == ["/api/volumes", "/api/neurons/RC1/1178/summary"]
        assert past["total"] == 2 and past["in_flight"] == []
        assert [j["id"] for j in past["builds"]["ended"]] == ["j1"]
        assert log.history(T0 - DAY - 60, T0 - DAY + 3600, polls=True)["total"] == 3
        assert [r["user"] for r in log.history(T0 - DAY - 60, T0, user="bob")["recent"]] == ["bob"]
        assert log.history(T0 - DAY - 60, T0 - DAY + 3600, limit=1)["recent"][0]["user"] == "bob"

        lines = [json.loads(line) for line in log.export(T0 - DAY - 60, T0 + 60)]
        assert [r["t"] for r in lines].count("job") == 1 and len(lines) == 5
        assert [r["user"] for r in map(json.loads, log.export(T0 - DAY - 60, T0 + 60, polls=False, user="alice"))
                if r["t"] == "req"] == ["alice"]
    finally:
        log.detach()


def test_the_routes_for_past_days_are_an_admins_and_bounded(admin_alice):
    alice, bob = admin_alice
    bob.get("/api/volumes")
    now = time.time()
    assert bob.get("/api/admin/activity/history", params={"start": now - 60, "end": now + 1}).status_code == 403
    assert bob.get("/api/admin/activity/export", params={"start": now - 60, "end": now + 1}).status_code == 403
    deadline = time.time() + 5
    while time.time() < deadline:
        past = alice.get("/api/admin/activity/history", params={"start": now - 60, "end": now + 1}).json()
        if any(r["user"] == "bob" for r in past["recent"]):
            break
        time.sleep(0.1)
    assert ("bob", "/api/volumes") in [(r["user"], r["path"]) for r in past["recent"]]
    assert past["history"]["on"] is True
    too_long = alice.get("/api/admin/activity/history", params={"start": now - 8 * DAY, "end": now})
    assert too_long.status_code == 400
    backwards = alice.get("/api/admin/activity/history", params={"start": now, "end": now - 1})
    assert backwards.status_code == 400
    export = alice.get("/api/admin/activity/export", params={"start": now - 60, "end": now + 1})
    assert export.status_code == 200 and "attachment" in export.headers["content-disposition"]
    assert any(json.loads(line)["path"] == "/api/volumes" for line in export.text.splitlines())


def test_the_jobs_store_hands_each_ended_job_to_the_log():
    seen = []
    store = MeshJobStore(workers=1, memory_mb=1000, on_end=seen.append)
    try:
        job = store.submit("k", lambda: "mesh", user="alice")
        deadline = time.time() + 5
        while not seen and time.time() < deadline:
            time.sleep(0.01)
        assert [(line["id"], line["users"], line["status"]) for line in seen] == [(job.id, ["alice"], "done")]
    finally:
        store.close()


def test_memory_only_when_the_days_are_zero(monkeypatch, tmp_path):
    from sbfsem_web.app import create_app

    monkeypatch.setenv("SBFSEM_ACTIVITY_DIR", str(tmp_path / "activity"))
    monkeypatch.setenv("SBFSEM_ACTIVITY_DAYS", "0")
    monkeypatch.setenv("SBFSEM_AUTH_DIR", str(tmp_path / "no-auth"))
    with TestClient(create_app()) as client:
        client.get("/api/volumes")
        assert client.get("/api/admin/activity").json()["history"] == {"on": False}
    assert not (tmp_path / "activity").exists()


def test_the_admins_own_polls_stay_in_memory_and_off_disk(tmp_path):
    """The user's decision of 2026-12-15: they were 39% of production's lines."""
    assert not kept_on_disk("poll", "/api/admin/activity")
    assert not kept_on_disk("poll", "/api/admin/status")
    assert kept_on_disk("poll", "/api/build"), "everyone's build-stamp poll is still written"
    assert kept_on_disk("poll", "/api/mesh-jobs/abc")
    assert kept_on_disk("api", "/api/admin/activity/history"), "an admin reading a past day is written"
    assert kept_on_disk("api", "/api/admin/restart")

    clock = Clock(T0)
    log = ActivityLog(clock=clock)
    log.attach(tmp_path)
    try:
        for path in ("/api/admin/activity", "/api/admin/status", "/api/build", "/api/admin/activity/history"):
            e = log.begin("GET", path, "", "jkuchen", "user")
            clock.t += 0.01
            log.end(e, 200)
        live = log.report(polls=True)
        assert [r["path"] for r in live["recent"]] == [
            "/api/admin/activity/history", "/api/build", "/api/admin/status", "/api/admin/activity"]
        (person,) = live["people"]
        assert (person["requests"], person["polls"]) == (1, 3)
        deadline = time.time() + 5
        while log._disk.written < 2 and time.time() < deadline:
            time.sleep(0.02)
        time.sleep(0.1)
        assert log._disk.written == 2
        on_disk = [json.loads(line)["path"] for line in log.export(T0 - 60, T0 + 60)]
        assert on_disk == ["/api/build", "/api/admin/activity/history"]
        assert [r["path"] for r in log.history(T0 - 60, T0 + 60, polls=True)["recent"]] == [
            "/api/admin/activity/history", "/api/build"]
    finally:
        log.detach()
    # Read back after a restart: the counts from state.json still include them.
    again = ActivityLog(clock=clock)
    again.attach(tmp_path)
    try:
        (person,) = again.report()["people"]
        assert (person["requests"], person["polls"]) == (1, 3)
    finally:
        again.detach()


def test_a_span_reads_the_same_without_a_disk():
    clock = Clock(T0)
    log = ActivityLog(clock=clock)
    for path in ("/api/admin/activity", "/api/volumes"):
        e = log.begin("GET", path, "", "jkuchen", "user")
        log.end(e, 200)
    assert [r["path"] for r in log.history(T0 - 60, T0 + 60, polls=True)["recent"]] == ["/api/volumes"]


# --- who "not signed in" is (2.101.2) ----------------------------------------------


def test_a_guest_is_seen_by_address_and_browser_and_what_the_sign_in_turned_away(monkeypatch, tmp_path):
    """The user's question of 2026-12-15: who is "not signed in", and is it a hacker?"""
    from sbfsem_web.app import create_app

    auth_dir = tmp_path / "auth"
    UserStore(auth_dir / "users.json").add("alice", "sesame")
    monkeypatch.setenv("SBFSEM_AUTH_DIR", str(auth_dir))
    monkeypatch.setenv(admin.ADMIN_ENV, "alice")
    app = create_app()
    bot = "Mozilla/5.0 (compatible; zgrab/0.x)"
    with TestClient(app) as alice, TestClient(app, client=("203.0.113.9", 5555), headers={"User-Agent": bot}) as stranger:
        alice.post("/login", data={"username": "alice", "password": "sesame", "next": "/"})
        alice.get("/api/build")
        assert stranger.get("/.env", follow_redirects=False).status_code == 302
        assert stranger.get("/api/volumes").status_code == 401
        assert stranger.get("/static/js/app.js", follow_redirects=False).status_code == 302
        stranger.get("/login?next=/.env")
        assert stranger.post("/login", data={"username": "alice", "password": "nope", "next": "/"}).status_code == 401
        report = alice.get("/api/admin/activity", params={"polls": "true"}).json()
        only = alice.get("/api/admin/activity", params={"user": "203.0.113.9"}).json()

    stamps = {e["user"] for e in report["recent"] if e["path"] == "/api/build"}
    assert "alice" in stamps and None not in stamps, "a signed-in page's build stamp is its person's"
    theirs = [e for e in reversed(report["recent"]) if e.get("addr") == "203.0.113.9"]
    assert [(e["method"], e["path"], e["query"], e["status"], e.get("away", False)) for e in theirs] == [
        ("GET", "/.env", "", 302, True),
        ("GET", "/api/volumes", "", 401, True),
        ("GET", "/login", "next=/.env", 200, False),
        ("POST", "/login", "", 401, False),
    ], "what the sign-in turned away is kept, and a guest's query; a static file is not"
    assert {(e["origin"], e["user"], e["agent"]) for e in theirs} == {("guest", None, bot)}
    assert not any(e.get("addr") or e.get("agent") for e in report["recent"] if e["user"]), \
        "a signed-in person's address is not kept"
    visitor = next(v for v in report["visitors"] if v["addr"] == "203.0.113.9")
    assert (visitor["requests"], visitor["away"], visitor["refused"], visitor["agent"]) == (4, 2, 2, bot)
    assert visitor["asked"] == ["POST /login", "GET /login?next=/.env", "GET /api/volumes", "GET /.env"]
    assert report["visitors_total"] >= 1
    assert {e.get("addr") for e in only["recent"]} == {"203.0.113.9"}, "an address picks its requests"


def test_a_guests_address_line_is_saved_and_read_back(tmp_path):
    clock = Clock(T0)
    first = ActivityLog(clock=clock)
    first.attach(tmp_path, keep_days=30)
    entry = first.begin("GET", "/login", "next=/.git/HEAD", None, "guest", addr="198.51.100.7", agent="x" * 500)
    clock.t += 1
    first.end(entry, 200)
    assert entry.agent == "x" * AGENT_MAX
    first.turned_away("GET", "/actuator/heapdump", "", "198.51.100.7", "zgrab/0.x", 302)
    signed = first.begin("GET", "/api/volumes", "", "alice", "user", addr="10.0.0.1", agent="Chrome")
    first.end(signed, 200)
    assert "addr" not in signed.as_dict() and "agent" not in signed.as_dict()
    first.detach()

    second = ActivityLog(clock=clock)
    second.attach(tmp_path, keep_days=30)
    [visitor] = second.report()["visitors"]
    assert (visitor["addr"], visitor["requests"], visitor["away"], visitor["agent"]) == \
        ("198.51.100.7", 2, 1, "zgrab/0.x")
    assert visitor["asked"] == ["GET /actuator/heapdump", "GET /login?next=/.git/HEAD"]
    [past] = second.history(T0 - 10, T0 + 3600)["visitors"]
    assert {k: past[k] for k in ("addr", "requests", "away")} == {"addr": "198.51.100.7", "requests": 2, "away": 1}
    second.detach()

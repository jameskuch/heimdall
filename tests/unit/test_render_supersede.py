"""One build per cell and page, the newest wins; the page's Stop lets go of all it holds.

On 2026-12-16 the user changed a cell's render settings several times while it built and
found the builds piling up, and pressed Stop and saw the server keep building.  A mesh job
a page asks for with ``?page=`` is that page's render of the cell (volume and ID): the
newest one it asks for replaces the earlier ones on the server at once, and
``DELETE /api/mesh-jobs?page=`` lets go of everything the page holds.  A build another
page (a second tab, another person) still waits on keeps going.
"""

from __future__ import annotations

import time

import pytest
from fastapi.testclient import TestClient

from sbfsem import progress
from sbfsem.io.legacy_json import read_legacy_json
from sbfsem_web.app import create_app
from sbfsem_web.jobs import MeshJobStore


def _until(test, seconds: float = 5.0) -> bool:
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if test():
            return True
        time.sleep(0.01)
    return test()


def _steps(n: int = 500, result="built"):
    """A build of ``n`` steps of 10 ms, stoppable between them."""
    def build():
        for _ in range(n):
            progress.check_stop()
            time.sleep(0.01)
        return result
    return build


def _slot(page, cell=1178, source="NeitzInferiorMonkey"):
    return ("render", page, source, cell)


@pytest.fixture
def store():
    s = MeshJobStore(workers=3, memory_mb=10_000)
    yield s
    s.close()


# -- the job store ------------------------------------------------------------------

def test_three_quick_changes_leave_one_build_the_newest(store):
    jobs = [store.submit(("c1178", i), _steps(), holder="p1", slot=_slot("p1")) for i in range(3)]
    assert _until(lambda: all(j.status == "cancelled" for j in jobs[:2]))
    assert jobs[2].status in ("queued", "running") and not jobs[2].stop_asked
    # 500 steps of 10 ms: about 5 s here, but over 10 s on a busy macOS runner (Heimdall's
    # daily job, 2026-12-19), whose sleeps overshoot; the wait is a bound, not a measure.
    assert _until(lambda: jobs[2].status == "done", 60)


def test_a_queued_build_replaced_is_cancelled_at_once():
    store = MeshJobStore(workers=1, memory_mb=10_000)
    try:
        hold = store.submit(("other",), _steps(300))
        assert _until(lambda: hold.status == "running")
        a = store.submit(("c1178", "a"), _steps(), holder="p1", slot=_slot("p1"))
        b = store.submit(("c1178", "b"), _steps(), holder="p1", slot=_slot("p1"))
        assert a.status == "cancelled" and b.status == "queued"
    finally:
        store.release("p1")
        store.cancel(hold.id)
        store.close()


def test_an_older_request_arriving_late_never_replaces_the_newer(store):
    # Two draws' requests in the air at once can arrive the other way round (seen in
    # check_app's newestwins on 2026-12-16: the newer build was cancelled for the older,
    # already retired on the page, and nothing was drawn).
    newer = store.submit(("c1178", "b"), _steps(), holder="p1", slot=_slot("p1"), order=3)
    older = store.submit(("c1178", "a"), _steps(), holder="p1", slot=_slot("p1"), order=2)
    assert not newer.stop_asked and newer.status in ("queued", "running")
    # The retired draw lets go of its own request, as the page does.
    assert store.cancel(older.id, holder="p1")
    assert _until(lambda: older.ended)
    assert newer.status in ("queued", "running") and not newer.stop_asked
    # A later request still replaces it.
    latest = store.submit(("c1178", "c"), _steps(), holder="p1", slot=_slot("p1"), order=4)
    assert _until(lambda: newer.ended)
    assert not latest.stop_asked


def test_the_slot_is_the_cell_by_volume_and_id(store):
    a = store.submit(("rc1",), _steps(), holder="p1", slot=_slot("p1", 943, "RC1"))
    b = store.submit(("inf",), _steps(), holder="p1", slot=_slot("p1", 943, "NeitzInferiorMonkey"))
    c = store.submit(("c2",), _steps(), holder="p1", slot=_slot("p1", 944, "RC1"))
    time.sleep(0.1)
    assert not any(j.stop_asked or j.status == "cancelled" for j in (a, b, c))
    assert store.release("p1") == 3


def test_another_page_keeps_the_build_it_shares(store):
    a = store.submit(("c1178", "x"), _steps(), holder="p1", slot=_slot("p1"))
    shared = store.submit(("c1178", "x"), _steps(), holder="p2", slot=_slot("p2"))
    assert shared is a and a.waiters == 2
    # Page 1 moves on to other settings: page 2 still waits on the first build.
    b = store.submit(("c1178", "y"), _steps(), holder="p1", slot=_slot("p1"))
    time.sleep(0.1)
    assert not a.stop_asked and a.status in ("queued", "running") and a.holders == {"p2": 1}
    # Page 1's own late cancel of it takes nothing of page 2's.
    assert store.cancel(a.id, holder="p1") is False and a.waiters == 1
    # Page 1's Stop stops its own build only.
    assert store.release("p1") == 1
    assert _until(lambda: b.status == "cancelled") and not a.stop_asked
    assert store.release("p2") == 1
    assert _until(lambda: a.status == "cancelled")


def test_the_same_page_asking_twice_and_letting_go_once_still_holds_it(store):
    # Apply pressed twice with the same settings: the second draw joins the first's job,
    # and the first draw's cancel, arriving after, must not stop it under the second.
    a = store.submit(("c1178", "x"), _steps(), holder="p1", slot=_slot("p1"))
    again = store.submit(("c1178", "x"), _steps(), holder="p1", slot=_slot("p1"))
    assert again is a and a.holders == {"p1": 2}
    assert store.cancel(a.id, holder="p1") is False
    time.sleep(0.05)
    assert not a.stop_asked
    assert store.cancel(a.id, holder="p1") is True
    assert _until(lambda: a.status == "cancelled")


def test_a_cancel_after_the_slot_let_go_is_a_no_op(store):
    a = store.submit(("c1178", "x"), _steps(), holder="p1", slot=_slot("p1"))
    anon = store.submit(("c1178", "x"), _steps())     # Render compare, say: no page
    assert anon is a and a.waiters == 2
    store.submit(("c1178", "y"), _steps(), holder="p1", slot=_slot("p1"))
    assert a.waiters == 1 and not a.stop_asked
    # The page's own cancel of the job it replaced comes later: nothing left to let go of.
    assert store.cancel(a.id, holder="p1") is False and a.waiters == 1
    store.release("p1")
    store.cancel(a.id)
    assert _until(lambda: a.status == "cancelled")


def test_stop_lets_go_of_every_build_the_page_holds_and_says_how_many(store):
    jobs = [store.submit((f"c{i}",), _steps(), holder="p1", slot=_slot("p1", i)) for i in range(5)]
    other = store.submit(("c9",), _steps(), holder="p2", slot=_slot("p2", 9))
    assert store.release("p1") == 5
    assert _until(lambda: all(j.status == "cancelled" for j in jobs))
    assert other.status in ("queued", "running") and not other.stop_asked
    assert store.release("p1") == 0
    store.release("p2")


def test_a_finished_build_is_kept_and_a_new_slot_request_is_answered_by_it(store):
    a = store.submit(("c1178", "x"), lambda: "mesh", holder="p1", slot=_slot("p1"))
    assert _until(lambda: a.status == "done")
    b = store.submit(("c1178", "y"), _steps(20), holder="p1", slot=_slot("p1"))
    again = store.submit(("c1178", "x"), lambda: "other", holder="p1", slot=_slot("p1"))
    assert again is a and again.result == "mesh"
    assert _until(lambda: b.status == "cancelled")


def test_requests_without_a_page_behave_as_before(store):
    a = store.submit(("k",), _steps())
    b = store.submit(("k",), _steps())
    assert a is b and a.waiters == 2 and a.holders == {}
    assert store.cancel(a.id) is False
    assert store.cancel(a.id) is True
    assert _until(lambda: a.status == "cancelled")


# -- the routes ---------------------------------------------------------------------

QUICK = {"method": "cylinder", "pathway": "original", "smooth_iterations": 0}


@pytest.fixture
def web(request):
    app = create_app()
    fixture = request.path.parents[1] / "fixtures" / "i943.json"
    with TestClient(app) as client:
        app.state.service.offline = True
        app.state.service._disk_meshes = None
        app.state.service.add_neuron(read_legacy_json(fixture))
        yield client, app.state.service


def _slow_build(*_a, **_k):
    for _ in range(1000):
        progress.check_stop()
        time.sleep(0.01)
    raise AssertionError("a slow build of the test was never stopped")


def _status(client, job_id):
    return client.get(f"/api/mesh-jobs/{job_id}").json()["status"]


def test_the_route_replaces_the_pages_earlier_build_of_the_cell(web, monkeypatch):
    client, svc = web
    monkeypatch.setattr(svc, "_run_build", _slow_build)
    ids = []
    for smooth in (0, 1, 2):
        answer = client.get("/api/neurons/i/943/mesh-job",
                            params={**QUICK, "smooth_iterations": smooth, "page": "tabA"})
        assert answer.status_code == 200, answer.text
        ids.append(answer.json()["job_id"])
    assert len(set(ids)) == 3
    assert _until(lambda: [_status(client, i) for i in ids[:2]] == ["cancelled", "cancelled"])
    assert _status(client, ids[2]) in ("queued", "running")
    assert client.delete("/api/mesh-jobs", params={"page": "tabA"}).json() == {"stopped": 1}
    assert _until(lambda: _status(client, ids[2]) == "cancelled")


def test_the_route_keeps_a_build_another_tab_waits_on(web, monkeypatch):
    client, svc = web
    monkeypatch.setattr(svc, "_run_build", _slow_build)
    a = client.get("/api/neurons/i/943/mesh-job", params={**QUICK, "page": "tabA"}).json()["job_id"]
    b = client.get("/api/neurons/i/943/mesh-job", params={**QUICK, "page": "tabB"}).json()["job_id"]
    assert a == b
    assert client.delete(f"/api/mesh-jobs/{a}", params={"page": "tabA"}).json() == {"cancelled": False}
    assert client.delete(f"/api/mesh-jobs/{a}", params={"page": "tabA"}).json() == {"cancelled": False}
    time.sleep(0.1)
    assert _status(client, a) in ("queued", "running")
    assert client.delete("/api/mesh-jobs", params={"page": "tabB"}).json() == {"stopped": 1}
    assert _until(lambda: _status(client, a) == "cancelled")


def test_a_page_id_is_checked(web):
    client, _svc = web
    bad = client.get("/api/neurons/i/943/mesh-job", params={**QUICK, "page": "a/b"})
    assert bad.status_code == 422
    assert client.delete("/api/mesh-jobs").status_code == 422
    assert client.delete("/api/mesh-jobs", params={"page": "x" * 65}).status_code == 422

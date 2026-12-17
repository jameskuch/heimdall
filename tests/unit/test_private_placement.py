"""A site admin's own placement of a volume (Settings → Volume alignment's *Save for me only*, 2.188.0).

Kept beside everyone's in the volume settings' directory (``private.json``), drawn for its owner
alone (the request's viewer, carried into the jobs it starts), published for everyone by a save
for everyone, dropped by *Back to everyone's*, and refused to anyone who is not a site admin.
"""

from __future__ import annotations

import json
import threading

import pytest
from fastapi.testclient import TestClient

from sbfsem.service.facade import SbfsemService
from sbfsem.service.volume_settings import (
    VolumeSettingsError,
    VolumeSettingsStore,
    private_viewer,
    viewing_as,
)
from sbfsem_web.api import admin
from sbfsem_web.app import create_app
from sbfsem_web.auth import COOKIE_NAME, UserStore
from sbfsem_web.jobs import MeshJobStore

PLACED = {"t": [-300, 25, 0], "r": [0, 0, 30], "s": [1, 1, 1], "anchor": [0, 0, 0]}
OTHER = {"t": [10, 0, 0], "r": [0, 0, 0], "s": [1, 1, 1], "anchor": [0, 0, 0]}


# --- the store and the service -------------------------------------------------------------


def test_a_private_placement_is_its_owner_s_alone_and_kept_on_disk(tmp_path):
    store = VolumeSettingsStore(tmp_path)
    builtin = {"placement": None, "flatten": None, "flatten_grid": None, "flip_z": False}
    kept = store.set_private("Alice", "RC1", {"placement": PLACED, "flatten": "tilt"})
    assert kept["values"]["flatten"] == "tilt" and kept["values"]["flatten_grid"] is None
    assert kept["values"]["placement"]["t"] == [-300.0, 25.0, 0.0] and kept["at"].endswith("Z")
    # Its owner, by any case of the name; nobody else; not the volume's history.
    assert store.effective("RC1", builtin, viewer="alice")["flatten"] == "tilt"
    assert store.effective("RC1", builtin, viewer="bob")["flatten"] is None
    assert store.effective("RC1", builtin)["placement"] is None
    assert store.effective("RC2", builtin, viewer="alice")["placement"] is None
    assert store.history() == [] and not store.audit_path.exists()
    # Another process reads it from the file.
    assert VolumeSettingsStore(tmp_path).private_of("ALICE")["RC1"]["values"]["flatten"] == "tilt"
    assert store.private_token("bob") == "" and store.private_token("alice").startswith("p")
    # Checked as a change for everyone is; nothing kept on a bad one.
    with pytest.raises(VolumeSettingsError, match="placement"):
        store.set_private("alice", "RC1", {"placement": {"s": [0, 1, 1]}})
    with pytest.raises(VolumeSettingsError, match="cannot be kept for yourself"):
        store.set_private("alice", "RC1", {"note": "x"})
    with pytest.raises(VolumeSettingsError, match="no IPL boundary markers"):
        store.set_private("alice", "RPC1", {"flatten": "warp"}, has_boundary=False)
    assert store.private_of("alice")["RC1"]["values"]["flatten"] == "tilt"
    assert store.clear_private("alice", "RC1") is True and store.clear_private("alice", "RC1") is False
    assert store.private_of("alice") == {} and store.private_token("alice") == ""
    assert json.loads(store.private_path.read_text(encoding="utf-8")) == {"people": {}}


def test_the_service_draws_a_private_placement_for_its_viewer_only(tmp_path):
    store = VolumeSettingsStore(tmp_path)
    svc = SbfsemService(offline=True, volume_settings=store)
    store.change("RC1", {"placement": OTHER}, builtin=svc.builtin_volume_settings("RC1"), user="a")
    store.set_private("alice", "RC1", {"placement": PLACED, "flatten": "tilt"})
    # Everyone, and the library with no viewer: the published placement, warp.
    for who in (None, "bob"):
        with viewing_as(who):
            info = svc.volume_info("RC1")
            assert info.placement["t"] == [10.0, 0.0, 0.0] and info.flatten is None
            assert info.private_at is None and info.published is None
            assert svc.flatten_way("RC1") == "warp"
    token = svc.flatten_token("RC1")
    with viewing_as("alice"):
        info = svc.volume_info("RC1")
        assert info.placement["t"] == [-300.0, 25.0, 0.0] and info.flatten == "tilt"
        assert info.display_defaults["ipl_flatten"] is True
        assert info.private_at and info.published["placement"]["t"] == [10.0, 0.0, 0.0]
        assert info.published["flatten"] is None
        assert svc.flatten_way("RC1") == "tilt" and svc.flatten_token("RC1") != token
        assert svc.volume_settings_in_force("RC1", private=False)["flatten"] is None
        # Another volume: everyone's.
        assert svc.volume_info("RC2").private_at is None
    assert private_viewer() is None


def test_a_job_runs_as_its_asker_sees_and_is_shared_only_with_those_who_see_the_same(tmp_path):
    store = VolumeSettingsStore(tmp_path)
    jobs = MeshJobStore(workers=1)
    jobs.private_token = store.private_token
    release = threading.Event()

    def seen():
        release.wait(5)
        return private_viewer()

    try:
        plain = jobs.submit("k", seen)
        with viewing_as("bob"):  # an admin with nothing private shares everyone's job
            assert jobs.submit("k", seen).id == plain.id
        store.set_private("alice", "RC1", {"placement": PLACED})
        with viewing_as("alice"):
            mine = jobs.submit("k", seen)
            assert jobs.submit("k", seen).id == mine.id
        assert mine.id != plain.id
        release.set()
        for job in (plain, mine):
            for _ in range(200):
                if job.status == "done":
                    break
                threading.Event().wait(0.02)
        assert plain.result is None and mine.result == "alice"
    finally:
        release.set()


# --- the routes ------------------------------------------------------------------------------


@pytest.fixture()
def two_people(monkeypatch, tmp_path):
    """The built-in sign-in with alice (a site admin) and bob (not one): a client and each one's cookie."""
    auth_dir = tmp_path / "auth"
    users = UserStore(auth_dir / "users.json")
    users.add("alice", "sesame")
    users.add("bob", "hunter2")
    monkeypatch.setenv("SBFSEM_AUTH_DIR", str(auth_dir))
    monkeypatch.setenv("SBFSEM_VOLUME_SETTINGS_DIR", str(tmp_path / "vs"))
    monkeypatch.setenv(admin.ADMIN_ENV, "alice")
    with TestClient(create_app()) as client:
        client.app.state.service.offline = True
        cookies = {}
        for name, word in (("alice", "sesame"), ("bob", "hunter2")):
            client.cookies.clear()
            client.post("/login", data={"username": name, "password": word, "next": "/"})
            cookies[name] = client.cookies.get(COOKIE_NAME)
        client.cookies.clear()

        def as_(name):
            client.cookies.set(COOKIE_NAME, cookies[name])
            return client
        yield as_


def _rc1(client):
    return next(v for v in client.get("/api/volumes").json() if v["name"] == "RC1")


def test_a_site_admin_keeps_a_placement_that_only_they_see(two_people):
    alice = two_people("alice")
    answer = alice.put("/api/volumes/RC1/private", json={"values": {"placement": PLACED, "flatten": "tilt"}})
    assert answer.status_code == 200, answer.text
    body = answer.json()
    assert body["private"]["values"]["flatten"] == "tilt"
    # The settings list: everyone's under values, the caller's own under private; no history.
    assert body["values"]["placement"] is None and body["values"]["flatten"] is None
    state = alice.get("/api/volumes/settings").json()
    assert state["volumes"]["RC1"]["private"]["values"]["placement"]["t"] == [-300.0, 25.0, 0.0]
    assert state["volumes"]["RC2"]["private"] is None and state["history"] == []
    rc1 = _rc1(alice)
    assert rc1["placement"]["t"] == [-300.0, 25.0, 0.0] and rc1["flatten"] == "tilt"
    assert rc1["private_at"] and rc1["published"] == {"placement": None, "flatten": None, "flatten_grid": None}
    assert rc1["display_defaults"]["ipl_flatten"] is True
    assert alice.get("/api/volumes/RC1").json()["flatten"] == "tilt"
    # bob, not an admin, sees everyone's everywhere.
    bob = two_people("bob")
    rc1 = _rc1(bob)
    assert rc1["placement"] is None and rc1["flatten"] is None and rc1["private_at"] is None
    assert rc1["published"] is None
    assert bob.get("/api/volumes/RC1").json()["placement"] is None
    assert bob.get("/api/volumes/settings").json()["volumes"]["RC1"]["private"] is None


def test_the_server_refuses_a_private_placement_from_anyone_but_a_site_admin(two_people, monkeypatch):
    bob = two_people("bob")
    refused = bob.put("/api/volumes/RC1/private", json={"values": {"placement": PLACED}})
    assert refused.status_code == 403 and "site admin" in refused.json()["detail"]
    alice = two_people("alice")
    assert alice.put("/api/volumes/RC1/private", json={"values": {"note": "x"}}).status_code == 400
    assert alice.put("/api/volumes/RC1/private", json={"values": {"placement": {"r": [999, 0, 0]}}}).status_code == 400
    assert alice.put("/api/volumes/RC1/private", content=json.dumps({"values": {}}),
                     headers={"Content-Type": "text/plain"}).status_code == 400
    assert alice.put("/api/volumes/RC1/private", json={"values": {"flatten": "warp"}}).status_code == 200
    # An admin who stops being one sees everyone's again; their own waits unused.
    monkeypatch.setenv(admin.ADMIN_ENV, "carol")
    assert _rc1(alice)["flatten"] is None and _rc1(alice)["private_at"] is None
    assert alice.put("/api/volumes/RC1/private", json={"values": {"flatten": "tilt"}}).status_code == 403
    monkeypatch.setenv(admin.ADMIN_ENV, "alice")
    assert _rc1(alice)["flatten"] == "warp"


def test_publish_makes_it_everyone_s_and_back_to_everyone_s_drops_it(two_people):
    alice = two_people("alice")
    assert alice.put("/api/volumes/RC1/private", json={"values": {"placement": PLACED}}).status_code == 200
    # Back to everyone's.
    dropped = alice.delete("/api/volumes/RC1/private")
    assert dropped.status_code == 200 and dropped.json()["cleared"] is True
    assert _rc1(alice)["placement"] is None and _rc1(alice)["private_at"] is None
    assert alice.delete("/api/volumes/RC1/private").json()["cleared"] is False
    # Publish for everyone: a save for everyone drops the private one, and is history.
    assert alice.put("/api/volumes/RC1/private", json={"values": {"placement": PLACED}}).status_code == 200
    published = alice.put("/api/volumes/RC1/settings", json={"changes": {"placement": PLACED}})
    assert published.status_code == 200 and published.json()["private_cleared"] is True
    assert published.json()["private"] is None
    assert [e["key"] for e in alice.get("/api/volumes/settings").json()["history"]] == ["placement"]
    assert _rc1(alice)["private_at"] is None
    bob = two_people("bob")
    assert _rc1(bob)["placement"]["t"] == [-300.0, 25.0, 0.0]
    # A save of a Reviewer's key alone leaves a private placement alone.
    alice = two_people("alice")
    assert alice.put("/api/volumes/RC1/private", json={"values": {"placement": OTHER}}).status_code == 200
    noted = alice.put("/api/volumes/RC1/settings", json={"changes": {"note": "why"}})
    assert noted.json()["private_cleared"] is False and _rc1(alice)["placement"]["t"] == [10.0, 0.0, 0.0]

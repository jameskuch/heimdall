"""The render speeds for each kind of cell (2.97.0): which kind a cell is, the sets a site
admin may keep, the store and its log, and who may change them through the routes."""

from __future__ import annotations

import json

import pytest
from fastapi.testclient import TestClient

from sbfsem.service import render_schema as schema
from sbfsem.service.speed_table import (
    SPEED_KEYS,
    SpeedTableError,
    SpeedTableStore,
    builtin_table,
    clean_speed_set,
)
from sbfsem_web.api import admin
from sbfsem_web.app import create_app
from sbfsem_web.auth import UserStore

POISSON = {"method": "poisson", "pathway": "original", "poisson_um": 0.05, "poisson_weight": 32.0}


# --- which kind a cell is -----------------------------------------------------


@pytest.mark.parametrize(("discs", "curves", "kind"), [
    (12, 0, "discs"), (0, 0, "discs"), (5, 3, "mixed"), (0, 40, "traced"), (1, 1, "mixed"),
])
def test_a_cell_s_kind_is_read_from_its_own_annotations(discs, curves, kind):
    assert schema.speed_kind(discs, curves) == kind


def test_every_kind_starts_with_the_tier_s_own_set_and_a_table_picks_its_kind():
    assert schema.SPEED_KIND_IDS == ("discs", "mixed", "traced")
    for tier in schema.SPEED_TIERS:
        for kind in schema.SPEED_KIND_IDS:
            assert schema.speed_set(tier.id, kind) == dict(tier.set)
        assert builtin_table()["traced"][tier.id] == dict(tier.set)
    table = {"traced": {"best": POISSON}}
    options = schema.speed_tier("best", {"clip_ipl": 0.4}, kind="traced", table=table)
    assert options["method"] == "poisson" and options["poisson_weight"] == 32.0
    assert options["clip_ipl"] == 0.4, "the view's options are the panel's own"
    # Another kind, or no kind, keeps the tier's own.
    assert schema.speed_tier("best", kind="mixed", table=table)["method"] == "closedcurve"
    assert schema.speed_tier("best", table=table)["method"] == "closedcurve"
    with pytest.raises(ValueError, match="no annotation kind"):
        schema.speed_set("best", "spheres")


def test_the_browser_s_copy_names_the_kinds():
    source = schema.js_source()
    assert "export const RENDER_SPEED_KINDS = " in source
    line = next(x for x in source.splitlines() if x.startswith("export const RENDER_SPEED_KINDS"))
    kinds = json.loads(line.split("=", 1)[1].rstrip(";"))
    assert [k["id"] for k in kinds] == list(schema.SPEED_KIND_IDS)


# --- what a speed may set --------------------------------------------------------


def test_a_speed_sets_only_what_makes_the_surface_within_the_panel_s_bounds():
    assert "clip_ipl" not in SPEED_KEYS and "color_by_strata" not in SPEED_KEYS
    assert "method" in SPEED_KEYS and "pixel_size_um" in SPEED_KEYS
    for tier in schema.SPEED_TIERS:
        assert clean_speed_set(dict(tier.set)) == dict(tier.set)
    # Whole numbers stay whole; a float option given an int comes back a float.
    cleaned = clean_speed_set({"method": "cylinder", "pathway": "voxel2", "voxel2_faces": 800000.0,
                               "voxel_smooth_um": 1})
    assert cleaned["voxel2_faces"] == 800000 and isinstance(cleaned["voxel2_faces"], int)
    assert isinstance(cleaned["voxel_smooth_um"], float)


@pytest.mark.parametrize(("bad", "says"), [
    ({}, "set of render options"),
    ([("method", "poisson")], "set of render options"),
    ({"pathway": "voxel2"}, "names its technique"),
    ({"method": "closedcurve", "clip_ipl": 0.3}, "not clip_ipl"),
    ({"method": "closedcurve", "colour": 1}, "not colour"),
    ({"method": "spheres"}, "method takes"),
    ({"method": "cylinder", "pathway": "wrap"}, "pathway takes"),
    ({"method": "closedcurve", "pixel_size_um": 2.0}, "pixel_size_um takes"),
    ({"method": "closedcurve", "pixel_size_um": float("nan")}, "takes a number"),
    ({"method": "closedcurve", "pixel_size_um": True}, "takes a number"),
    ({"method": "cylinder", "voxel2_faces": 1.5}, "whole number"),
    ({"method": "closedcurve", "curve_blur": "gauss"}, "curve_blur takes"),
])
def test_a_speed_that_will_not_build_is_refused_saying_why(bad, says):
    with pytest.raises(SpeedTableError, match=says):
        clean_speed_set(bad)


# --- the store ---------------------------------------------------------------------


def test_a_change_is_kept_logged_and_read_back(tmp_path):
    store = SpeedTableStore(tmp_path)
    entry = store.change("traced", "best", POISSON, user="alice", right="site admin")
    assert entry["kind"] == "traced" and entry["tier"] == "best" and entry["user"] == "alice"
    assert entry["old"] == dict(schema.SPEED_TIERS[2].set) and entry["new"]["method"] == "poisson"
    # Another process reads the file the same.
    again = SpeedTableStore(tmp_path)
    assert again.table()["traced"]["best"]["method"] == "poisson"
    assert again.table()["mixed"]["best"]["method"] == "closedcurve"
    assert again.overrides()["traced"]["best"]["by"] == "alice"
    lines = (tmp_path / SpeedTableStore.AUDIT).read_text(encoding="utf-8").splitlines()
    assert len(lines) == 1 and json.loads(lines[0])["new"]["method"] == "poisson"
    # The same set again changes and logs nothing.
    assert store.change("traced", "best", POISSON, user="alice") is None
    assert len((tmp_path / SpeedTableStore.AUDIT).read_text(encoding="utf-8").splitlines()) == 1


def test_putting_the_tier_s_own_back_removes_it_and_is_logged(tmp_path):
    store = SpeedTableStore(tmp_path)
    store.change("discs", "fast", {"method": "cylinder", "pathway": "voxel2"}, user="alice")
    entry = store.change("discs", "fast", None, user="bob")
    assert entry["new"] == dict(schema.SPEED_TIERS[0].set) and entry["old"]["method"] == "cylinder"
    assert store.overrides() == {} and store.table() == builtin_table()
    assert [e["user"] for e in store.history()] == ["bob", "alice"], "newest first"
    assert len(store.history(limit=1)) == 1
    assert json.loads((tmp_path / SpeedTableStore.FILE).read_text(encoding="utf-8")) == {"speeds": {}}


def test_another_writer_s_change_is_not_lost(tmp_path):
    first, second = SpeedTableStore(tmp_path), SpeedTableStore(tmp_path)
    first.table()  # read before the other writes
    second.change("mixed", "recommended", {"method": "hybrid", "pathway": "voxel2"}, user="bob")
    first.change("traced", "fast", {"method": "closedcurve", "pixel_size_um": 0.5}, user="alice")
    table = SpeedTableStore(tmp_path).table()
    assert table["mixed"]["recommended"]["method"] == "hybrid"
    assert table["traced"]["fast"]["pixel_size_um"] == 0.5


def test_a_bad_change_keeps_nothing_and_a_bad_line_in_the_file_is_left_out(tmp_path):
    store = SpeedTableStore(tmp_path)
    with pytest.raises(SpeedTableError, match="kind of cell"):
        store.change("spheres", "fast", POISSON, user="alice")
    with pytest.raises(SpeedTableError, match="render speed"):
        store.change("traced", "fastest", POISSON, user="alice")
    with pytest.raises(SpeedTableError):
        store.change("traced", "fast", {"method": "closedcurve", "clip_ipl": 0.2}, user="alice")
    assert not (tmp_path / SpeedTableStore.FILE).exists()
    assert not (tmp_path / SpeedTableStore.AUDIT).exists()
    # A file edited by hand: what will not build is read as the tier's own.
    (tmp_path / SpeedTableStore.FILE).write_text(json.dumps({"speeds": {
        "traced": {"fast": {"set": {"method": "spheres"}}, "best": {"set": POISSON, "by": "x"}},
        "blobs": {"fast": {"set": POISSON}}}}), encoding="utf-8")
    table = SpeedTableStore(tmp_path).table()
    assert table["traced"]["fast"] == dict(schema.SPEED_TIERS[0].set)
    assert table["traced"]["best"]["method"] == "poisson" and "blobs" not in table


# --- the routes ------------------------------------------------------------------


@pytest.fixture()
def open_client(monkeypatch, tmp_path):
    """No sign-in configured: a local checkout, where everyone may change them."""
    monkeypatch.setenv("SBFSEM_AUTH_DIR", str(tmp_path / "no-auth"))
    monkeypatch.setenv("SBFSEM_VOLUME_SETTINGS_DIR", str(tmp_path / "vs"))
    with TestClient(create_app()) as client:
        yield client


@pytest.fixture()
def built_in(monkeypatch, tmp_path):
    """The built-in sign-in, alice signed in; whether she is an admin is up to each test."""
    auth_dir = tmp_path / "auth"
    UserStore(auth_dir / "users.json").add("alice", "sesame")
    monkeypatch.setenv("SBFSEM_AUTH_DIR", str(auth_dir))
    monkeypatch.setenv("SBFSEM_VOLUME_SETTINGS_DIR", str(tmp_path / "vs"))
    monkeypatch.delenv(admin.ADMIN_ENV, raising=False)
    with TestClient(create_app()) as client:
        client.post("/login", data={"username": "alice", "password": "sesame", "next": "/"})
        yield client


def test_everyone_reads_the_table_and_only_a_site_admin_changes_it(built_in, monkeypatch, tmp_path):
    state = built_in.get("/api/render-speeds").json()
    assert [k["id"] for k in state["kinds"]] == ["discs", "mixed", "traced"]
    assert [t["id"] for t in state["tiers"]] == ["fast", "recommended", "best"]
    assert state["table"]["traced"]["best"] == state["builtin"]["best"]
    assert state["editable"] is False and state["changed"] == {} and state["history"] == []
    assert built_in.put("/api/render-speeds/traced/best", json={"set": POISSON}).status_code == 403
    monkeypatch.setenv(admin.ADMIN_ENV, "Alice")
    answer = built_in.put("/api/render-speeds/traced/best", json={"set": POISSON})
    assert answer.status_code == 200, answer.text
    body = answer.json()
    assert body["change"]["right"] == "site admin" and body["change"]["user"] == "alice"
    assert body["table"]["traced"]["best"]["method"] == "poisson"
    assert body["changed"]["traced"]["best"]["by"] == "alice" and body["editable"] is True
    assert built_in.get("/api/render-speeds").json()["history"][0]["tier"] == "best"
    # Kept beside the volumes' settings, which the unit may write.
    assert (tmp_path / "vs" / SpeedTableStore.FILE).is_file()
    back = built_in.put("/api/render-speeds/traced/best", json={"set": None}).json()
    assert back["changed"] == {} and back["table"]["traced"]["best"]["method"] == "closedcurve"


def test_a_change_must_be_json_and_a_speed_that_will_not_build_is_a_400(open_client):
    state = open_client.get("/api/render-speeds").json()
    assert state["editable"] is True and state["right"] == "no sign-in"
    assert open_client.put("/api/render-speeds/traced/best", content=json.dumps({"set": POISSON}),
                           headers={"Content-Type": "text/plain"}).status_code == 400
    assert open_client.put("/api/render-speeds/traced/best", json={"sets": POISSON}).status_code == 400
    bad = open_client.put("/api/render-speeds/traced/best", json={"set": {"method": "closedcurve",
                                                                           "clip_ipl": 0.3}})
    assert bad.status_code == 400 and "clip_ipl" in bad.json()["detail"]
    assert open_client.put("/api/render-speeds/blobs/best", json={"set": POISSON}).status_code == 400
    assert open_client.put("/api/render-speeds/traced/fastest", json={"set": POISSON}).status_code == 400

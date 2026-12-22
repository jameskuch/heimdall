"""Advanced Find's marks and Confidence (2.213.0): the lab marks cells Complete or Incomplete, kept per
volume on the server, and Advanced Find learns from them the probability a listed cell is complete,
per volume or per kind of source, Uncalibrated below ten marks of each."""

from __future__ import annotations

import json
import time

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from sbfsem.analysis import calibration as cal
from sbfsem.analysis import volume_query as vq
from sbfsem.service.cell_marks import CellMarkError, CellMarkStore
from sbfsem.service.volume_query import VolumeTables
from sbfsem_web.auth import UserStore


def _viking_rows(n: int, seed: int, *, volume: str = "RC1") -> pd.DataFrame:
    """Rows shaped like a Viking volume's, each marked complete with a known logistic probability."""
    rng = np.random.default_rng(seed)
    score = np.clip(rng.normal(75, 18, n), 0, 100)
    soma = rng.random(n) < 0.8
    pieces = rng.integers(1, 6, n)
    off = rng.random(n) < 0.2
    truth = 1 / (1 + np.exp(-(0.12 * (score - 80) + 1.0 * soma - 0.6 * (pieces - 1) - 0.8 * off)))
    return pd.DataFrame({"ID": np.arange(1, n + 1), "Volume": volume, "Likely_pct": score, "HasSoma": soma,
                         "Pieces": pieces, "Annotations": rng.lognormal(6, 1, n), "OffEdgeMarks": off.astype(int),
                         "RankedBy": vq.RANKED_BY_VIKING, "Truth": truth, "Complete": rng.random(n) < truth})


# -- the calibration ------------------------------------------------------------------------------

def test_the_confidence_learns_a_known_probability_and_beats_the_base_rate():
    marks = _viking_rows(300, 1)
    fit = cal.fit(marks, "viking", scope="volume", on="RC1", bootstrap=50)
    assert fit.calibrated and fit.method in cal.METHODS
    assert fit.brier_cv < fit.brier_base
    test = _viking_rows(3000, 2)
    p, lo, hi = fit.predict(test)
    assert np.nanmean(np.abs(p / 100 - test["Truth"])) < 0.08
    assert np.all((lo <= p + 1e-9) & (p <= hi + 1e-9)) and np.nanmedian(hi - lo) > 0
    assert sum(b["n"] for b in fit.reliability) == 300
    assert "held-out Brier score" in fit.worth_text and "300" not in fit.text   # counts, not n


def test_below_ten_marks_of_a_class_a_cell_is_uncalibrated_not_a_number():
    marks = _viking_rows(200, 3)
    complete = marks[marks["Complete"]].head(cal.MIN_PER_CLASS - 1)
    few = pd.concat([complete, marks[~marks["Complete"]]])
    fit = cal.fit(few, "viking", scope="volume", on="RC1")
    assert not fit.calibrated and fit.method is None
    assert fit.text == f"Uncalibrated: 9 complete / {int((~few['Complete']).sum())} incomplete marked (10 of each needed)"
    p, lo, hi = fit.predict(marks)
    assert np.isnan(p).all() and np.isnan(lo).all() and np.isnan(hi).all()
    enough = pd.concat([marks[marks["Complete"]].head(10), marks[~marks["Complete"]].head(10)])
    assert cal.fit(enough, "viking", scope="volume", on="RC1", bootstrap=5).calibrated


def test_isotonic_only_rises_with_the_score_and_never_says_certain():
    x = np.array([[10.0], [20.0], [30.0], [40.0], [50.0], [60.0], [70.0], [80.0]])
    y = np.array([0, 0, 1, 0, 0, 1, 1, 1], dtype=float)
    model = cal.isotonic_fit(x, y)
    p = model.predict(np.linspace(0, 100, 50)[:, None])
    assert np.all(np.diff(p) >= -1e-12)
    assert p.min() == pytest.approx(1 / 10) and p.max() == pytest.approx(1 - 1 / 10)
    assert np.isnan(model.predict(np.array([[np.nan]]))).all()


def test_logistic_fills_a_missing_feature_and_drops_one_that_does_not_vary():
    rows = _viking_rows(120, 4)
    rows["OffEdgeMarks"] = 0
    x = cal.features(rows, "viking")
    model = cal.logistic_fit(x, rows["Complete"].to_numpy(float))
    assert model.coef[5] == pytest.approx(0.0)
    x[::3, 2] = np.nan
    assert np.isfinite(model.predict(x)).all()


def test_each_kind_of_source_has_its_own_features():
    wk = pd.DataFrame({"Likely_pct": [90.0], "HasSoma": [True], "Cut_pct": [3.0], "CoreSpan_um": [12.0],
                       "Pieces": [7]})
    assert cal.features(wk, "webknossos").tolist() == [[90.0, 1.0, 3.0, 12.0]]
    viking = cal.features(wk, "viking")
    assert viking[0, 0] == 90 and np.isnan(viking[0, 3]) and viking[0, 2] == pytest.approx(np.log1p(7))
    with pytest.raises(ValueError):
        cal.fit(wk.assign(Complete=True, Volume="x"), "neuroglancer", scope="volume", on="x")


# -- the store --------------------------------------------------------------------------------------

def test_a_mark_is_kept_per_volume_with_who_and_when_and_every_change_is_logged(tmp_path):
    store = CellMarkStore(tmp_path / "cell-marks")
    first = store.set_mark("RC1", 476, "complete", user="jkuchen", features={"Likely_pct": np.float64(100.0)})
    assert first["changed"] and first["old"] is None and first["new"] == "complete"
    assert store.set_mark("RC1", 476, "complete", user="abordt")["changed"] is False
    store.set_mark("Inferior", 476, "incomplete", user="abordt")
    assert store.marks("RC1")[476]["mark"] == "complete" and store.marks("RC1")[476]["by"] == "jkuchen"
    assert store.marks("Inferior")[476]["mark"] == "incomplete"   # the same ID, another volume's cell
    assert store.features("RC1")[476]["values"] == {"Likely_pct": 100.0}
    store.set_mark("RC1", 476, None, user="abordt")
    assert store.marks("RC1") == {} and store.features("RC1") == {} and store.volumes() == ["Inferior"]
    lines = [json.loads(x) for x in (tmp_path / "cell-marks" / "audit.jsonl").read_text().splitlines()]
    assert [(e["volume"], e["id"], e["old"], e["new"], e["user"]) for e in lines] == [
        ("RC1", 476, None, "complete", "jkuchen"), ("Inferior", 476, None, "incomplete", "abordt"),
        ("RC1", 476, "complete", None, "abordt")]
    assert store.audit("RC1")[0]["new"] is None
    assert not list((tmp_path / "cell-marks").glob("*.tmp"))
    # Another process's change is seen (a new store on the same folder).
    assert CellMarkStore(tmp_path / "cell-marks").marks("Inferior")[476]["by"] == "abordt"


@pytest.mark.parametrize(("volume", "cell", "mark", "words"), [
    ("", 1, "complete", "its volume"), ("RC1", 0, "complete", "above 0"), ("RC1", "x", "complete", "whole number"),
    ("RC1", 1, "merge", "one of complete, incomplete, not_one_cell"),
])
def test_a_mark_that_cannot_be_kept_is_refused(tmp_path, volume, cell, mark, words):
    with pytest.raises(CellMarkError, match=words):
        CellMarkStore(tmp_path).set_mark(volume, cell, mark, user="x")


def test_not_one_cell_is_its_own_mark_and_counts_as_not_complete(tmp_path):
    tables = VolumeTables(lambda s: None, lambda v: None, marks=CellMarkStore(tmp_path / "cell-marks"))
    rows = _viking_rows(300, 11)
    _mark(tables.marks, "RC1", rows, 10, 6)
    merges = rows[~rows["Complete"]]["ID"].tail(4)
    for i in merges:
        tables.marks.set_mark("RC1", int(i), "not_one_cell", user="t")
    assert {e["mark"] for e in tables.marks.marks("RC1").values()} == {"complete", "incomplete", "not_one_cell"}
    out, abouts = tables.with_confidence([rows.drop(columns=["Complete"]).assign(Source="RC1")],
                                         [{"source": "RC1", "volume": "RC1"}])
    about = abouts[0]["calibration"]
    assert about["calibrated"] and (about["n_complete"], about["n_incomplete"]) == (10, 10)
    t = out[0].set_index("ID")
    assert set(t.loc[[int(i) for i in merges], "Mark"]) == {"Not one cell"}


# -- the service: per volume, per kind, Uncalibrated -------------------------------------------------

def _tables(tmp_path) -> VolumeTables:
    return VolumeTables(lambda s: None, lambda v: None, marks=CellMarkStore(tmp_path / "cell-marks"))


def _mark(store, volume, rows, n_complete, n_incomplete):
    for i in rows[rows["Complete"]]["ID"].head(n_complete):
        store.set_mark(volume, int(i), "complete", user="t")
    for i in rows[~rows["Complete"]]["ID"].head(n_incomplete):
        store.set_mark(volume, int(i), "incomplete", user="t")


def test_a_volume_with_enough_marks_is_calibrated_on_its_own(tmp_path):
    tables = _tables(tmp_path)
    rc1 = _viking_rows(400, 5).drop(columns=["Complete", "Truth"]).assign(Source="RC1")
    marked = _viking_rows(400, 5)
    _mark(tables.marks, "RC1", marked, 15, 15)
    out, abouts = tables.with_confidence([rc1], [{"source": "RC1", "volume": "RC1"}])
    about = abouts[0]["calibration"]
    assert about["scope"] == "volume" and about["calibrated"] and (about["n_complete"], about["n_incomplete"]) == (15, 15)
    t = out[0]
    assert t["Confidence_pct"].between(0, 100).all() and (t["CalibratedOn"] == "RC1: 15 complete / 15 incomplete").all()
    assert (t["Mark"] != "").sum() == 30 and set(t["Mark"]) == {"", "Complete", "Incomplete"}
    assert set(t.loc[t["Mark"] != "", "MarkedBy"]) == {"t"}
    # The measures it was fitted on are kept, so the volume lends them to its kind when not searched.
    assert len(tables.marks.features("RC1")) == 30


def test_a_volume_with_few_marks_borrows_its_kind_s_and_says_so(tmp_path):
    tables = _tables(tmp_path)
    rc1 = _viking_rows(300, 6)
    _mark(tables.marks, "RC1", rc1, 12, 12)
    tables.with_confidence([rc1.drop(columns=["Complete"]).assign(Source="RC1")], [{"source": "RC1", "volume": "RC1"}])
    inferior = _viking_rows(100, 7, volume="Inferior Monkey")
    _mark(tables.marks, "inferior", inferior, 2, 1)
    # RC1 is not searched now: its marks come from what was seen of them.
    out, abouts = tables.with_confidence([inferior.drop(columns=["Complete"]).assign(Source="inferior")],
                                         [{"source": "inferior", "volume": "Inferior Monkey"}])
    about = abouts[0]["calibration"]
    assert about["scope"] == "kind" and about["calibrated"] and (about["n_complete"], about["n_incomplete"]) == (14, 13)
    assert about["volumes"]["RC1"] == [12, 12]
    assert out[0]["CalibratedOn"].iat[0] == "Viking volumes: 14 complete / 13 incomplete"
    assert out[0]["Confidence_pct"].notna().all()


def test_webknossos_marks_never_calibrate_a_viking_volume(tmp_path, monkeypatch):
    tables = _tables(tmp_path)
    monkeypatch.setattr(tables, "kind_of", lambda s: "webknossos" if s.startswith("Wk") else "viking")
    seg = _viking_rows(200, 8).assign(Cut_pct=1.0, CoreSpan_um=10.0, RankedBy=vq.RANKED_BY_SURVEY)
    _mark(tables.marks, "WkRetina", seg, 20, 20)
    tables.with_confidence([seg.drop(columns=["Complete"]).assign(Source="WkRetina")],
                           [{"source": "WkRetina", "volume": "Retina"}])
    rc1 = _viking_rows(50, 9)
    out, abouts = tables.with_confidence([rc1.drop(columns=["Complete"]).assign(Source="RC1")],
                                         [{"source": "RC1", "volume": "RC1"}])
    assert not abouts[0]["calibration"]["calibrated"] and out[0]["Confidence_pct"].isna().all()
    assert out[0]["CalibratedOn"].iat[0].startswith("Uncalibrated: 0 complete / 0 incomplete")


def test_confidence_sorts_and_filters_like_any_number(tmp_path):
    tables = _tables(tmp_path)
    rows = _viking_rows(200, 10)
    _mark(tables.marks, "RC1", rows, 15, 15)
    base = rows.drop(columns=["Complete", "Truth"]).assign(Source="RC1", TypeID=1, Label="", Notes="",
                                                          AnnotatorList="", Creator="", EdgeGap_um=50.0,
                                                          ZEdgeGap_um=50.0, CenterOffset=0.1)
    out, _ = tables.with_confidence([base], [{"source": "RC1", "volume": "RC1"}])
    result = vq.run_query(out, {"ranges": {"Confidence_pct": [60, None]}, "sort": [{"column": "Confidence_pct",
                                                                                     "desc": True}]})
    got = result.rows["Confidence_pct"].to_numpy()
    assert len(got) and (got >= 60).all() and np.all(np.diff(got) <= 0)
    marked = vq.run_query(out, {"choices": {"Mark": ["Complete"]}})
    assert marked.matched == 15


# -- the routes: readers only ---------------------------------------------------------------------

@pytest.fixture
def signed_in(monkeypatch, tmp_path):
    from sbfsem_web.app import create_app

    opened = []
    path = tmp_path / "sources.json"
    path.write_text(json.dumps({"webknossos": {"url": "https://wk.example", "volumes": [{
        "name": "WkRetina", "display_name": "Retina (webKnossos)", "dataset": "0123456789abcdef01234567",
        "mapping": "agglomerate_view_70", "readers": ["alice"], "token": "t0ken"}]}}), encoding="utf-8")
    auth_dir = tmp_path / "auth"
    users = UserStore(auth_dir / "users.json")
    users.add("alice", "sesame")
    users.add("bob", "sesame")
    monkeypatch.setenv("SBFSEM_AUTH_DIR", str(auth_dir))
    monkeypatch.setenv("SBFSEM_SOURCES_FILE", str(path))
    monkeypatch.setenv("SBFSEM_CACHE_DIR", str(tmp_path / "cache"))
    monkeypatch.setenv("SBFSEM_VOLUME_SETTINGS_DIR", str(tmp_path / "volume-settings"))

    def make(user):
        client = TestClient(create_app())
        client.__enter__()
        opened.append(client)
        client.post("/login", data={"username": user, "password": "sesame", "next": "/"})
        return client

    yield make
    for client in opened:
        client.__exit__(None, None, None)


def test_a_reader_marks_a_webknossos_cell_and_a_non_reader_is_refused(signed_in, tmp_path):
    alice = signed_in("alice")
    put = alice.put("/api/cell-marks/WkRetina/7098678", json={"mark": "complete"})
    assert put.status_code == 200, put.text
    assert put.json()["mark"]["by"] == "alice" and put.json()["mark"]["mark"] == "complete"
    listed = alice.get("/api/cell-marks/WkRetina?audit=5").json()
    assert listed["marks"][0]["id"] == 7098678 and listed["audit"][0]["user"] == "alice"
    assert (tmp_path / "volume-settings" / "cell-marks" / "marks.json").exists()
    assert alice.put("/api/cell-marks/WkRetina/7098678", json={"mark": "merge"}).status_code == 422
    merged = alice.put("/api/cell-marks/WkRetina/3767882", json={"mark": "not_one_cell"})
    assert merged.status_code == 200 and merged.json()["mark"]["mark"] == "not_one_cell"
    assert alice.put("/api/cell-marks/WkRetina/0", json={"mark": "complete"}).status_code == 400

    bob = signed_in("bob")
    for refused in (bob.get("/api/cell-marks/WkRetina"),
                    bob.put("/api/cell-marks/WkRetina/7098678", json={"mark": "incomplete"}),
                    bob.put("/api/cell-marks/WkRetina/7098678", json={"mark": None})):
        assert refused.status_code == 404 and "Retina (webKnossos)" not in refused.text
    held = {m["id"]: m["mark"] for m in alice.get("/api/cell-marks/WkRetina").json()["marks"]}
    assert held == {7098678: "complete", 3767882: "not_one_cell"}
    cleared = alice.put("/api/cell-marks/WkRetina/7098678", json={"mark": None}).json()
    assert cleared["mark"] is None and cleared["changed"]


def _done(client, start):
    assert start.status_code == 200, start.text
    job_id = start.json()["job_id"]
    for _ in range(300):
        job = client.get(f"/api/mesh-jobs/{job_id}?wait=1").json()
        if job["status"] not in ("queued", "running"):
            break
        time.sleep(0.05)
    assert job["status"] == "done", job
    return job_id, job["result"]


def test_a_mark_made_on_a_viking_cell_is_rescored_into_the_search(signed_in, monkeypatch):
    from tests.unit.test_volume_query import FakeBoundaries, FakeViking

    alice = signed_in("alice")
    svc = alice.app.state.service
    fake = FakeViking()
    monkeypatch.setattr(svc, "volume_tables", VolumeTables(lambda s: fake, lambda v: FakeBoundaries(),
                                                           marks=svc.cell_marks))
    job_id, result = _done(alice, alice.post("/api/volume-query-job", json={"sources": ["RC1"]}))
    assert {"Confidence_pct", "Mark", "CalibratedOn"} <= set(result["keys"])
    assert result["volumes"][0]["calibration"]["text"].startswith("Uncalibrated: 0 complete")
    assert alice.put("/api/cell-marks/RC1/1", json={"mark": "complete"}).status_code == 200
    again = alice.post(f"/api/volume-query-jobs/{job_id}/rescore")
    assert again.status_code == 200, again.text
    body = again.json()
    rows = [dict(zip(body["keys"], r, strict=True)) for r in body["rows"]]
    assert {r["ID"]: r["Mark"] for r in rows}[1] == "Complete"
    assert body["volumes"][0]["calibration"]["n_complete"] == 1
    # The rows' features were kept from the kept table at the mark.
    assert svc.cell_marks.features("RC1")[1]["values"]["Likely_pct"] is not None
    csv = alice.get(f"/api/volume-query-files/{job_id}/cells.csv").text
    assert "Complete" in csv
    assert alice.post("/api/volume-query-jobs/nosuchjob/rescore").status_code == 404

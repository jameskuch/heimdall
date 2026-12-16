"""Every label in a volume, kept on the server and brought up to date (2.118.0).

Find pressed with nothing typed lists the volume's labels.  The list is read from
Viking once and kept on disk; after that only the structures Viking changed since
the newest change seen are read, and a count catches a structure deleted.
"""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta

import pytest

from sbfsem.io.odata import ODataError
from sbfsem.service.facade import SbfsemService
from sbfsem.service.labels import LABELS_VERSION, OVERLAP_S, LabelIndex, label_counts

T0 = datetime(2026, 12, 15, 18, 30, 0, tzinfo=UTC)


def _row(sid, label, *, type_id=1, parent=None, at=T0):
    return {"ID": sid, "Label": label, "TypeID": type_id, "ParentID": parent,
            "LastModified": at.strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"}


class _Viking:
    """A volume's Structures: ``rows`` by ID, each with its LastModified.  Counts
    what it is asked, and fails every question while ``down``."""

    base_url = "https://viking.example/Volume/OData/"

    def __init__(self, rows):
        self.rows = {r["ID"]: r for r in rows}
        self.asked: list[tuple] = []
        self.down = False

    def _check(self, what):
        self.asked.append(what)
        if self.down:
            raise ODataError("503 from Viking")

    def newest_structure_change(self):
        self._check(("newest",))
        stamps = [datetime.fromisoformat(r["LastModified"].replace("Z", "+00:00")) for r in self.rows.values()]
        return max(stamps) if stamps else None

    def labeled_structures(self):
        self._check(("all",))
        return [r for r in self.rows.values() if r["Label"] is not None]

    def structures_changed_since(self, stamp):
        self._check(("since", stamp))
        return [r for r in self.rows.values()
                if datetime.fromisoformat(r["LastModified"].replace("Z", "+00:00")) >= stamp]

    def count(self, url):
        self._check(("count",))
        assert "Label ne null" in url
        return sum(r["Label"] is not None for r in self.rows.values())

    def structure_type_names(self):
        return {1: "Cell", 35: "Postsynapse"}

    def close(self):
        pass


def _kinds(viking):
    return [a[0] for a in viking.asked]


def test_the_first_read_is_whole_and_kept_on_disk(tmp_path):
    viking = _Viking([_row(1, "ON BP"), _row(2, "ON BP"), _row(3, "AC"), _row(4, None), _row(5, "  ")])
    index = LabelIndex(tmp_path)
    found = index.update(viking, "NeitzTemporalMonkey")
    assert (found.read, found.why) == ("full", "first")
    # Viking's newest change is asked before the rows, so nothing written meanwhile is missed.
    assert _kinds(viking) == ["newest", "all"]
    assert set(found.state.rows) == {1, 2, 3, 5}, "a blank label is kept, so the count can be compared"
    kept = json.loads((tmp_path / "NeitzTemporalMonkey.json").read_text(encoding="utf-8"))
    assert kept["version"] == LABELS_VERSION and len(kept["rows"]) == 4


def test_after_that_only_what_changed_is_read(tmp_path):
    viking = _Viking([_row(1, "ON BP"), _row(2, "ON BP"), _row(3, "AC")])
    index = LabelIndex(tmp_path)
    index.update(viking, "v")
    viking.asked.clear()
    later = T0 + timedelta(hours=2)
    viking.rows[2] = _row(2, "OFF BP", at=later)          # relabeled
    viking.rows[3] = _row(3, None, at=later)              # label taken away
    viking.rows[6] = _row(6, "ON BP", type_id=35, parent=1, at=later)  # a new labeled synapse
    viking.rows[7] = _row(7, None, at=later)              # a new unlabeled structure
    found = index.update(viking, "v")
    assert found.read == "changes"
    assert viking.asked[0] == ("since", T0 - timedelta(seconds=OVERLAP_S))
    assert _kinds(viking) == ["since", "count"], "never the whole list"
    # The four changed, and c1 again: written at the newest change seen, inside the overlap.
    assert found.rows_read == 5
    assert found.state.rows == {1: ("ON BP", 1, None), 2: ("OFF BP", 1, None), 6: ("ON BP", 35, 1)}
    assert found.state.stamp == later
    viking.asked.clear()
    index.update(viking, "v")
    assert viking.asked[0] == ("since", later - timedelta(seconds=OVERLAP_S)), "from the newest change seen"


def test_a_structure_deleted_in_viking_reads_the_list_whole_again(tmp_path):
    viking = _Viking([_row(1, "ON BP"), _row(2, "AC")])
    index = LabelIndex(tmp_path)
    index.update(viking, "v")
    del viking.rows[2]
    viking.asked.clear()
    found = index.update(viking, "v")
    assert (found.read, found.why) == ("full", "count")
    assert set(found.state.rows) == {1}


def test_read_all_again_is_whole(tmp_path):
    viking = _Viking([_row(1, "ON BP")])
    index = LabelIndex(tmp_path)
    index.update(viking, "v")
    found = index.update(viking, "v", full=True)
    assert (found.read, found.why) == ("full", "asked")


def test_a_restarted_server_reads_the_kept_file_and_only_the_changes(tmp_path):
    viking = _Viking([_row(1, "ON BP")])
    LabelIndex(tmp_path).update(viking, "v")
    viking.asked.clear()
    found = LabelIndex(tmp_path).update(viking, "v")
    assert found.read == "changes" and _kinds(viking) == ["since", "count"]


def test_a_file_of_another_version_or_unreadable_is_read_whole_again(tmp_path):
    viking = _Viking([_row(1, "ON BP")])
    (tmp_path / "v.json").write_text(json.dumps({"version": LABELS_VERSION + 1, "rows": []}), encoding="utf-8")
    assert LabelIndex(tmp_path).update(viking, "v").read == "full"
    (tmp_path / "w.json").write_text("{not json", encoding="utf-8")
    assert LabelIndex(tmp_path).update(viking, "w").why == "first"


def test_when_viking_does_not_answer_the_kept_list_stands_and_says_so(tmp_path):
    viking = _Viking([_row(1, "ON BP")])
    index = LabelIndex(tmp_path)
    index.update(viking, "v")
    viking.down = True
    found = index.update(viking, "v")
    assert found.read == "kept" and "503" in found.note
    assert found.state.rows == {1: ("ON BP", 1, None)}
    with pytest.raises(ODataError):
        LabelIndex(tmp_path / "other").update(viking, "v")


def test_the_list_counts_each_label_once_by_type_blank_ones_left_out():
    # "ON BP " and " AC" as Temporal's c87646 and Inferior's " AC (NGS)" are: the same label as
    # Find's table shows it, never a second row that looks the same.
    rows = {1: ("ON BP", 1, None), 2: ("on bp", 1, None), 3: ("ON BP", 35, 1), 4: (" AC", 1, None),
            5: ("  ", 1, None), 6: ("ON BP ", 1, None)}
    names = {1: "Cell", 35: "Postsynapse"}
    out = label_counts(rows, lambda t: names.get(t, ""))
    assert [(e["label"], e["structures"], e["cells"]) for e in out] == [
        ("AC", 1, 1), ("ON BP", 3, 2), ("on bp", 1, 1)]
    assert out[1]["types"] == [("Cell", 2), ("Postsynapse", 1)]


def test_the_service_names_the_types_and_says_how_it_read(tmp_path):
    svc = SbfsemService(offline=True, cache_dir=str(tmp_path))
    try:
        viking = _Viking([_row(1, "ON BP"), _row(2, "ON BP", type_id=35, parent=1), _row(3, "AC", type_id=9999)])
        svc._clients["NeitzTemporalMonkey"] = viking
        listed = svc.labels("t")
        assert listed.source == "NeitzTemporalMonkey" and listed.read == "full" and listed.why == "first"
        assert [(e.label, e.structures, e.cells, e.types) for e in listed.labels] == [
            ("AC", 1, 1, [("Type 9999", 1)]), ("ON BP", 2, 1, [("Cell", 1), ("Postsynapse", 1)])]
        assert listed.n_structures == 3
        assert (tmp_path / "labels" / "NeitzTemporalMonkey.json").is_file(), "kept beside the OData answers"
        assert svc.labels("t").read == "changes"
    finally:
        svc.close()


def test_the_route_answers_the_list(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient

    from sbfsem_web.app import create_app

    monkeypatch.setenv("SBFSEM_CACHE_DIR", str(tmp_path))
    app = create_app()
    with TestClient(app) as client:
        viking = _Viking([_row(1, "ON BP")])
        app.state.service._clients["NeitzTemporalMonkey"] = viking
        got = client.get("/api/volumes/t/labels")
        assert got.status_code == 200, got.text
        assert got.json()["labels"][0]["label"] == "ON BP"
        assert client.get("/api/volumes/t/labels?full=true").json()["why"] == "asked"
        viking.down = True
        app.state.service._labels = LabelIndex(None)   # nothing kept: Viking's failure shows
        assert client.get("/api/volumes/t/labels").status_code == 502

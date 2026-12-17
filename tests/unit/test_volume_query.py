"""Settings → Volume Query (2.183.0): every cell of a volume as a row of measures from Viking's
whole-volume groupings, a query over them, the service's kept and updated tables, and the
routes.  A small volume of seven structures stands in for Viking."""

from __future__ import annotations

import copy
import io
import math
import time
from datetime import UTC, datetime, timedelta

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from sbfsem.analysis import volume_query as vq
from sbfsem.service.volume_query import VolumeTables
from sbfsem_web.app import create_app

NOW = datetime(2026, 12, 17, tzinfo=UTC)
SCALE = (2.176, 2.176, 70.0)
PX = 1000.0 / SCALE[0]          # pixels per µm
SOMA_R = 3.0 * PX               # a 6 µm soma's radius in pixels


def _stamp(days_ago: float) -> str:
    return (NOW - timedelta(days=days_ago)).isoformat().replace("+00:00", "Z")


class FakeViking:
    """The answers of ``ODataClient.survey_*`` for a small volume, and a record of what was asked."""

    def __init__(self):
        self.asked: list[tuple[str, object]] = []
        self.structures = [
            {"ID": 1, "TypeID": 1, "Label": "ON BC", "Notes": "done; check tips", "Verified": True,
             "Created": _stamp(900), "LastModified": _stamp(400), "Username": "ann"},
            {"ID": 2, "TypeID": 1, "Label": "ON  bc", "Notes": "", "Verified": False,
             "Created": _stamp(800), "LastModified": _stamp(800), "Username": "bob"},
            {"ID": 3, "TypeID": 1, "Label": "OFF BC", "Notes": "", "Verified": False,
             "Created": _stamp(30), "LastModified": _stamp(30), "Username": "cy"},
            {"ID": 4, "TypeID": 1, "Label": None, "Notes": None, "Verified": False,
             "Created": _stamp(2), "LastModified": _stamp(2), "Username": "cy"},
            {"ID": 5, "TypeID": 3, "Label": "vessel", "Notes": "", "Verified": False,
             "Created": _stamp(10), "LastModified": _stamp(10), "Username": "ann"},
            {"ID": 6, "TypeID": 1, "Label": "ON BC", "Notes": "", "Verified": False,
             "Created": _stamp(10), "LastModified": _stamp(10), "Username": "ann"},
            {"ID": 7, "TypeID": 1, "Label": "on bc", "Notes": "", "Verified": False,
             "Created": _stamp(10), "LastModified": _stamp(10), "Username": "ann"},
        ]
        # (ParentID, TypeCode) -> n
        self.shapes = {(1, 1): 100, (2, 6): 95, (2, 1): 5, (3, 1): 3, (5, 1): 10, (6, 1): 50, (7, 1): 200,
                       (101, 1): 4}    # 101: a synapse's own annotations, not a row
        self.loc = {
            1: {"n": 100, "z0": 10, "z1": 60, "nz": 51, "x0": 4000, "x1": 6000, "y0": 4000, "y1": 6000, "rmax": SOMA_R, "rsum": 100 * PX},
            2: {"n": 100, "z0": 0, "z1": 40, "nz": 41, "x0": 100, "x1": 2000, "y0": 3000, "y1": 4000, "rmax": 1 * PX, "rsum": 50 * PX},
            3: {"n": 3, "z0": 20, "z1": 22, "nz": 3, "x0": 5000, "x1": 5100, "y0": 5000, "y1": 5100, "rmax": 0.5 * PX, "rsum": 1.5 * PX},
            5: {"n": 10, "z0": 20, "z1": 30, "nz": 10, "x0": 7000, "x1": 8000, "y0": 7000, "y1": 8000, "rmax": 2 * PX, "rsum": 10 * PX},
            6: {"n": 50, "z0": 40, "z1": 60, "nz": 21, "x0": 1000, "x1": 1500, "y0": 8000, "y1": 8500, "rmax": SOMA_R, "rsum": 50 * PX},
            7: {"n": 200, "z0": 60, "z1": 95, "nz": 36, "x0": 4500, "x1": 9000, "y0": 4500, "y1": 9000, "rmax": SOMA_R, "rsum": 300 * PX},
            101: {"n": 4, "z0": 11, "z1": 12, "nz": 2, "x0": 4100, "x1": 4200, "y0": 4100, "y1": 4200, "rmax": 0.1 * PX, "rsum": 0.4 * PX},
        }
        self.links = {1: 99, 2: 98, 3: 0, 5: 9, 6: 49, 7: 199}
        self.marks = [{"ParentID": 1, "Terminal": True, "OffEdge": False, "n": 2},
                      {"ParentID": 2, "Terminal": False, "OffEdge": True, "n": 3},
                      {"ParentID": 7, "Terminal": True, "OffEdge": False, "n": 4}]
        self.annotators = [(1, "ann", 70), (1, "bob", 30), (2, "bob", 100), (3, "cy", 3), (5, "ann", 10),
                           (6, "ann", 50), (7, "ann", 150), (7, "dee", 50)]
        self.wide = [{"ParentID": 1, "X": 5000, "Y": 5000, "VolumeX": 5000, "VolumeY": 5000, "Z": 20, "Radius": SOMA_R},
                     {"ParentID": 1, "X": 5000, "Y": 5000, "VolumeX": 5000, "VolumeY": 5000, "Z": 21, "Radius": SOMA_R * 0.9},
                     {"ParentID": 6, "X": 1200, "Y": 8200, "VolumeX": 1200, "VolumeY": 8200, "Z": 50, "Radius": SOMA_R},
                     {"ParentID": 7, "X": 6000, "Y": 6000, "VolumeX": 6000, "VolumeY": 6000, "Z": 80, "Radius": SOMA_R}]
        self.children = [{"ParentID": 1, "TypeID": 35, "n": 5}, {"ParentID": 1, "TypeID": 73, "n": 3},
                         {"ParentID": 1, "TypeID": 28, "n": 1}, {"ParentID": 1, "TypeID": 267, "n": 1},
                         {"ParentID": 3, "TypeID": 35, "n": 2}, {"ParentID": 7, "TypeID": 245, "n": 1}]
        self.partners = [
            {"SourceParent": 1, "SourceType": 73, "TargetParent": 3, "TargetType": 35, "n": 2},
            {"SourceParent": 1, "SourceType": 28, "TargetParent": 6, "TargetType": 28, "n": 1},
            {"SourceParent": 1, "SourceType": 34, "TargetParent": 7, "TargetType": 267, "n": 1},   # glial
            {"SourceParent": None, "SourceType": 1, "TargetParent": 2, "TargetType": 35, "n": 1},
        ]
        self.fresh = {r["ID"]: (NOW - timedelta(days=d), 0) for r, d in
                      zip(self.structures, (5, 700, 30, 2, 10, 10, 1), strict=True)}
        self.print = {"locations": 466, "location_links": 454, "structure_links": 5,
                      "newest_location": "2026-12-16T00:00:00+00:00", "newest_structure": "2026-12-15T00:00:00+00:00"}

    def _note(self, what, ids=None):
        self.asked.append((what, None if ids is None else sorted(ids)))

    def _keep(self, pid, ids):
        return ids is None or pid in set(ids)

    def survey_fingerprint(self):
        self._note("fingerprint")
        return dict(self.print)

    def survey_structures(self):
        self._note("structures")
        return copy.deepcopy(self.structures)

    def survey_shapes(self, ids=None):
        self._note("shapes", ids)
        return [{"ParentID": p, "TypeCode": c, "n": n} for (p, c), n in self.shapes.items() if self._keep(p, ids)]

    def survey_locations(self, ids=None):
        self._note("locations", ids)
        return [{"ParentID": p, **v} for p, v in self.loc.items() if self._keep(p, ids)]

    def survey_links(self):
        self._note("links")
        return [{"ParentID": p, "n": n} for p, n in self.links.items()]

    def survey_end_marks(self):
        self._note("end_marks")
        return copy.deepcopy(self.marks)

    def survey_annotators(self, ids=None):
        self._note("annotators", ids)
        return [{"ParentID": p, "Username": u, "n": n} for p, u, n in self.annotators if self._keep(p, ids)]

    def survey_wide_annotations(self, min_radius, ids=None):
        self._note("wide", ids)
        return [r for r in copy.deepcopy(self.wide) if r["Radius"] >= min_radius and self._keep(r["ParentID"], ids)]

    def survey_children(self):
        self._note("children")
        return copy.deepcopy(self.children)

    def survey_partners(self):
        self._note("partners")
        return copy.deepcopy(self.partners)

    def annotation_extent(self):
        return {"x0": 0.0, "x1": 10000.0, "y0": 0.0, "y1": 10000.0, "z0": -100.0, "z1": 200.0, "n": 466.0}

    def structure_type_names(self):
        return {1: "Cell", 3: "Vessel", 35: "Postsynapse"}

    def structure_freshness(self, ids, depth=0):
        self._note("freshness")
        return {i: self.fresh[i] for i in ids if i in self.fresh}

    def get_scale(self):
        return SCALE


class FakeBoundaries:
    """IPL depth fraction = (z µm − 2) / 2: section 20 (1.4 µm) is in the INL, 50 (3.5) in
    the IPL, 80 (5.6) in the GCL."""

    def micron2ipl(self, xyz, method="column"):
        pts = np.asarray(xyz, dtype=float).reshape(-1, 3)
        return (pts[:, 2] - 2.0) / 2.0


def _survey(fake: FakeViking | None = None, *, boundaries=True) -> vq.Survey:
    fake = fake or FakeViking()
    return vq.Survey(
        source="RC1", volume_name="RC1", scale_nm=SCALE, structures=fake.survey_structures(),
        shapes=fake.survey_shapes(), locations=fake.survey_locations(), links=fake.survey_links(),
        end_marks=fake.survey_end_marks(), annotators=fake.survey_annotators(),
        wide=fake.survey_wide_annotations(2.5 * PX), children=fake.survey_children(),
        partners=fake.survey_partners(), freshness=fake.fresh, extent=fake.annotation_extent(),
        type_names=fake.structure_type_names(), boundaries=FakeBoundaries() if boundaries else None)


@pytest.fixture(scope="module")
def table() -> pd.DataFrame:
    return vq.survey_table(_survey(), now=NOW)


def _row(t, sid) -> pd.Series:
    return t.set_index("ID").loc[sid]


# -- the table -------------------------------------------------------------------------------

def test_one_row_per_top_level_structure_with_every_column(table):
    assert sorted(table["ID"]) == [1, 2, 3, 4, 5, 6, 7], "a synapse's own annotations are no row"
    measured = {c.key for c in vq.MEASURED_COLUMNS + vq.NEAR_COLUMNS}    # added by the service (with_measures, with_near)
    missing = {c.key for c in vq.COLUMNS} - set(table.columns) - {"Edge", "Region"} - measured
    assert missing == set()


def test_shapes_counts_and_shares(table):
    two = _row(table, 2)
    assert (two["Annotations"], two["ClosedCurves"], two["Discs"]) == (100, 95, 5)
    assert two["ClosedCurve_pct"] == pytest.approx(95.0)
    assert two["Outline_pct"] == pytest.approx(95.0) and two["Disc_pct"] == pytest.approx(5.0)
    four = _row(table, 4)
    assert four["Annotations"] == 0 and np.isnan(four["ClosedCurve_pct"]), "no annotations: no share"


def test_sections_box_size_and_soma_in_microns(table):
    one = _row(table, 1)
    assert (one["Sections"], one["ZFirst"], one["ZLast"]) == (51, 10, 60)
    assert one["Depth_um"] == pytest.approx(50 * 0.070)
    assert one["X0_um"] == pytest.approx(4000 * 0.002176) and one["Width_um"] == pytest.approx(2000 * 0.002176)
    assert one["Soma_um"] == pytest.approx(6.0) and bool(one["HasSoma"])
    assert one["RadiusSum_um"] == pytest.approx(100.0)
    assert not bool(_row(table, 2)["HasSoma"]), "2 µm across is no soma"
    assert one["SomaX_um"] == pytest.approx(5000 * 0.002176) and one["SomaZ_um"] == pytest.approx(20 * 0.070)


def test_pieces_are_annotations_less_links_and_marks_are_counted(table):
    assert [_row(table, i)["Pieces"] for i in (1, 2, 3, 4)] == [1, 2, 3, 0]
    assert (_row(table, 1)["TerminalMarks"], _row(table, 2)["OffEdgeMarks"], _row(table, 7)["EndMarks"]) == (2, 3, 4)


def test_soma_layer_from_the_boundaries_and_without_them(table):
    assert [_row(table, i)["SomaLayer"] for i in (1, 6, 7, 2)] == ["INL", "IPL", "GCL", "no soma"]
    assert _row(table, 1)["SomaIPLDepth_pct"] == pytest.approx((1.4 - 2.0) / 2.0 * 100)
    bare = vq.survey_table(_survey(boundaries=False), now=NOW)
    assert _row(bare, 1)["SomaLayer"] == "no markers" and np.isnan(_row(bare, 1)["SomaIPLDepth_pct"])
    assert vq.layer_of(float("nan"), True, True) == "outside markers"


def test_activity_dates_and_annotators(table):
    one = _row(table, 1)
    assert one["Creator"] == "ann" and one["Created"].startswith("2024-")
    assert one["DaysSinceEdit"] == pytest.approx(5.0), "the freshness (its annotations) is newer than its row"
    assert _row(table, 2)["DaysSinceEdit"] == pytest.approx(700.0)
    assert (one["Annotators"], one["TopAnnotator"], one["AnnotatorList"]) == (2, "ann", "ann (70); bob (30)")


def test_synapses_by_side_and_partners_without_glial_contacts(table):
    one = _row(table, 1)
    assert (one["Inputs"], one["Outputs"], one["GapJunctions"], one["GlialContacts"]) == (5, 3, 1, 1)
    assert one["Synapses"] == 9
    assert (one["Partners"], one["OutputPartners"], one["InputPartners"]) == (2, 1, 0), "3 and 6; 7 is glial"
    assert (_row(table, 3)["InputPartners"], _row(table, 7)["Partners"]) == (1, 0)
    assert _row(table, 7)["OtherChildren"] == 1
    assert vq.side_of_type(267) == "glial" and vq.side_of_type(28) == "gap" and vq.side_of_type("x") == "other"


def test_edge_and_region_by_the_margin():
    t = vq.place(vq.survey_table(_survey(), now=NOW), 2.0)
    assert _row(t, 2)["Edge"] == "cut off", "marked Off Edge"
    assert _row(t, 4)["Edge"] == "whole" and np.isnan(_row(t, 4)["EdgeGap_um"]), "nothing drawn: not at an edge"
    assert _row(t, 1)["Edge"] == "whole" and _row(t, 1)["Region"] == "center"
    assert _row(t, 6)["Region"] == "periphery" and _row(t, 4)["Region"] == ""
    wide = vq.place(vq.survey_table(_survey(), now=NOW), 8.0)
    assert _row(wide, 1)["Edge"] == "cut off", "an 8 µm margin reaches 1's box (7.7 µm from the first section)"


def test_the_score_compares_a_cell_with_its_label_s_peers(table):
    one, six, seven, two = (_row(table, i) for i in (1, 6, 7, 2))
    # Peers: 1, 6 and 7 (label "ON BC" in any spacing or case, with a soma); upper quartiles:
    # annotations 150, sections 43.5, end marks 3.
    assert one["ScoreBasis"] == "label (3 cells)"
    assert one["Score"] == pytest.approx(20 + 20 + 20 * 100 / 150 + 20 + 20 * 2 / 3, abs=0.06)
    assert seven["Score"] == pytest.approx(100 - 20 * (1 - 36 / 43.5), abs=0.06) and six["ScoreBasis"] == "label (3 cells)"
    assert two["Score"] == pytest.approx(0 + 10 + 20 * 100 / 150 + 20 * 41 / 43.5 + 20, abs=0.06)
    assert _row(table, 3)["ScoreBasis"].startswith("volume"), "OFF BC has no three peers"
    assert _row(table, 4)["Score"] == 0.0
    assert one["LabelCells"] == 4 and one["LabelMeanScore"] == pytest.approx(
        table[table["Label"].map(vq.label_key) == "on bc"]["Score"].mean(), abs=0.05)
    assert one["Annotations_vs_label_pct"] == pytest.approx(100 * 100 / 100.0), "the label's median is 100"
    assert np.isnan(_row(table, 4)["LabelCells"]), "no label: no label average"


# -- the query --------------------------------------------------------------------------------

def _ids(result) -> list[int]:
    return sorted(int(i) for i in result.rows["ID"])


def test_an_open_query_lists_every_cell_and_every_type_on_request(table):
    open_ = vq.run_query([table], {})
    assert (open_.matched, open_.total) == (6, 6) and 5 not in _ids(open_)
    assert list(open_.rows["ID"])[:2] == [7, 1], "highest score first"
    assert vq.run_query([table], {"types": []}).total == 7


def test_95_percent_closed_curve(table):
    assert _ids(vq.run_query([table], {"ranges": {"ClosedCurve_pct": [95, None]}})) == [2]
    assert _ids(vq.run_query([table], {"ranges": {"ClosedCurve_pct": [None, 94.9]}})) == [1, 3, 6, 7]


@pytest.mark.parametrize(("label", "ids"), [
    ({"text": "on bc"}, [1, 2, 6, 7]),
    ({"text": "ON BC", "mode": "exact", "case": True}, [1, 6]),
    ({"text": "OFF, vessel", "mode": "words"}, [3]),
    ({"text": "^o(n|ff) +bc$", "mode": "regex"}, [1, 2, 3, 6, 7]),
    ({"mode": "unlabeled"}, [4]),
    ({"mode": "labeled"}, [1, 2, 3, 6, 7]),
    ({"text": "on", "negate": True}, [3, 4]),
    ({"text": "   "}, [1, 2, 3, 4, 6, 7]),
])
def test_label_matching(table, label, ids):
    assert _ids(vq.run_query([table], {"label": label})) == ids


def test_notes_annotator_ids_dates_percentiles_and_choices(table):
    assert _ids(vq.run_query([table], {"notes": {"text": "tips"}})) == [1]
    assert _ids(vq.run_query([table], {"annotator": "DEE"})) == [7]
    assert _ids(vq.run_query([table], {"annotator": "cy"})) == [3, 4], "the creator counts"
    assert _ids(vq.run_query([table], {"ids": [2, 3, 99]})) == [2, 3]
    assert _ids(vq.run_query([table], {"ranges": {"LastEdit": ["2026-12-01", None]}})) == [1, 4, 6, 7]
    assert _ids(vq.run_query([table], {"ranges": {"DaysSinceEdit": [365, None]}})) == [2]
    top = vq.run_query([table], {"percentiles": {"Annotations": [80, None]}})
    assert _ids(top) == [7], "the top fifth of six cells"
    assert _ids(vq.run_query([table], {"choices": {"SomaLayer": ["GCL", "INL"]}})) == [1, 7]
    assert _ids(vq.run_query([table], {"choices": {"HasSoma": [False]}})) == [2, 3, 4]
    assert _ids(vq.run_query([table], {"choices": {"Edge": ["cut off"]}, "edge_margin_um": 0})) == [2]


def test_sort_limit_and_the_count_of_all_found(table):
    r = vq.run_query([table], {"sort": [{"column": "Annotations", "desc": False}], "limit": 2})
    assert list(r.rows["ID"]) == [4, 3] and r.matched == 6


def test_several_volumes_keep_each_id_with_its_volume(table):
    other = table.assign(Volume="Inferior Monkey", Source="NeitzInferiorMonkey")
    r = vq.run_query([table, other], {"ids": [1]})
    assert sorted(zip(r.rows["Source"], r.rows["ID"], strict=True)) == [("NeitzInferiorMonkey", 1), ("RC1", 1)]
    assert sorted((v["volume"], v["matched"]) for v in r.per_volume) == [("Inferior Monkey", 1), ("RC1", 1)]


@pytest.mark.parametrize(("query", "words"), [
    ({"ranges": {"Nope": [1, 2]}}, "No column"),
    ({"ranges": {"Label": [1, 2]}}, "numbers only"),
    ({"ranges": {"Score": ["a", 2]}}, "not a number"),
    ({"ranges": {"LastEdit": ["yesterday-ish", None]}}, "not a date"),
    ({"choices": {"Score": [1]}}, "category only"),
    ({"label": {"text": "(", "mode": "regex"}}, "regular expression"),
    ({"label": {"text": "x", "mode": "fuzzy"}}, "mode must be"),
    ({"sort": [{"column": "Nope"}]}, "No column"),
    ({"edge_margin_um": -1}, "0 or more"),
    ({"whatever": 1}, "Unknown"),
])
def test_a_query_that_cannot_run_is_refused_before_any_data(query, words):
    with pytest.raises(vq.QueryError, match=words):
        vq.check_query(query)


def test_the_averages_per_label(table):
    s = vq.run_query([table], {}).summary
    on = s[s["Label"].str.lower().str.replace(" ", "") == "onbc"].iloc[0]
    assert on["Cells"] == 4 and on["WithSoma_pct"] == pytest.approx(75.0)
    assert on["MeanAnnotations"] == pytest.approx((100 + 100 + 50 + 200) / 4)
    assert list(s["Label"]).count("(no label)") == 1
    assert vq.label_summary(table.iloc[0:0]).empty


def test_files_carry_the_volume_beside_every_id(table):
    r = vq.run_query([table], {})
    head = vq.to_csv(r.rows, ["Score", "Label"]).splitlines()[0]
    assert head == "Volume,Source,ID,Score,Label"
    import openpyxl
    book = openpyxl.load_workbook(io.BytesIO(vq.to_xlsx(r, made=[("Volumes", "RC1")])))
    assert book.sheetnames == ["Cells", "By label", "About"]
    about = {row[0]: row[1] for row in book["About"].iter_rows(min_row=2, values_only=True)}
    assert about["Found"] == "6 of 6" and about["Score formula"] == vq.SCORE_TEXT
    rows = vq.rows_json(r.rows, ["ID", "Score", "HasSoma", "ClosedCurve_pct"])
    assert all(x[:2] == ["RC1", "RC1"] and isinstance(x[2], int) and isinstance(x[4], bool) for x in rows)
    assert any(x[5] is None for x in rows), "NaN as null"


# -- the service --------------------------------------------------------------------------

def _tables(fake):
    return VolumeTables(lambda source: fake, lambda volume: FakeBoundaries())


def test_a_table_is_kept_while_the_fingerprint_holds_and_updated_when_it_moves():
    fake = FakeViking()
    tables = _tables(fake)
    first, about = tables.table("RC1")
    assert about["how"] == "built" and about["has_boundaries"] and len(first) == 7
    again, about = tables.table("RC1")
    assert about["how"] == "kept" and again is first
    # Cell 3 gets 40 discs and two links, by someone new; Viking's freshness and fingerprint move.
    fake.shapes[(3, 1)] = 43
    fake.loc[3] = {**fake.loc[3], "n": 43, "z1": 60, "nz": 41}
    fake.links[3] = 40
    fake.annotators.append((3, "eve", 40))
    fake.fresh[3] = (NOW, 43)
    fake.print["locations"] += 40
    fake.asked.clear()
    updated, about = tables.table("RC1")
    assert about["how"] == "updated"
    assert ("shapes", [3]) in fake.asked and ("locations", [3]) in fake.asked, "only the changed cell asked again"
    assert ("shapes", None) not in fake.asked
    whole = vq.survey_table(_survey(fake), now=NOW)
    cols = [c for c in whole.columns if c not in ("DaysSinceEdit", "Source", "Volume")]
    pd.testing.assert_frame_equal(updated.set_index("ID").sort_index()[cols[1:]],
                                  whole.set_index("ID").sort_index()[cols[1:]], check_dtype=False)
    assert _row(updated, 3)["Annotations"] == 43 and _row(updated, 3)["TopAnnotator"] == "eve"


def test_too_many_changes_or_a_rebuild_ask_for_everything(monkeypatch):
    import sbfsem.service.volume_query as svq

    fake = FakeViking()
    tables = _tables(fake)
    tables.table("RC1")
    monkeypatch.setattr(svq, "UPDATE_MAX", 0)
    fake.fresh[1] = (NOW, 1)
    fake.print["locations"] += 1
    assert tables.table("RC1")[1]["how"] == "built"
    assert tables.table("RC1", rebuild=True)[1]["how"] == "built"


def test_a_webknossos_volume_is_refused(monkeypatch):
    import sbfsem.service.volume_query as svq
    from sbfsem.core.external import ExternalVolume

    outside = object.__new__(ExternalVolume)
    object.__setattr__(outside, "display_name", "wk")
    object.__setattr__(outside, "kind", "webknossos")
    monkeypatch.setattr(svq.Volumes, "from_str", staticmethod(lambda source: outside))
    with pytest.raises(ValueError, match="Viking's annotations"):
        VolumeTables.volume("wk")


# -- the routes ---------------------------------------------------------------------------

@pytest.fixture(scope="module")
def client():
    app = create_app()
    with TestClient(app) as test_client:
        app.state.service.offline = True
        yield test_client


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


def test_the_columns_route(client):
    answer = client.get("/api/volume-query/columns").json()
    assert [c["key"] for c in answer["columns"]] == [c.key for c in vq.COLUMNS]
    assert answer["score_text"] == vq.SCORE_TEXT and "regex" in answer["text_modes"]


def test_a_query_job_answers_rows_averages_and_files(client, monkeypatch):
    svc = client.app.state.service
    monkeypatch.setattr(svc, "volume_tables", _tables(FakeViking()))
    job_id, result = _done(client, client.post("/api/volume-query-job", json={
        "sources": ["RC1"], "query": {"ranges": {"ClosedCurve_pct": [95, None]}}}))
    assert (result["matched"], result["total"]) == (1, 6)
    row = dict(zip(result["keys"], result["rows"][0], strict=True))
    assert (row["Source"], row["ID"], row["Label"]) == ("RC1", 2, "ON  bc")
    assert result["summary"][0]["Cells"] == 1 and result["volumes"][0]["how"] == "built"
    _, open_ = _done(client, client.post("/api/volume-query-job", json={"sources": ["RC1"]}))
    assert open_["matched"] == 6 and open_["volumes"][0]["how"] == "kept"
    csv = client.get(f"/api/volume-query-files/{job_id}/cells.csv")
    assert csv.status_code == 200 and 'filename="advanced-find-RC1-cells.csv"' in csv.headers["content-disposition"]
    assert csv.text.splitlines()[0].startswith("Volume,Source,ID,")
    assert client.get(f"/api/volume-query-files/{job_id}/labels.csv").text.startswith("Volume,Label,Cells")
    assert client.get(f"/api/volume-query-files/{job_id}/xlsx").status_code == 200
    assert client.get(f"/api/volume-query-files/{job_id}/notes.txt").status_code == 404
    assert client.get("/api/volume-query-files/nosuchjob/xlsx").status_code == 404


@pytest.mark.parametrize(("body", "status", "words"), [
    ({"sources": ["RC1"], "query": {"ranges": {"Nope": [1, 2]}}}, 400, "No column"),
    ({"sources": ["RC1"], "columns": ["Nope"]}, 400, "No column"),
    ({"sources": []}, 422, ""),
    ({"sources": ["NoSuchVolume"]}, 404, ""),
])
def test_a_query_that_cannot_run_is_refused(client, body, status, words):
    response = client.post("/api/volume-query-job", json=body)
    assert response.status_code == status
    if words:
        assert words in response.json()["detail"]


# -- Measure exactly (2.184.0) --------------------------------------------------------------

def _measured_cell():
    """A soma (4 µm radius, at section 3) and three processes: one ends Terminal (12), one Off
    Edge (21) and one open (30).  1 µm per pixel and per section."""
    from sbfsem.core.structure import Neuron

    cell = {1: (0, 0, 3, 4.0), 10: (8, 0, 3, 0.5), 11: (16, 0, 3, 0.5), 12: (24, 0, 3, 0.5),
            20: (-10, 0, 4, 0.5), 21: (-20, 0, 4, 0.5), 30: (0, -10, 3, 0.5)}
    nodes = pd.DataFrame([(i, 100, x, y, z, r) for i, (x, y, z, r) in cell.items()],
                         columns=["ID", "ParentID", "VolumeX", "VolumeY", "Z", "Radius"])
    nodes["X"], nodes["Y"] = nodes["VolumeX"], nodes["VolumeY"]
    nodes["Terminal"] = nodes["ID"].isin({12})
    nodes["OffEdge"] = nodes["ID"].isin({21})
    nodes["TypeCode"] = 1
    edges = pd.DataFrame([(100, a, b) for a, b in [(1, 10), (10, 11), (11, 12), (1, 20), (20, 21), (1, 30)]],
                         columns=["ID", "A", "B"])
    synapses = pd.DataFrame(columns=["ID", "ParentID", "TypeID", "Tags", "Label"])
    return Neuron(100, "i", nodes=nodes, edges=edges, synapses=synapses, volume_scale=(1000.0, 1000.0, 1000.0),
                  viking={"Label": "test"})


def test_a_cell_measured_exactly():
    m = vq.measure_cell(_measured_cell(), FakeBoundaries(), now=NOW)
    assert set(m) == {c.key for c in vq.MEASURED_COLUMNS}
    assert (m["Tips"], m["TipsTerminal"], m["TipsOffEdge"], m["TipsOpen"]) == (3, 1, 1, 1)
    assert m["ExactScore_pct"] == pytest.approx(200 / 3, abs=0.01), "Terminal and Off Edge tips of all tips"
    assert m["CableLength_um"] == pytest.approx(8 * 3 + math.hypot(10, 1) + 10 + 10, abs=1e-3), "center to center"
    assert m["SkeletonProblems"] == m["Loops"] + m["Jumps"] + m["Hairpins"] + m["Spikes"]
    # The soma left out: four annotations at 3 µm (50 %) and two at 4 µm (100 %): the median 50, the
    # quartiles 50 and 87.5.
    assert m["ArborDepth_pct"] == pytest.approx(50.0) and m["ArborSpread_pct"] == pytest.approx(37.5)
    assert m["FieldArea_um2"] == pytest.approx(0.5 * 44 * 10), "the hull of (24,0), (-20,0), (0,-10)"
    assert m["Measured"] is True and m["MeasuredAt"] == NOW.isoformat(timespec="seconds")
    no_markers = vq.measure_cell(_measured_cell(), None)
    assert math.isnan(no_markers["ArborDepth_pct"]) and math.isnan(no_markers["ArborSpread_pct"])


def test_measures_are_added_beside_the_quick_ones(table):
    t = vq.with_measures(table, {2: {"Measured": True, "ExactScore_pct": 80.0, "Tips": 5, "MeasuredAt": "x"}})
    assert {c.key for c in vq.MEASURED_COLUMNS} <= set(t.columns)
    assert _row(t, 2)["Measured"] and _row(t, 2)["ExactScore_pct"] == 80.0 and _row(t, 2)["Score"] == _row(table, 2)["Score"]
    assert not _row(t, 1)["Measured"] and math.isnan(_row(t, 1)["ExactScore_pct"]) and pd.isna(_row(t, 1)["MeasuredAt"])
    r = vq.run_query([t], {"ranges": {"ExactScore_pct": [50, None]}, "sort": [{"column": "ExactScore_pct", "desc": True}]})
    assert _ids(r) == [2]
    summary = vq.label_summary(vq.run_query([t], {}).rows)
    assert "MeanExactScore_pct" in summary.columns


def _measuring(fake, fail=(), settings="defaults"):
    calls = []

    def measure_one(volume, structure_id):
        calls.append(structure_id)
        if structure_id in fail:
            raise ValueError(f"c{structure_id} would not load")
        return {"Measured": True, "ExactScore_pct": float(structure_id * 10), "Tips": structure_id,
                "MeasuredAt": NOW.isoformat()}

    box = {"settings": settings}
    tables = VolumeTables(lambda source: fake, lambda volume: FakeBoundaries(), measure_one=measure_one,
                          settings=lambda volume: box["settings"])
    return tables, calls, box


def test_measure_exactly_measures_the_cells_found_once_and_again_when_they_change():
    fake = FakeViking()
    tables, calls, box = _measuring(fake, fail={7})
    query = {"label": {"text": "bc", "mode": "contains"}}
    found, _ = tables.query(["RC1"], query)
    assert not found.rows["Measured"].any() and len(tables.to_measure(found.rows)) == 5
    result, about, run = tables.measure(["RC1"], query)
    assert sorted(calls) == [1, 2, 3, 6, 7] and (run["asked"], run["measured"]) == (5, 4)
    assert run["failed"] == [{"Volume": "RC1", "Source": "RC1", "ID": 7, "Why": "c7 would not load"}]
    assert sorted(result.rows.loc[result.rows["Measured"], "ID"]) == [1, 2, 3, 6]
    assert _row(result.rows, 3)["ExactScore_pct"] == 30.0
    # Again: only the one that failed is left.
    calls.clear()
    tables.measure(["RC1"], query)
    assert calls == [7]
    # Cell 3 is edited in Viking: its measurement no longer holds, and is made again.
    fake.loc[3] = {**fake.loc[3], "n": 4}
    fake.shapes[(3, 1)] = 4
    fake.fresh[3] = (NOW, 4)
    fake.print["locations"] += 1
    found, _ = tables.query(["RC1"], query)
    assert not _row(found.rows, 3)["Measured"] and _row(found.rows, 1)["Measured"]
    calls.clear()
    tables.measure(["RC1"], query)
    assert sorted(calls) == [3, 7]
    # The volume's registration or correction changes: nothing measured holds.
    box["settings"] = "other"
    found, _ = tables.query(["RC1"], query)
    assert not found.rows["Measured"].any()


def test_measure_exactly_takes_the_first_cells_in_the_query_s_order_up_to_the_cap(monkeypatch):
    monkeypatch.setattr(vq, "MEASURE_MAX", 2)
    tables, calls, _ = _measuring(FakeViking())
    query = {"sort": [{"column": "Annotations", "desc": True}]}
    found, _ = tables.query(["RC1"], query)
    _, _, run = tables.measure(["RC1"], query)
    assert sorted(calls) == sorted(found.rows["ID"].head(2).tolist()) and run["left"] == len(found.rows) - 2
    assert vq.measure_estimate(10, (1.0, 4.0), 2) == (5.0, 20.0)
    assert tables.seconds_per_cell() == vq.MEASURE_SECONDS, "fewer than ten timed: the library's"


def test_a_measure_job_answers_with_the_measured_columns(client, monkeypatch):
    svc = client.app.state.service
    tables, _, _ = _measuring(FakeViking())
    monkeypatch.setattr(svc, "volume_tables", tables)
    _, before = _done(client, client.post("/api/volume-query-job", json={"sources": ["RC1"]}))
    assert before["measure"]["to_measure"] == 6 and before["measure"]["cap"] == vq.MEASURE_MAX
    assert before["measure"]["measured"] == 0 and before["measure_run"] is None
    assert before["measure"]["estimate_s"] == [3, 12]
    _, after = _done(client, client.post("/api/volume-query-job", json={"sources": ["RC1"], "measure": True}))
    assert after["measure_run"]["measured"] == 6 and after["measure"]["to_measure"] == 0
    rows = [dict(zip(after["keys"], r, strict=True)) for r in after["rows"]]
    assert all(r["Measured"] for r in rows) and {r["ExactScore_pct"] for r in rows} == {10.0 * r["ID"] for r in rows}
    assert "Exact score" in after["exact_score_text"]


# -- Near cell (Advanced Find, 2.190.0) ------------------------------------------------------
# The small volume's somata (µm, stored positions): c1 at (10.88, 10.88) on section 20 (1.4 µm),
# c6 at (2.6112, 17.8432) on 50 (3.5 µm), c7 at (13.056, 13.056) on 80 (5.6 µm); c2, c3 and c4 have none.

def test_a_point_s_distance_to_a_convex_field_negative_inside():
    square = np.array([[0, 0], [10, 0], [10, 10], [0, 10]], dtype=float)
    pts = np.array([[5, 5], [12, 5], [5, -3], [13, 14], [np.nan, 1]])
    for hull in (square, square[::-1]):   # either way round
        gap = vq.field_gap(pts, hull)
        assert gap[:4] == pytest.approx([-5.0, 2.0, 3.0, 5.0]) and math.isnan(gap[4])
    assert np.isnan(vq.field_gap(pts, square[:2])).all(), "no field under three corners"


def test_synapses_with_the_reference_cell_by_direction_without_glial_contacts():
    links = vq.synapses_with(FakeViking().partners, 1)
    assert links[3] == {"WithRef": 2, "FromRef": 2, "ToRef": 0, "GapWithRef": 0}
    assert links[6] == {"WithRef": 1, "FromRef": 0, "ToRef": 0, "GapWithRef": 1}
    assert 7 not in links, "a glial contact is no synapse (2.163.0)"
    back = vq.synapses_with(FakeViking().partners, 3)
    assert back[1] == {"WithRef": 2, "FromRef": 0, "ToRef": 2, "GapWithRef": 0}


def _near_ref(field=None, ref=1):
    survey = _survey()
    somata = vq.somata_of(survey)
    sx, sy, sz = (v / 1000.0 for v in SCALE)
    placed = pd.DataFrame({"ID": somata["ID"], "X_um": somata["VolumeX"] * sx, "Y_um": somata["VolumeY"] * sy,
                           "Z_um": somata["Z"] * sz})
    return vq.NearRef(source="RC1", id=ref, somata=placed, field_xy=field, partners=survey.partners)


def test_somata_are_each_cell_s_widest_annotation_5_um_across():
    somata = vq.somata_of(_survey())
    assert sorted(somata["ID"]) == [1, 6, 7]
    assert somata.set_index("ID").loc[1, "Z"] == 20, "the widest of c1's two"


def test_near_columns_soma_to_soma_across_the_retina_and_in_3d(table):
    t = vq.with_near(table, _near_ref())
    r7, r6 = _row(t, 7), _row(t, 6)
    assert r7["DistanceXY_um"] == pytest.approx(math.hypot(2.176, 2.176), abs=1e-3)
    assert r7["Distance3D_um"] == pytest.approx(math.sqrt(2 * 2.176 ** 2 + 4.2 ** 2), abs=1e-3)
    assert r7["Distance_um"] == r7["DistanceXY_um"] and (r7["NearRank"], r6["NearRank"]) == (1, 2)
    assert r6["DistanceXY_um"] == pytest.approx(math.hypot(8.2688, 6.9632), abs=1e-3)
    assert r7["DepthFromRef_pct"] == pytest.approx(210.0) and r6["DepthFromRef_pct"] == pytest.approx(105.0)
    assert math.isnan(_row(t, 2)["Distance_um"]) and math.isnan(_row(t, 2)["NearRank"]), "no soma, no distance"
    assert math.isnan(_row(t, 1)["NearRank"]), "the reference is not ranked against itself"
    assert _row(t, 3)["FromRef"] == 2 and _row(t, 6)["GapWithRef"] == 1
    assert _row(t, 7)["InField"] is None and math.isnan(r7["FieldGap_um"]), "no field asked: blank, not no"
    t3 = vq.with_near(table, _near_ref(), in_3d=True)
    assert _row(t3, 7)["Distance_um"] == _row(t3, 7)["Distance3D_um"]
    with pytest.raises(vq.QueryError, match="not a structure"):
        vq.with_near(table, _near_ref(ref=99))


def test_near_columns_inside_the_reference_cell_s_field(table):
    field = np.array([[9.0, 9.0], [14.0, 9.0], [14.0, 14.0], [9.0, 14.0]])   # around c1's and c7's somata
    t = vq.with_near(table, _near_ref(field))
    assert _row(t, 7)["InField"] is True and _row(t, 7)["FieldGap_um"] == pytest.approx(-0.944, abs=1e-3)
    assert _row(t, 6)["InField"] is False and _row(t, 6)["FieldGap_um"] > 0
    assert _row(t, 2)["InField"] is None, "no soma: not placed"


def _order(result) -> list[int]:
    return [int(i) for i in result.rows["ID"]]


def test_a_near_query_searches_the_reference_cell_s_volume_nearest_first(table):
    field = np.array([[9.0, 9.0], [14.0, 9.0], [14.0, 14.0], [9.0, 14.0]])
    t = vq.with_near(table, _near_ref(field))
    other = table.assign(Volume="RC2", Source="RC2")
    every = vq.run_query([t, other], {"near": {"source": "RC1", "id": 1}})
    assert _order(every) == [7, 6, 2, 3, 4] and every.total == 5, "RC1 only, the reference left out, nearest first"
    within = vq.run_query([t], {"near": {"source": "RC1", "id": 1, "within_um": 5}})
    assert _order(within) == [7]
    inside = vq.run_query([t], {"near": {"source": "RC1", "id": 1, "soma": False, "field": True}})
    assert _order(inside) == [7]
    grown = vq.run_query([t], {"near": {"source": "RC1", "id": 1, "soma": False, "field": True, "field_margin_um": 9}})
    assert _order(grown) == [7, 6]
    both = vq.run_query([t], {"near": {"source": "RC1", "id": 1, "within_um": 12, "field": True},
                              "ranges": {"WithRef": [1, None]}})
    assert _order(both) == [], "c6 is near but outside the field; c7 has no synapse with c1"
    by_score = vq.run_query([t], {"near": {"source": "RC1", "id": 1}, "sort": [{"column": "Annotations", "desc": True}]})
    assert _order(by_score)[0] == 7
    plain = vq.run_query([table], {"ranges": {"Distance_um": [None, 10]}})
    assert plain.matched == 0, "no reference: no distance"


@pytest.mark.parametrize(("near", "words"), [
    ("c1", "an object"),
    ({"id": 1}, "volume"),
    ({"source": "RC1", "id": "x"}, "Structure ID"),
    ({"source": "RC1", "id": 1, "in": "z"}, "xy"),
    ({"source": "RC1", "id": 1, "within_um": -1}, "0 or more"),
    ({"source": "RC1", "id": 1, "within_um": "far"}, "number"),
    ({"source": "RC1", "id": 1, "near": 2}, "unknown"),
])
def test_a_near_that_cannot_run_is_refused(near, words):
    with pytest.raises(vq.QueryError, match=words):
        vq.check_query({"near": near})


def _near_tables(fake, field=None):
    asked = []

    def field_of(volume, structure_id):
        asked.append(structure_id)
        return field

    tables = VolumeTables(lambda source: fake, lambda volume: FakeBoundaries(), field_of=field_of)
    return tables, asked


def test_the_service_places_the_somata_and_keeps_the_reference_cell_s_field():
    fake = FakeViking()
    field = np.array([[9.0, 9.0], [14.0, 9.0], [14.0, 14.0], [9.0, 14.0]])
    tables, asked = _near_tables(fake, field)
    near = {"source": "RC1", "id": 1, "within_um": 5, "field": True}
    result, abouts = tables.query(["RC1", "RC2"], {"near": near})
    assert _ids(result) == [7] and [a["source"] for a in abouts] == ["RC1"], "the reference's volume only"
    assert abouts[0]["near"] == {"id": 1, "frame": "at Viking's stored positions", "has_soma": True, "has_field": True,
                                 "no_soma": 3}
    tables.query(["RC1"], {"near": near})
    assert asked == [1], "the field kept while the cell is unchanged"
    fake.fresh[1] = (NOW, 101)
    fake.print["locations"] += 1
    tables.query(["RC1"], {"near": near})
    assert asked == [1, 1], "and loaded again once it changes"
    with pytest.raises(vq.QueryError, match="has no soma"):
        tables.query(["RC1"], {"near": {"source": "RC1", "id": 2, "within_um": 5}})
    no_field, _ = _near_tables(fake, None)
    with pytest.raises(vq.QueryError, match="no field"):
        no_field.query(["RC1"], {"near": {"source": "RC1", "id": 3, "soma": False, "field": True}})


def test_a_near_job_answers_and_offers_json_and_ids(client, monkeypatch):
    svc = client.app.state.service
    tables, _ = _near_tables(FakeViking())
    monkeypatch.setattr(svc, "volume_tables", tables)
    job_id, result = _done(client, client.post("/api/volume-query-job", json={
        "sources": ["RC2"], "query": {"near": {"source": "RC1", "id": 1, "within_um": 12}}}))
    rows = [dict(zip(result["keys"], r, strict=True)) for r in result["rows"]]
    assert [(r["ID"], r["NearRank"]) for r in rows] == [(7, 1), (6, 2)] and result["volumes"][0]["near"]["id"] == 1
    got = client.get(f"/api/volume-query-files/{job_id}/json")
    assert got.status_code == 200 and 'advanced-find-RC1-near-c1.json' in got.headers["content-disposition"]
    body = got.json()
    assert [c["ID"] for c in body["cells"]] == [7, 6] and body["cells"][0]["Volume"] == "RC1"
    ids = client.get(f"/api/volume-query-files/{job_id}/ids.txt").text
    assert ids == "# RC1\n7\n6\n", "each ID under its volume"
    xlsx = client.get(f"/api/volume-query-files/{job_id}/xlsx")
    about = pd.read_excel(io.BytesIO(xlsx.content), sheet_name="About")
    assert about["Value"].astype(str).str.contains("c1 of RC1").any()

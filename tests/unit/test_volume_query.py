"""Settings → Volume Query (2.183.0): every cell of a volume as a row of measures from Viking's
whole-volume groupings, a query over them, the service's kept and updated tables, and the
routes.  A small volume of seven structures stands in for Viking."""

from __future__ import annotations

import copy
import io
import json
import math
import time
from datetime import UTC, datetime, timedelta

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from sbfsem.analysis import volume_query as vq
from sbfsem.service.volume_query import VolumeQueryAnswer, VolumeTables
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

    #: Single annotations, as ``fetch_locations`` and ``locations_in_boxes`` answer them.
    annotations = [
        {"ID": 1001, "ParentID": 1, "X": 5000, "Y": 5000, "VolumeX": 5000, "VolumeY": 5000, "Z": 20, "Radius": PX,
         "TypeCode": 1},
        {"ID": 1002, "ParentID": 1, "X": 5000, "Y": 5000 + 20 * PX, "VolumeX": 5000, "VolumeY": 5000 + 20 * PX, "Z": 30,
         "Radius": 0.2 * PX, "TypeCode": 1},
        {"ID": 7001, "ParentID": 7, "X": 5000 + 4 * PX, "Y": 5000, "VolumeX": 5000 + 4 * PX, "VolumeY": 5000, "Z": 20,
         "Radius": 0.5 * PX, "TypeCode": 1},          # 4 µm from c1's 1 µm disc, itself 0.5: 2.5 µm
        {"ID": 3001, "ParentID": 3, "X": 5000 + 3 * PX, "Y": 5000 + 20 * PX, "VolumeX": 5000 + 3 * PX,
         "VolumeY": 5000 + 20 * PX, "Z": 30,
         "Radius": 0.2 * PX, "TypeCode": 1},          # 3 µm from c1's 0.2 µm disc: 2.6 µm
        {"ID": 5001, "ParentID": 5, "X": 5000 + 12 * PX, "Y": 5000, "VolumeX": 5000 + 12 * PX, "VolumeY": 5000, "Z": 20,
         "Radius": 9 * PX, "TypeCode": 1},            # a wide vessel disc 12 µm off: 2 µm
        {"ID": 6001, "ParentID": 6, "X": 1200, "Y": 8200, "VolumeX": 1200, "VolumeY": 8200, "Z": 50, "Radius": SOMA_R,
         "TypeCode": 1},                              # far
        {"ID": 10101, "ParentID": 101, "X": 5000, "Y": 5000, "VolumeX": 5000, "VolumeY": 5000, "Z": 20,
         "Radius": 0.1 * PX, "TypeCode": 1},          # a synapse of c1's own: no cell
    ]

    def fetch_locations(self, structure_id):
        self._note("fetch_locations", [structure_id])
        return [dict(r) for r in self.annotations if r["ParentID"] == structure_id]

    def locations_in_boxes(self, boxes, *, min_radius=None, max_rows=None):
        from sbfsem.io.odata import TooManyRows

        self._note("boxes")
        boxes = list(boxes)
        rows = [dict(r) for r in self.annotations
                if (min_radius is None or r["Radius"] >= min_radius)
                and any(x0 <= r["VolumeX"] <= x1 and y0 <= r["VolumeY"] <= y1 and z0 <= r["Z"] <= z1
                        for x0, x1, y0, y1, z0, z1 in boxes)]
        if max_rows is not None and len(rows) > max_rows:
            raise TooManyRows(len(rows), max_rows)
        return rows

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
    measured |= set(vq.CONFIDENCE_KEYS)                                    # ... and with_confidence
    missing = ({c.key for c in vq.COLUMNS} - set(table.columns) - {"Edge", "Region"} - measured
               - set(vq.SEGMENTATION_ONLY))                                     # a webKnossos volume's alone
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


def test_mostly_complete_cells_keep_a_soma_a_high_score_and_few_pieces_most_likely_first(table, monkeypatch):
    """Advanced Find's Mostly complete cells on a Viking volume: the quick score as Likely complete, kept
    at 80 or more with a soma, at most two pieces and enough annotations to be traced at all."""
    assert set(table["RankedBy"]) == {vq.RANKED_BY_VIKING}
    assert (table["Likely_pct"] == table["Score"]).all()
    monkeypatch.setattr(vq, "COMPLETE_MIN_ANNOTATIONS", 10**6)
    assert vq.run_query([table], {"complete": True}).matched == 0, "too few annotations to be traced at all"
    monkeypatch.setattr(vq, "COMPLETE_MIN_ANNOTATIONS", 1)
    found = vq.run_query([table], {"complete": True})
    keep = table[(table["TypeID"] == 1) & table["HasSoma"].fillna(False).astype(bool) & (table["Score"] >= 80)
                 & (table["Pieces"] <= 2)]
    assert _ids(found) == sorted(keep["ID"]) and found.matched > 0
    assert list(found.rows["Likely_pct"]) == sorted(found.rows["Likely_pct"], reverse=True)
    # A row of a table built before Likely complete takes its score.
    old = table.drop(columns=["Likely_pct"])
    assert _ids(vq.run_query([old], {"complete": True})) == _ids(found)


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


def test_a_webknossos_volume_is_refused_where_no_segmentation_is_read(monkeypatch):
    import sbfsem.service.volume_query as svq
    from sbfsem.core.external import ExternalVolume

    outside = object.__new__(ExternalVolume)
    object.__setattr__(outside, "display_name", "wk")
    object.__setattr__(outside, "kind", "webknossos")
    monkeypatch.setattr(svq.Volumes, "from_str", staticmethod(lambda source: outside))
    with pytest.raises(ValueError, match="Viking's annotations"):
        _tables(FakeViking()).volume("wk")
    assert VolumeTables(lambda s: None, lambda v: None, segmentation=StandInSegmentation()).volume("wk") is outside
    object.__setattr__(outside, "kind", "cave")
    with pytest.raises(ValueError, match="not this source"):
        VolumeTables(lambda s: None, lambda v: None, segmentation=StandInSegmentation()).volume("wk")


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
    assert [c["key"] for c in answer["columns"]] == [c.key for c in vq.COLUMNS if c.key not in vq.SEGMENTATION_ONLY]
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


# -- Closest approach (Advanced Find stage 2, 2.191.0) ----------------------------------------

def _discs(rows, parents=False):
    frame = pd.DataFrame(rows, columns=["ID", "X_um", "Y_um", "Z_um", "R_um"] + (["ParentID"] if parents else []))
    return frame


def test_the_gap_between_two_cells_is_edge_to_edge_each_annotation_a_disc_in_its_section():
    ref = _discs([(101, 0.0, 0.0, 0.0, 1.0), (102, 50.0, 0.0, 0.0, 0.3)])
    others = _discs([(201, 10.0, 0.0, 0.0, 2.0, 2),      # 10 apart, radii 1 and 2: 7
                     (202, 0.0, 0.0, 0.7, 0.2, 3),       # over c101, 0.7 µm deeper
                     (203, 0.0, 30.0, 0.0, 0.5, 4),      # beyond any reach asked
                     (204, 53.0, 0.0, 4.0, 0.2, 5),      # 3 from c102 across, 4 deeper: 2.5 and 5 in 3-D
                     (205, 8.5, 0.0, 0.0, 1.0, 2)],      # c2's nearer annotation: 8.5 − 1 − 1 = 6.5
                    parents=True)
    xy = vq.closest_approach(ref, others, 10)
    assert xy.set_index("ID")["Closest_um"].to_dict() == {3: 0.0, 5: 2.5, 2: 6.5}
    two = xy.set_index("ID").loc[2]
    assert (two["ClosestLocation"], two["ClosestRefLocation"]) == (205, 101)
    assert list(xy["ID"]) == [3, 5, 2], "nearest first"
    d3 = vq.closest_approach(ref, others, 10, in_3d=True).set_index("ID")["Closest_um"].to_dict()
    assert d3 == {3: 0.7, 5: 4.717, 2: 6.5}
    assert vq.closest_approach(ref, others, 5, in_3d=True)["ID"].tolist() == [3, 5]
    assert vq.closest_approach(ref, others.iloc[:0], 10).empty and vq.closest_approach(ref, others, -1).empty


def test_closest_approach_is_exact_against_every_pair():
    rng = np.random.default_rng(3)
    n, m = 300, 3000
    ref = _discs({"ID": np.arange(n), "X_um": rng.uniform(0, 80, n), "Y_um": rng.uniform(0, 80, n),
                  "Z_um": rng.uniform(0, 20, n), "R_um": rng.choice([0.2, 0.6, 1.5, 6.0], n, p=[.6, .25, .14, .01])})
    others = _discs({"ID": np.arange(m) + 10_000, "X_um": rng.uniform(-20, 100, m), "Y_um": rng.uniform(-20, 100, m),
                     "Z_um": rng.uniform(-10, 30, m), "R_um": rng.choice([0.2, 0.6, 3.0, 8.0], m, p=[.6, .3, .08, .02]),
                     "ParentID": rng.integers(1, 120, m)}, parents=True)
    for in_3d in (False, True):
        got = vq.closest_approach(ref, others, 6, in_3d=in_3d).set_index("ID")["Closest_um"]
        d = others[["X_um", "Y_um", "Z_um"]].to_numpy()[:, None] - ref[["X_um", "Y_um", "Z_um"]].to_numpy()[None]
        edge = np.maximum(np.hypot(d[..., 0], d[..., 1]) - others["R_um"].to_numpy()[:, None]
                          - ref["R_um"].to_numpy()[None], 0)
        gap = (np.hypot(edge, d[..., 2]) if in_3d else edge).min(axis=1)
        want = pd.Series(gap).groupby(others["ParentID"].to_numpy()).min()
        want = want[want <= 6].round(3)
        pd.testing.assert_series_equal(got.sort_index(), want.sort_index(), check_names=False, atol=1e-3)


@pytest.mark.parametrize("in_3d", [False, True])
def test_the_tiles_asked_hold_every_annotation_that_could_come_within_reach(in_3d):
    rng = np.random.default_rng(5)
    n, m, reach, z_um = 80, 4000, 7.0, 0.07
    xy = rng.uniform(0, 100, (n, 2))
    z = rng.integers(100, 400, n)
    r = rng.choice([0.2, 0.8, 4.0], n, p=[.7, .25, .05])
    boxes, wide = vq.reach_boxes(xy, z, r, reach, in_3d=in_3d, z_um=z_um)
    o_xy = rng.uniform(-30, 130, (m, 2))
    o_z = rng.integers(0, 500, m)
    o_r = rng.choice([0.2, 1.0, 2.0, 3.0, 9.0], m, p=[.5, .25, .15, .07, .03])
    d = o_xy[:, None] - xy[None]
    edge = np.maximum(np.hypot(d[..., 0], d[..., 1]) - o_r[:, None] - r[None], 0)
    gap = np.hypot(edge, (o_z[:, None] - z[None]) * z_um) if in_3d else edge
    near = np.flatnonzero(gap.min(axis=1) <= reach)
    assert len(near) > 50

    def inside(box, k):
        x0, x1, y0, y1, z0, z1 = box
        return x0 <= o_xy[k, 0] <= x1 and y0 <= o_xy[k, 1] <= y1 and z0 <= o_z[k] <= z1

    for k in near:
        held = inside(wide, k) if o_r[k] >= vq.CLOSEST_WIDE_UM else any(inside(b, k) for b in boxes)
        assert held, (k, o_xy[k], o_z[k], o_r[k])
    area = sum((b[1] - b[0]) * (b[3] - b[2]) for b in boxes)
    assert area < (wide[1] - wide[0]) * (wide[3] - wide[2]), "the tiles ask less than the whole box"
    assert vq.reach_boxes(np.zeros((0, 2)), [], [], 5, in_3d=in_3d, z_um=z_um)[0] == []


@pytest.mark.parametrize(("near", "words"), [
    ({"source": "RC1", "id": 1, "closest": True}, "closest_um"),
    ({"source": "RC1", "id": 1, "closest": True, "closest_um": 500}, "0 to 100"),
    ({"source": "RC1", "id": 1, "closest": True, "closest_um": "near"}, "number"),
])
def test_a_closest_approach_that_cannot_run_is_refused(near, words):
    with pytest.raises(vq.QueryError, match=words):
        vq.check_query({"near": near})


def test_closest_approach_columns_their_filter_and_order(table):
    found = pd.DataFrame({"ID": [3, 2, 1], "Closest_um": [0.0, 4.25, 9.0], "ClosestLocation": [31, 21, 11],
                          "ClosestRefLocation": [12, 13, 14]})
    ref = _near_ref()
    ref.closest = found
    t = vq.with_near(table, ref)
    assert _row(t, 2)["Closest_um"] == 4.25 and _row(t, 2)["ClosestLocation"] == 21 and _row(t, 3)["ClosestRank"] == 1
    assert math.isnan(_row(t, 1)["Closest_um"]), "the reference is not near itself"
    assert math.isnan(_row(t, 7)["Closest_um"]), "not within reach: blank"
    near = {"source": "RC1", "id": 1, "closest": True, "closest_um": 5}
    assert _order(vq.run_query([t], {"near": near})) == [3, 2], "c2 and c3 have no soma, and come close"
    both = vq.run_query([t], {"near": {**near, "within_um": 100}})
    assert _order(both) == [], "every meaning asked must hold: no soma, no soma distance"
    assert math.isnan(_row(vq.with_near(table, _near_ref()), 3)["Closest_um"]), "not asked: blank"


def test_the_service_asks_viking_around_the_reference_and_keeps_the_answer():
    fake = FakeViking()
    tables, _ = _near_tables(fake)
    near = {"source": "RC1", "id": 1, "soma": False, "closest": True, "closest_um": 3}
    result, abouts = tables.query(["RC1"], {"near": near, "types": []})
    assert _order(result) == [5, 7, 3], "the wide vessel disc, then c7 and c3; c6 too far; c1's synapse no cell"
    rows = result.rows.set_index("ID")
    assert (rows.loc[5, "Closest_um"], rows.loc[5, "ClosestRefLocation"]) == (2.0, 1001) and rows.loc[7, "Closest_um"] == 2.5 and rows.loc[3, "Closest_um"] == 2.6
    assert (rows.loc[7, "ClosestLocation"], rows.loc[7, "ClosestRefLocation"]) == (7001, 1001)
    assert _order(tables.query(["RC1"], {"near": near})[0]) == [7, 3], "cells only by default"
    asked = [a for a, _ in fake.asked if a in ("fetch_locations", "boxes")]
    assert asked == ["fetch_locations", "boxes", "boxes"], "asked once, kept for the second query"
    fake.print["locations"] += 1      # someone traces near it: the volume's fingerprint moves
    fake.asked.clear()
    tables.query(["RC1"], {"near": near})
    assert ("fetch_locations", [1]) in fake.asked, "asked again"
    in3d, _ = tables.query(["RC1"], {"near": {**near, "in": "3d", "closest_um": 1}})
    assert _order(in3d) == []
    with pytest.raises(vq.QueryError, match="no annotations"):
        tables.query(["RC1"], {"near": {**near, "id": 4}})


def test_a_closest_approach_job_says_what_it_asked_in_its_answer_and_files(client, monkeypatch):
    svc = client.app.state.service
    tables, _ = _near_tables(FakeViking())
    monkeypatch.setattr(svc, "volume_tables", tables)
    job_id, result = _done(client, client.post("/api/volume-query-job", json={
        "sources": ["RC1"], "query": {"near": {"source": "RC1", "id": 1, "soma": False, "closest": True, "closest_um": 3}}}))
    rows = [dict(zip(result["keys"], r, strict=True)) for r in result["rows"]]
    assert [(r["ID"], r["Closest_um"], r["ClosestLocation"]) for r in rows] == [(7, 2.5, 7001), (3, 2.6, 3001)]
    said = result["volumes"][0]["near"]["closest"]
    assert (said["structures"], said["within_um"], said["in_3d"], said["kept"]) == (3, 3.0, False, False)
    about = pd.read_excel(io.BytesIO(client.get(f"/api/volume-query-files/{job_id}/xlsx").content), sheet_name="About")
    assert about["Value"].astype(str).str.contains("within 3 µm of c1's").any()


def test_one_soma_threshold_for_every_card():
    """Completeness, Synapse density, Mosaic and Advanced Find place a cell by its soma under one
    rule (2.191.0; each kept its own copy of 5 µm before): defined once, in analysis/soma.py."""
    from pathlib import Path

    from sbfsem.analysis import completeness, density, mosaic, soma

    assert completeness.MIN_SOMA_UM is density.MIN_SOMA_UM is mosaic.MIN_SOMA_UM is vq.MIN_SOMA_UM is soma.MIN_SOMA_UM
    src = Path(soma.__file__).parents[2]
    defined = [p.relative_to(src).as_posix() for p in src.rglob("*.py")
               if any(line.startswith("MIN_SOMA_UM =") for line in p.read_text(encoding="utf-8").splitlines())]
    assert defined == ["sbfsem/analysis/soma.py"]


def test_viking_is_asked_three_boxes_a_query_each_annotation_once_and_fewer_on_refusal(monkeypatch):
    from sbfsem.io.odata import ODataClient, ODataError, TooManyRows

    monkeypatch.setattr(ODataClient, "base_url", property(lambda self: "https://viking/OData/"))
    client = object.__new__(ODataClient)
    asked = []

    def collection(url, **_):
        n = url.count("VolumeX ge")
        asked.append(n)
        if n > limit[0]:
            raise ODataError("too many nodes", status=400)
        return [{"ID": 1, "ParentID": 7}, {"ID": 2 + len(asked), "ParentID": 8}]

    monkeypatch.setattr(client, "get_collection", collection, raising=False)
    limit = [3]
    boxes = [(0, 1, 0, 1, 0, 1)] * 7
    rows = client.locations_in_boxes(boxes, min_radius=5)
    assert asked == [3, 3, 1] and sorted(r["ID"] for r in rows) == [1, 3, 4, 5], "each annotation once"
    asked.clear()
    limit[0] = 1     # a stricter Viking: halved until it answers
    client.locations_in_boxes(boxes[:3])
    assert asked == [3, 1, 2, 1, 1]
    limit[0] = 0
    with pytest.raises(ODataError):
        client.locations_in_boxes(boxes[:1])
    limit[0] = 3
    asked.clear()
    with pytest.raises(TooManyRows) as many:
        client.locations_in_boxes(boxes, max_rows=2)
    assert (many.value.count, many.value.limit) == (3, 2) and asked == [3, 3], "stops after the query that went past it"


def test_a_closest_approach_too_big_to_hold_is_refused_in_words(monkeypatch):
    from sbfsem.service import volume_query as svq

    viking = FakeViking()
    tables, _ = _near_tables(viking)
    monkeypatch.setattr(svq, "CLOSEST_MAX_ANNOTATIONS", 2)
    with pytest.raises(vq.QueryError, match=r"c1 has more than 2 annotations of other cells within 30 µm across "
                                            r"the retina, .*: measure in 3-D, or ask a smaller distance"):
        tables.query(["RC1"], {"near": {"source": "RC1", "id": 1, "soma": False, "closest": True, "closest_um": 30}})


# -- a webKnossos volume (2.206.0) -------------------------------------------------------------

def _outlines():
    """Cell 81 traced: a 6 µm square soma on sections 10 and 11 and a 1 µm square below it on 12,
    all linked, and a piece apart on section 30 (2 µm square at x 50).  5 × 5 × 50 nm voxels."""
    import shapely

    from sbfsem.sources.outlines import OutlineSet

    sections = {10: [shapely.box(10, 20, 16, 26)], 11: [shapely.box(10, 20, 16, 26)], 12: [shapely.box(12, 22, 13, 23)],
                30: [shapely.box(50, 20, 52, 22)]}
    return OutlineSet.from_sections(sections, (1, 1, 1), (5.0, 5.0, 50.0))


class StandInSegmentation:
    """:class:`~sbfsem.service.volume_query.SegmentationSource` for tests: cell 81 traced, segments
    500 and 501 in the segmentation (500 at the volume's edge), and a record of the boxes asked."""

    def __init__(self):
        self.asked: list[list[int]] = []
        self.known = {500: (0.0, 4000.0, 100.0, 400.0, 4400.0, 120.0), 501: (5000.0, 5000.0, 50.0, 5200.0, 5400.0, 60.0)}

    def traced(self, volume):
        return {81: vq.outline_summary(_outlines())}

    def boxes(self, volume, ids):
        self.asked.append(list(ids))
        return {i: self.known.get(i) for i in ids}

    def frame(self, volume):
        return (5.0, 5.0, 50.0), {"x0": 0.0, "y0": 0.0, "z0": 0.0, "x1": 20000.0, "y1": 20000.0, "z1": 200.0}, "Agglomerate"

    near_asked: list = []

    def near_blocks(self, volume, ref_id, reach_um):
        return 400

    def near(self, volume, ref_id, reach_um):
        """Around cell 81: 500 touching it, 501 at 1.5 µm with little of it near, 777 at 3 µm."""
        self.near_asked = [*self.near_asked, (ref_id, reach_um)]
        found = pd.DataFrame({"ID": [500, 501, 777], "Closest_um": [0.0, 1.5, 3.0], "NearVolume_um3": [12.0, 0.1, 4.0]})
        found = found[found["Closest_um"] <= reach_um].reset_index(drop=True)
        return found, {"ref_blocks": 4, "blocks": 60, "read_blocks": 60, "ref_voxels": 999, "segments": len(found),
                       "voxel_nm": [80.0, 80.0, 100.0], "seconds": 1.0, "mag": [16, 16, 2]}


@pytest.fixture
def wk_volume():
    from sbfsem.core import external
    from sbfsem.core.external import ExternalVolume

    external.clear()
    volume = external.register(ExternalVolume(name="WkRetina", kind="webknossos", display_name="Retina (webKnossos)",
                                              url="https://wk.example", dataset="0123456789abcdef01234567",
                                              mapping="agglomerate_view_70"))
    yield volume
    external.clear()


def test_a_traced_cell_s_outlines_give_its_shape_soma_pieces_and_volume():
    got = vq.outline_summary(_outlines())
    assert got["Traced"] and (got["Annotations"], got["Polygons"], got["Discs"]) == (4, 4, 0)
    assert (got["Sections"], got["ZFirst"], got["ZLast"], got["Pieces"]) == (4, 10.0, 30.0, 2)
    assert (got["X0_um"], got["X1_um"], got["Y0_um"], got["Y1_um"]) == (10.0, 52.0, 20.0, 26.0)
    assert got["Soma_um"] == pytest.approx(2 * math.sqrt(36 / math.pi))   # the widest outline as a disc
    assert got["_SomaXYZ"] == pytest.approx((13.0, 23.0, 0.5))
    assert got["CellVolume_um3"] == pytest.approx((36 + 36 + 1 + 4) * 0.05)


def test_a_segmentation_s_table_has_every_column_and_blanks_what_it_cannot_say():
    seg = StandInSegmentation()
    _, extent, _ = seg.frame(None)
    t = vq.segmentation_table(source="WkRetina", volume_name="Retina", scale_nm=(5, 5, 50), extent=extent,
                              traced=seg.traced(None), boxes={500: seg.known[500]}, kind_label="Agglomerate")
    assert {c.key for c in vq.COLUMNS if c.group not in (vq.MEASURED_GROUP, vq.NEAR_GROUP)} <= set(t.columns)
    traced, named = _row(t, 81), _row(t, 500)
    assert traced["Traced"] and traced["HasSoma"] and traced["Type"] == "Agglomerate" and traced["TypeID"] == 1
    assert traced["Outline_pct"] == 100.0 and traced["SomaZ_um"] == pytest.approx(0.5)
    # A segment named, not traced: its box (finest voxels × 5 nm), sections, and no answer for its soma.
    assert not named["Traced"] and named["HasSoma"] is None and np.isnan(named["Annotations"])
    assert (named["X0_um"], named["X1_um"], named["Y0_um"], named["Y1_um"]) == (0.0, 2.0, 20.0, 22.0)
    assert (named["ZFirst"], named["ZLast"], named["Sections"], named["Depth_um"]) == (100.0, 119.0, 20, pytest.approx(0.95))
    assert named["EdgeGap_um"] == 0.0 and np.isnan(named["CellVolume_um3"])
    for key in ("Score", "Synapses", "Partners", "DaysSinceEdit", "SomaIPLDepth_pct"):
        assert t[key].isna().all(), key
    assert (t["Label"] == "").all() and (t["TopAnnotator"] == "").all() and t["Verified"].isna().all()
    placed = vq.place(t, 0.1).set_index("ID")   # 81 lies 0.5 µm below the first section
    assert placed.at[500, "Edge"] == "cut off" and placed.at[81, "Edge"] == "whole"


def test_what_a_segmentation_cannot_answer_is_said_not_found_silently():
    assert vq.segmentation_conflicts({"ranges": {"ClosedCurve_pct": [95, None]}}) == []
    words = vq.segmentation_conflicts({"label": {"text": "ON", "mode": "contains"}, "annotator": "ann",
                                       "ranges": {"Synapses": [1, None], "Width_um": [1, None]},
                                       "choices": {"SomaLayer": ["IPL"]}})
    assert [w.split(":")[0] for w in words] == ["Label", "Annotator", "Synapses", "Soma layer"]
    assert "no synapses" in words[2]


def test_the_service_lists_the_traced_cells_and_the_ids_named_and_keeps_their_boxes(wk_volume):
    seg = StandInSegmentation()
    tables = VolumeTables(lambda source: FakeViking(), lambda volume: FakeBoundaries(), segmentation=seg)
    result, (about,) = tables.query(["WkRetina"], {})
    assert _ids(result) == [81] and about["segmentation"]["traced"] == 1 and about["how"] == "segmentation"
    assert seg.asked == [], "an open search asks webKnossos for nothing"
    result, (about,) = tables.query(["WkRetina"], {"ids": [81, 500, 501, 999]})
    assert sorted(_ids(result)) == [81, 500, 501] and about["segmentation"]["missing"] == [999]
    assert seg.asked == [[500, 501, 999]], "a traced cell's box is never asked"
    tables.query(["WkRetina"], {"ids": [500, 999]})
    assert len(seg.asked) == 1, "the boxes are kept, a segment not in it too"
    assert list(result.rows["Source"].unique()) == ["WkRetina"] and list(result.rows["Volume"].unique()) == ["Retina (webKnossos)"]


def test_a_search_of_both_kinds_keeps_each_id_with_its_volume_and_says_what_it_left_out(wk_volume):
    tables = VolumeTables(lambda source: FakeViking(), lambda volume: FakeBoundaries(), segmentation=StandInSegmentation())
    result, abouts = tables.query(["RC1", "WkRetina"], {"ranges": {"Synapses": [0, None]}})
    assert set(result.rows["Source"]) == {"RC1"}
    assert abouts[1]["left_out"] == [f"Synapses: {vq.SEGMENTATION_UNAVAILABLE['Synapses']}"]
    both, _ = tables.query(["RC1", "WkRetina"], {"ids": [1, 81]})
    assert sorted(zip(both.rows["Source"], both.rows["ID"], strict=True)) == [("RC1", 1), ("WkRetina", 81)]
    assert list(tables.to_measure(both.rows)["Source"]) == ["RC1"], "Measure exactly measures Viking's cells only"
    files = VolumeQueryAnswer(result=result, abouts=abouts, query={}).file("xlsx")
    assert files[2] == "advanced-find-RC1-WkRetina.xlsx"


def test_a_segmentation_search_that_cannot_run_is_refused_in_words(wk_volume, monkeypatch):
    tables = VolumeTables(lambda source: FakeViking(), lambda volume: FakeBoundaries(), segmentation=StandInSegmentation())
    base = {"source": "WkRetina", "id": 81, "in": "3d", "closest": True, "closest_um": 2}
    for near, words in (({**base, "within_um": 50}, "no soma can be placed"),
                        ({**base, "field": True}, "not across its whole field"),
                        ({**base, "closest": False}, "tick Comes within"),
                        ({**base, "in": "xy"}, "in 3-D only"),
                        ({**base, "closest_um": 6}, "at most 5 µm")):
        with pytest.raises(vq.QueryError, match=words):
            tables.query(["WkRetina"], {"near": near})
    with pytest.raises(vq.QueryError, match="at most 3 IDs"):
        monkeypatch.setattr(vq, "SEGMENT_IDS_MAX", 3)
        tables.query(["WkRetina"], {"ids": [1, 2, 3, 4]})


def test_webknossos_is_asked_for_segment_boxes_a_hundred_at_a_time_in_the_finest_voxels(monkeypatch):
    import httpx

    from sbfsem.core.external import ExternalVolume
    from sbfsem.sources import webknossos as wk

    seen: list[dict] = []
    document = {"dataStore": {"url": "https://store.example"}, "dataSource": {
        "scale": {"factor": [5, 5, 50], "unit": "nanometer"},
        "dataLayers": [{"name": "segmentation", "elementClass": "uint32",
                        "boundingBox": {"topLeft": [10, 20, 3], "width": 100, "height": 200, "depth": 30},
                        "mags": [{"mag": [1, 1, 1]}, {"mag": [16, 16, 2]}, {"mag": [32, 32, 4]}]}]}}

    def handler(request):
        if request.url.path.endswith("/datasets/0123456789abcdef01234567"):
            return httpx.Response(200, json=document)
        body = json.loads(request.content)
        seen.append(body)
        return httpx.Response(200, json=[{"topLeft": [0, 0, 0], "width": 0, "height": 0, "depth": 0} if i % 2 else
                                         {"topLeft": [1, 2, 3], "width": 4, "height": 5, "depth": 6}
                                         for i in body["segmentIds"]])

    volume = ExternalVolume(name="WkRetina", kind="webknossos", display_name="Retina", url="https://wk.example",
                            dataset="0123456789abcdef01234567", mapping="agglomerate_view_70", token="t")
    client = wk.WebKnossosClient(volume, client=httpx.Client(transport=httpx.MockTransport(handler)))
    boxes = client.segment_boxes(list(range(2, 252)))
    assert [len(b["segmentIds"]) for b in seen] == [100, 100, 50]
    assert seen[0]["mag"] == [16, 16, 2] and seen[0]["mappingName"] == "agglomerate_view_70"
    assert boxes[2] == (16.0, 32.0, 6.0, 80.0, 112.0, 18.0) and boxes[3] is None
    assert client.layer_box() == {"x0": 10.0, "y0": 20.0, "z0": 3.0, "x1": 110.0, "y1": 220.0, "z1": 33.0}


def test_the_columns_route_says_nothing_of_webknossos_to_an_account_that_reads_none(client):
    # Its reader's answer (the segmentation's words, Traced and Cell volume): test_external_sources.
    answer = client.get("/api/volume-query/columns").json()
    assert "segmentation" not in answer and "webKnossos" not in json.dumps(answer)


def test_a_viking_table_and_its_files_carry_no_webknossos_column(table):
    assert not set(vq.SEGMENTATION_ONLY) & set(table.columns)
    result = vq.run_query([table], {})
    assert b"webKnossos" not in vq.to_xlsx(result) or "webKnossos" not in vq.to_csv(result.rows)


# -- a segmentation's Near a cell (James's "B", stage 2) ------------------------------------------

def test_a_segmentation_s_near_a_cell_lists_the_segments_within_reach_nearest_first(wk_volume):
    seg = StandInSegmentation()
    tables = VolumeTables(lambda source: FakeViking(), lambda volume: FakeBoundaries(), segmentation=seg)
    near = {"source": "WkRetina", "id": 81, "in": "3d", "closest": True, "closest_um": 2}
    result, (about,) = tables.query(["WkRetina"], {"near": near})
    rows = result.rows
    assert list(rows["ID"]) == [500], "501 has under 0.5 µm³ within reach; 777 is past 2 µm; the reference is no row"
    assert rows["Closest_um"].tolist() == [0.0] and rows["NearVolume_um3"].tolist() == [12.0]
    assert rows["ClosestRank"].tolist() == [1.0] and rows["Source"].tolist() == ["WkRetina"]
    assert pd.isna(rows["Sections"]).all() and seg.asked == [], "its box not asked: a large agglomerate's is slow"
    g = about["near"]["segmentation"]
    assert (g["within"], g["small"], g["cut"], g["listed"], g["kept"]) == (2, 1, 0, 1, False)
    again, (about,) = tables.query(["WkRetina"], {"near": {**near, "min_um3": 0}})
    assert list(again.rows["ID"]) == [500, 501] and about["near"]["segmentation"]["kept"]
    assert seg.near_asked == [(81, 2.0)], "the segmentation is read once for a cell and a distance"
    assert pd.isna(again.rows["Distance_um"]).all() and pd.isna(again.rows["WithRef"]).all()
    tables.query(["WkRetina"], {"ids": [500]})                          # 500's box asked for a typed ID...
    boxed, _ = tables.query(["WkRetina"], {"near": near})
    assert boxed.rows["Sections"].tolist() == [20] and seg.asked == [[500]], "...is used once known"
    files = VolumeQueryAnswer(result=again, abouts=[about], query={"near": near}).file("xlsx")
    assert files[2] == "advanced-find-WkRetina-near-c81.xlsx"


def test_a_segmentation_s_near_a_cell_finds_what_a_whole_distance_transform_finds():
    from scipy import ndimage

    from sbfsem.analysis import segment_near as sn

    rng = np.random.default_rng(7)
    shape = (5 * sn.BLOCK, 4 * sn.BLOCK, 6 * sn.BLOCK)   # x, y, z voxels: 6 x 4 x 5 blocks... as [z, y, x]
    labels = rng.integers(1, 40, size=(6 * sn.BLOCK // 8, 4 * sn.BLOCK // 8, 5 * sn.BLOCK // 8), dtype=np.uint32)
    labels = labels.repeat(8, 0).repeat(8, 1).repeat(8, 2)              # [z, y, x], pieces of 8³ voxels
    labels[labels == 7] = 0                                              # no data there
    ref = 1000
    labels[70:90, 50:70, 60:100] = ref                                   # the reference cell
    assert labels.shape == shape[::-1]
    voxel = (0.08, 0.08, 0.1)
    reach = 1.5
    present = {(x, y, z) for z in range(6) for y in range(4) for x in range(5)} - {(4, 3, 5)}   # one block missing

    def read(blocks):
        return [labels[z * 32:(z + 1) * 32, y * 32:(y + 1) * 32, x * 32:(x + 1) * 32].copy()
                if (x, y, z) in present else None for x, y, z in blocks.tolist()]

    ref_blocks = np.unique(np.argwhere(labels == ref)[:, ::-1] // sn.BLOCK, axis=0)
    got, about = sn.segment_near(ref, ref_blocks, read, voxel, reach, cache_blocks=8)
    whole = labels.copy()
    whole[160:192, 96:128, 128:160] = 0                                  # as read: the missing block empty
    dist = ndimage.distance_transform_edt(whole != ref, sampling=voxel[::-1])
    near = (dist <= reach) & (whole != 0) & (whole != ref)
    want = pd.DataFrame({"ID": whole[near].astype(np.int64), "d": dist[near]}).groupby("ID")["d"].agg(["min", "size"])
    assert sorted(got["ID"]) == sorted(want.index)
    at = got.set_index("ID")
    assert np.allclose(at.loc[want.index, "Closest_um"], np.maximum(0, want["min"] - 0.08).round(3), atol=2e-3)
    assert np.allclose(at.loc[want.index, "NearVolume_um3"], (want["size"] * 0.08 * 0.08 * 0.1).round(4))
    assert about["ref_voxels"] == int((labels == ref).sum()) and about["read_blocks"] >= about["blocks"] - 1
    assert list(got["Closest_um"]) == sorted(got["Closest_um"]), "nearest first"
    with pytest.raises(ValueError, match="no voxel of it"):
        sn.segment_near(4242, ref_blocks, read, voxel, reach)
    with pytest.raises(ValueError, match="at most 3 a search"):
        sn.segment_near(ref, ref_blocks, read, voxel, reach, max_blocks=3)


def test_a_segmentation_s_near_a_cell_keeps_the_segments_with_most_within_reach():
    from sbfsem.analysis import segment_near as sn

    found = pd.DataFrame({"ID": [1, 2, 3, 4], "Closest_um": [0.0, 0.5, 1.0, 2.0], "NearVolume_um3": [0.1, 9.0, 3.0, 5.0]})
    kept, counts = sn.keep_near(found, min_um3=0.5, max_rows=2)
    assert list(kept["ID"]) == [2, 4] and counts == {"within": 4, "small": 1, "cut": 1}
    assert list(sn.grow_blocks(5.0, (0.08, 0.08, 0.1))) == [2, 2, 2]
    assert list(sn.grow_blocks(2.56, (0.08, 0.08, 0.1))) == [1, 1, 1]


def test_a_segmentation_s_near_a_cell_is_priced_for_the_build_gate_from_its_blocks(wk_volume):
    from sbfsem.analysis import segment_near as sn

    tables = VolumeTables(lambda source: FakeViking(), lambda volume: FakeBoundaries(), segmentation=StandInSegmentation())
    near = {"source": "WkRetina", "id": 81, "in": "3d", "closest": True, "closest_um": 2}
    assert tables.near_weight_mb("WkRetina", near) == pytest.approx(1050 + 0.21 * 400)
    assert tables.near_weight_mb("WkRetina", {**near, "closest": False}) is None
    tables.query(["WkRetina"], {"near": near})
    assert tables.near_weight_mb("WkRetina", near) is None, "a kept answer reads nothing"
    assert sn.near_peak_mb(None) == sn.NEAR_PEAK_CAP_MB and sn.near_peak_mb(10**6) == sn.NEAR_PEAK_CAP_MB
    assert sn.near_blocks(np.array([[0, 0, 0]]), (0.08, 0.08, 0.1), 2.0) == 27

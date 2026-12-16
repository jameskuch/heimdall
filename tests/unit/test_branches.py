"""Branches, Sholl, the soma, primary dendrites and field shape
(sbfsem.analysis.branches), on a cell small enough to work by hand."""

from __future__ import annotations

import io
import math

import numpy as np
import pandas as pd
import pytest

from sbfsem.analysis import branches as B
from sbfsem.core.structure import Neuron

#: One micron per pixel and per section, so a node's VolumeX/VolumeY/Z are µm.
SCALE = (1000.0, 1000.0, 1000.0)

# The cell, in µm: a soma of three sections (1 the widest, 2 above, 3 below); a
# thin process straight up from 2 (4, 5); a dendrite along +X (10, 11) that
# branches at 11 into +X (12, 13 Terminal) and +Y (14, 15 OffEdge); a dendrite
# along -X (20, 21, untagged); an axon along -Y from 2 (30, 31); and a fragment
# the soma cannot reach (40, 41).
CELL = {
    1: (0, 0, 20, 5.0), 2: (0, 0, 21, 4.8), 3: (0, 0, 19, 4.5),
    4: (0, 0, 22, 1.0), 5: (0, 0, 30, 0.5),
    10: (8, 0, 20, 1.0), 11: (16, 0, 20, 0.8),
    12: (24, 0, 20, 0.5), 13: (32, 0, 20, 0.4),
    14: (16, 8, 20, 0.5), 15: (16, 16, 20, 0.4),
    20: (-10, 0, 20, 1.0), 21: (-20, 0, 20, 0.6),
    30: (0, -10, 21, 0.5), 31: (0, -30, 21, 0.4),
    40: (50, 0, 20, 0.3), 41: (56, 0, 20, 0.3),
}
LINKS = [(1, 2), (1, 3), (2, 4), (4, 5), (1, 10), (10, 11), (11, 12), (12, 13), (11, 14),
         (14, 15), (1, 20), (20, 21), (2, 30), (30, 31), (40, 41)]
TERMINAL = {13}
OFF_EDGE = {15}
# Synapse structure -> (its annotation's ID, x, y, z, Viking TypeID, tags).
SYNAPSES = {
    501: (5001, 8, 1, 20, 35, "Conventional"),
    502: (5002, 16, 8, 20, 35, "Conventional"),
    503: (5003, -10, 1, 20, 35, "Conventional"),
    504: (5004, 24, 0, 20, 73, ""),
}


def _neuron(cell=CELL, links=LINKS, synapses=SYNAPSES) -> Neuron:
    rows = [(i, 100, x, y, z, r) for i, (x, y, z, r) in cell.items()]
    rows += [(loc, sid, x, y, z, 0.2) for sid, (loc, x, y, z, *_rest) in synapses.items()]
    nodes = pd.DataFrame(rows, columns=["ID", "ParentID", "VolumeX", "VolumeY", "Z", "Radius"])
    nodes["X"] = nodes["VolumeX"]
    nodes["Y"] = nodes["VolumeY"]
    nodes["OffEdge"] = nodes["ID"].isin(OFF_EDGE)
    nodes["Terminal"] = nodes["ID"].isin(TERMINAL)
    nodes["TypeCode"] = 1
    edges = pd.DataFrame([(100, a, b) for a, b in links], columns=["ID", "A", "B"])
    syn = pd.DataFrame([
        {"ID": sid, "ParentID": 100, "TypeID": t, "Tags": tags, "Label": ""}
        for sid, (_loc, _x, _y, _z, t, tags) in synapses.items()])
    return Neuron(100, "i", nodes=nodes, edges=edges, synapses=syn, volume_scale=SCALE,
                  viking={"Label": "test GC"})


def _segment(tree, end: int) -> pd.Series:
    rows = tree.segments[tree.segments["EndLocationID"] == end]
    assert len(rows) == 1, end
    return rows.iloc[0]


# -- shapes ------------------------------------------------------------------
def test_an_ellipse_outline_gives_its_axes_and_orientation():
    t = np.linspace(0, 2 * np.pi, 720, endpoint=False)
    angle = np.radians(30)
    x, y = 4 * np.cos(t), 2 * np.sin(t)
    points = np.column_stack([x * np.cos(angle) - y * np.sin(angle) + 7,
                              x * np.sin(angle) + y * np.cos(angle) - 3])
    shape = B.ellipse_of(points)
    assert shape["major_um"] == pytest.approx(8.0, rel=1e-3)
    assert shape["minor_um"] == pytest.approx(4.0, rel=1e-3)
    assert shape["elongation"] == pytest.approx(2.0, rel=1e-3)
    assert shape["orientation_deg"] == pytest.approx(30.0, abs=0.01)
    assert shape["area_um2"] == pytest.approx(np.pi * 8, rel=1e-3)
    # Either winding.
    assert B.ellipse_of(points[::-1])["major_um"] == pytest.approx(8.0, rel=1e-3)


def test_a_circle_has_no_orientation_and_too_few_points_no_shape():
    t = np.linspace(0, 2 * np.pi, 360, endpoint=False)
    circle = B.ellipse_of(np.column_stack([3 * np.cos(t), 3 * np.sin(t)]))
    assert circle["elongation"] == pytest.approx(1.0, abs=1e-6)
    assert math.isnan(circle["orientation_deg"])
    assert math.isnan(B.ellipse_of(np.zeros((2, 2)))["major_um"])


# -- the soma ----------------------------------------------------------------
def test_the_soma_is_the_stack_around_its_largest_annotation():
    soma = B.soma_of(_neuron())
    assert soma.location_id == 1
    assert sorted(soma.location_ids) == [1, 2, 3]   # 4 is in its footprint but too thin
    assert soma.major_um == soma.minor_um == 10.0
    assert not soma.traced
    assert soma.n_sections == 3
    assert soma.height_um == pytest.approx(3.0)
    # One annotation a section: their areas times the thickness.
    assert soma.volume_um3 == pytest.approx(np.pi * (25 + 4.8 ** 2 + 4.5 ** 2))


def test_an_annotation_outside_the_soma_footprint_is_not_soma_however_wide():
    cell = dict(CELL)
    cell[3] = (6, 0, 19, 4.5)   # its center outside the largest's 5 µm
    soma = B.soma_of(_neuron(cell))
    assert sorted(soma.location_ids) == [1, 2]


# -- segments ----------------------------------------------------------------
def test_segments_run_between_the_soma_branch_points_and_tips():
    tree = B.arbor(_neuron())
    seg = tree.segments
    assert len(seg) == 6
    assert list(seg["SegmentID"]) == [1, 2, 3, 4, 5, 6]
    # Breadth first from the soma, the primaries nearest first.
    assert list(seg["EndLocationID"]) == [5, 11, 21, 31, 13, 15]
    assert list(seg["Order"]) == [1, 1, 1, 1, 2, 2]
    assert list(seg["Strahler"]) == [1, 2, 1, 1, 1, 1]
    assert list(seg["EndKind"]) == ["open", "branch", "open", "open", "Terminal", "OffEdge"]
    assert list(seg["ParentSegmentID"]) == [0, 0, 0, 0, 2, 2]
    assert set(seg.columns) == set(B.SEGMENT_COLUMNS)


def test_a_primary_dendrite_starts_where_it_leaves_the_soma_profile():
    tree = B.arbor(_neuron())
    first = _segment(tree, 11)
    # 1 -> 10 leaves the 5 µm soma at x = 5: 3 µm of it, then 8 to 11.
    assert first["Length_um"] == pytest.approx(11.0)
    assert first["Chord_um"] == pytest.approx(11.0)
    assert first["Tortuosity"] == pytest.approx(1.0)
    assert first["StartLocationID"] == 1
    assert first["MeanDiameter_um"] == pytest.approx((2.0 + 1.6) / 2)
    # A process straight up through the soma's top is not cut.
    assert _segment(tree, 5)["Length_um"] == pytest.approx(9.0)
    # The axon leaves the 4.8 µm annotation 2: 5.2 µm, then 20.
    assert _segment(tree, 31)["Length_um"] == pytest.approx(25.2)


def test_a_bent_segment_has_its_tortuosity_in_the_plane_and_in_3d():
    cell = dict(CELL)
    cell[12] = (24, 6, 20, 0.5)
    tree = B.arbor(_neuron(cell))
    seg = _segment(tree, 13)
    path = 10.0 + math.hypot(8, 6)
    assert seg["Length_um"] == pytest.approx(path)
    assert seg["Chord_um"] == pytest.approx(16.0)
    assert seg["Tortuosity"] == pytest.approx(path / 16.0)
    assert seg["Tortuosity3D"] == pytest.approx(path / 16.0)


def test_a_loop_is_broken_by_the_tree_and_its_ends_are_marked():
    tree = B.arbor(_neuron(links=[*LINKS, (13, 15)]))
    assert tree.n_loops == 1
    assert _segment(tree, 13)["EndKind"] == "loop"
    assert _segment(tree, 15)["EndKind"] == "loop"
    summary = B.branch_summary(tree)
    assert summary["n_loops"] == 1 and summary["n_loop_ends"] == 2


def test_annotations_the_soma_cannot_reach_are_listed_with_their_cable():
    tree = B.arbor(_neuron())
    assert tree.not_reached == [40, 41]
    assert tree.not_reached_um == pytest.approx(6.0)
    assert 40 not in set(tree.segments["EndLocationID"])


def test_the_axon_is_marked_and_left_out_of_the_summary():
    tree = B.arbor(_neuron(), axon=[30])
    assert tree.axon_ids == {30, 31}
    assert bool(_segment(tree, 31)["Axon"])
    assert not _segment(tree, 11)["Axon"]
    summary = B.branch_summary(tree)
    assert summary["n_segments"] == 5
    assert summary["n_primary_dendrites"] == 3
    assert summary["n_axon_segments"] == 1
    assert summary["max_branch_order"] == 2
    assert summary["max_strahler"] == 2
    assert summary["n_tips_terminal"] == 1 and summary["n_tips_off_edge"] == 1
    assert summary["n_tips_open"] == 2


def test_an_axon_start_in_the_soma_is_refused_and_an_unknown_one_reported():
    with pytest.raises(ValueError, match="in the soma"):
        B.arbor(_neuron(), axon=[2])
    tree = B.arbor(_neuron(), axon=[999])
    assert tree.axon_not_found == [999]
    assert not tree.axon_ids


def test_primary_dendrite_diameters_are_read_past_the_soma():
    tree = B.arbor(_neuron())
    prim = tree.primaries.set_index("FirstLocationID")
    assert list(tree.primaries["FirstLocationID"]) == [4, 10, 20, 30]
    # 10 is 3 µm past the soma's edge: the whole window is on its first link.
    assert prim.loc[10, "Diameter_um"] == pytest.approx(2.0)
    assert prim.loc[10, "Segments"] == 3 and prim.loc[10, "Tips"] == 2
    assert prim.loc[10, "Cable_um"] == pytest.approx(11 + 16 + 16)
    assert prim.loc[10, "MaxOrder"] == 2
    # 4 is 1 µm out: the window runs on into 4 -> 5, narrowing from 2.0.
    assert 1.95 < prim.loc[4, "Diameter_um"] <= 2.0


def test_a_process_shorter_than_the_window_is_a_stub_not_a_primary_dendrite():
    cell = {**CELL, 6: (-5.5, 3, 20, 0.3)}   # 0.8 µm past the soma's edge, then nothing
    tree = B.arbor(_neuron(cell, links=[*LINKS, (1, 6)]))
    prim = tree.primaries.set_index("FirstLocationID")
    assert bool(prim.loc[6, "Stub"]) and not prim.loc[10, "Stub"]
    summary = B.branch_summary(tree)
    assert summary["n_primary_dendrites"] == 4 and summary["n_primary_stubs"] == 1


def test_the_diameter_window_interpolates_between_annotations():
    cell = dict(CELL)
    cell[10] = (5.5, 0, 20, 1.0)   # 0.5 µm past the edge
    cell[11] = (6.5, 0, 20, 0.5)   # 1.5 µm past it
    cell[12] = (24, 0, 20, 0.5)
    tree = B.arbor(_neuron(cell))
    prim = tree.primaries.set_index("FirstLocationID")
    # From 2.0 at 0.5 µm to 1.0 at 1.5 µm, sampled evenly: the median is 1.5.
    assert prim.loc[10, "Diameter_um"] == pytest.approx(1.5, abs=1e-9)


# -- Sholl ---------------------------------------------------------------------
def test_sholl_counts_crossings_of_circles_in_the_plane():
    table = B.sholl(_neuron(), axon=[30])
    counts = dict(zip(table["Radius_um"], table["Intersections"], strict=True))
    assert counts[5.0] == 0
    assert counts[10.0] == 2 and counts[15.0] == 2 and counts[20.0] == 3
    assert counts[25.0] == 1 and counts[30.0] == 1
    assert counts[35.0] == 0 and counts[55.0] == 1   # the fragment is where it is
    summary = B.sholl_summary(table, n_primary=3)
    assert summary["peak"] == 3 and summary["critical_radius_um"] == 20.0
    assert summary["enclosing_radius_um"] == 55.0
    assert summary["ramification_index"] == pytest.approx(1.0)


def test_sholl_counts_the_axon_when_asked_and_spheres_in_3d():
    tree = B.arbor(_neuron(), axon=[30])
    with_axon = B.sholl(tree, include_axon=True).set_index("Radius_um")["Intersections"]
    assert with_axon[5.0] == 1 and with_axon[10.0] == 3 and with_axon[20.0] == 4
    plane = B.sholl(tree).set_index("Radius_um")["Intersections"]
    sphere = B.sholl(tree, mode="sphere").set_index("Radius_um")["Intersections"]
    # The process straight up crosses spheres at 5 and 10 but no circle.
    assert sphere[5.0] == plane[5.0] + 1
    assert sphere[10.0] == plane[10.0] + 1
    assert B.sholl(tree, step_um=10).attrs["step_um"] == 10.0


def test_a_link_crossing_a_circle_twice_counts_twice():
    # A chord passing the soma 10 µm out crosses the 15 µm circle twice.
    cell = {1: (0, 0, 0, 2.0), 2: (-20, 10, 0, 0.5), 3: (20, 10, 0, 0.5)}
    table = B.sholl(_neuron(cell, links=[(1, 2), (2, 3)], synapses={}), step_um=5)
    counts = table.set_index("Radius_um")["Intersections"]
    assert counts[15.0] == 1 + 2   # 1 -> 2 once, 2 -> 3 twice
    assert counts[10.0] == 1       # tangent: not a crossing


def test_sholl_rejects_a_bad_mode_or_step():
    with pytest.raises(ValueError):
        B.sholl(_neuron(), mode="cylinder")
    with pytest.raises(ValueError):
        B.sholl(_neuron(), step_um=0)


# -- fields --------------------------------------------------------------------
def test_the_field_leaves_the_axon_out_and_has_a_shape():
    neuron = _neuron()
    whole = B.field_shape(neuron)
    tree = B.arbor(neuron, axon=[30])
    without = B.field_shape(neuron, exclude=tree.axon_ids)
    assert without["n_left_out"] == 2
    assert without["area_um2"] < whole["area_um2"]
    assert without["equivalent_diameter_um"] == pytest.approx(
        2 * math.sqrt(without["area_um2"] / math.pi))
    assert without["elongation"] > 1


def test_synapse_fields_take_one_point_per_synapse():
    fields = B.synapse_fields(_neuron(), dendritic_area_um2=630.0).set_index("Field")
    assert fields.loc["Inputs", "Synapses"] == 3
    assert fields.loc["Inputs", "Area_um2"] == pytest.approx(63.0)
    assert fields.loc["Inputs", "OfDendriticField_pct"] == pytest.approx(10.0)
    assert fields.loc["Outputs", "Synapses"] == 1
    assert fields.loc["Outputs", "Area_um2"] == 0.0


# -- tables, figures, files ------------------------------------------------------
def test_by_order_groups_the_segments():
    table = B.by_order(B.arbor(_neuron(), axon=[30]).segments).set_index("Order")
    assert table.loc[1, "Segments"] == 3 and table.loc[2, "Segments"] == 2
    assert table.loc[2, "MeanLength_um"] == pytest.approx(16.0)


@pytest.mark.parametrize("kind", ["topdown", "sholl", "lengths"])
def test_every_figure_draws(kind):
    neuron = _neuron()
    tree = B.arbor(neuron, axon=[30])
    fig = B.branches_plot(tree, kind, field=B.field_shape(neuron, exclude=tree.axon_ids))
    from sbfsem.analysis.synapse_distance import figure_bytes

    assert figure_bytes(fig, "png")[:4] == b"\x89PNG"


def test_the_files_hold_every_table():
    neuron = _neuron()
    tree = B.arbor(neuron, axon=[30])
    table = B.sholl(tree)
    summary = B.branch_summary(tree, table)
    field = B.field_shape(neuron, exclude=tree.axon_ids)
    csv = B.branches_to_csv(tree.segments).decode()
    assert csv.splitlines()[0].split(",") == B.SEGMENT_COLUMNS
    book = pd.read_excel(io.BytesIO(B.branches_to_xlsx(
        tree, table, summary, field, B.synapse_fields(neuron))), sheet_name=None)
    assert list(book) == ["Summary", "Segments", "By order", "Primary dendrites", "Sholl", "Soma",
                          "Field", "Synapse fields", "About"]
    assert len(book["Segments"]) == 6

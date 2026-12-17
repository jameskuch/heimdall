"""Mosaics (sbfsem.analysis.mosaic, 2.128.0; the analysis plan's C1) and Rodieck's
edge-corrected density recovery profile (sbfsem.analysis.drp)."""
from __future__ import annotations

import io
import math

import numpy as np
import pytest
from shapely.geometry import Polygon, box

from sbfsem.analysis import drp as D
from sbfsem.analysis import mosaic as M

SQUARE = [[0, 0], [300, 0], [300, 300], [0, 300]]


def _square_field(x: float, y: float, half: float = 15.0) -> np.ndarray:
    return np.array([[x - half, y - half], [x + half, y - half], [x + half, y + half], [x - half, y + half]])


def _cells(points, *, soma_um: float = 10.0, half: float = 15.0, volume: str = "RC1"):
    return [M.MosaicCell(volume, i + 1, "GAC Aii", (float(x), float(y)), soma_um, 1000 + i, _square_field(x, y, half))
            for i, (x, y) in enumerate(points)]


def _hexagonal(spacing: float, n: int = 12) -> np.ndarray:
    return np.array([[i * spacing + (j % 2) * spacing / 2, j * spacing * math.sqrt(3) / 2]
                     for i in range(n) for j in range(n)], dtype=float)


# -- the profile ---------------------------------------------------------------
def test_the_edge_corrected_profile_stays_at_the_mean_where_the_original_sags():
    rng = np.random.default_rng(3)
    points = rng.uniform(0, 300, (400, 2))
    corrected = D.edge_corrected_drp(points, box(0, 0, 300, 300), bin_width=10.0, num_bins=12)
    mean = 400 / 300**2
    assert corrected.mean_density == pytest.approx(mean)
    # Random points: every annulus at the mean within noise, the far ones too.
    assert np.nanmean(corrected.density[6:]) == pytest.approx(mean, rel=0.08)
    plain = D.density_recovery_profile(points, bin_width=10.0, num_bins=12)
    assert plain.density[-1] < 0.8 * mean      # the original counts area outside the window
    assert corrected.packing_factor < 0.1


def test_annuli_inside_the_window_count_their_whole_area():
    points = np.array([[150.0, 150.0], [160.0, 150.0]])
    d = D.edge_corrected_drp(points, box(0, 0, 300, 300), bin_width=5.0, num_bins=4)
    full = np.pi * (d.edges[1:] ** 2 - d.edges[:-1] ** 2)
    assert d.areas == pytest.approx(2 * full)
    assert list(d.counts) == [0, 0, 2, 0]      # each counts the other at 10 µm
    near = D.edge_corrected_drp(np.array([[0.0, 0.0], [10.0, 0.0]]), box(0, 0, 300, 300),
                                bin_width=5.0, num_bins=4)
    assert near.areas[0] == pytest.approx(full[0] / 4 + full[0] / 2, rel=2e-3)   # a corner, an edge


def test_a_hexagonal_mosaic_has_a_wide_dead_zone_and_packs_tightly():
    spacing = 30.0
    points = _hexagonal(spacing)
    window = Polygon(points[[0, 11, 143, 132]]).buffer(spacing / 2, join_style="mitre")
    d = D.edge_corrected_drp(points, window, bin_width=3.0, num_bins=20)
    assert d.counts[: int(spacing // 3) - 1].sum() == 0
    assert d.maximal_radius == pytest.approx(math.sqrt(2 / (math.sqrt(3) * d.mean_density)))
    assert d.packing_factor > 0.6


def test_the_profile_refuses_what_it_cannot_measure():
    with pytest.raises(ValueError, match="two cells"):
        D.edge_corrected_drp([[0, 0]], box(0, 0, 1, 1), bin_width=1, num_bins=2)
    with pytest.raises(ValueError, match="bins"):
        D.edge_corrected_drp([[0, 0], [1, 1]], box(0, 0, 2, 2), bin_width=0, num_bins=2)


# -- the window ------------------------------------------------------------------
def test_the_somata_hull_grows_by_ripley_and_rasson():
    rng = np.random.default_rng(1)
    somata = rng.uniform(0, 100, (40, 2))
    from scipy.spatial import ConvexHull

    hull = ConvexHull(somata)
    m = len(hull.vertices)
    win = M.window_of("somata", somata)
    assert win.area == pytest.approx(hull.volume * 40 / (40 - m), rel=1e-9)
    fields = [_square_field(50, 50, 80)]
    assert M.window_of("fields", somata, fields).area == pytest.approx(160 * 160, rel=1e-9)
    assert M.window_of("polygon", somata, corners=SQUARE).area == pytest.approx(300 * 300)


@pytest.mark.parametrize(("kind", "corners", "message"), [
    ("polygon", [[0, 0], [1, 1]], "at least three"),
    ("polygon", [[0, 0], [1, 1], [float("nan"), 2]], "number"),
    ("somata", None, "no area"),
    ("eye", None, "No window"),
])
def test_a_window_that_cannot_be_used_is_refused(kind, corners, message):
    with pytest.raises(ValueError, match=message):
        M.window_of(kind, np.array([[0.0, 0.0], [1.0, 1.0], [2.0, 2.0]]), corners=corners)


# -- the mosaic -----------------------------------------------------------------
def test_a_hexagonal_mosaic_is_far_more_regular_than_random_points():
    cells = _cells(_hexagonal(30.0) + np.random.default_rng(2).normal(0, 1.0, (144, 2)))
    m = M.mosaic(cells, window="somata", samples=200, seed=4)
    s = m.summary
    assert s["cells"] == 144 and s["left_out"] == 0
    assert s["nnd_mean_um"] == pytest.approx(28.5, abs=1.5)
    assert s["nnri"] > 10 and s["vdri"] > 10
    assert s["nnri_p"] == pytest.approx(1 / 201)
    assert 1.6 < s["nnri_random_mean"] < 2.2      # Cook (1996): about 1.9 for random points
    assert s["domain_mean_um2"] == pytest.approx(30.0**2 * math.sqrt(3) / 2, rel=0.05)
    assert s["packing_factor"] > 0.5
    # Cells nearer the edge than their neighbor, and the domains the edge cuts, are left out.
    assert 0 < s["near_edge"] < 144 and s["nnd_n"] == 144 - s["near_edge"]
    assert s["domains"] + s["domains_cut"] == 144 and s["domains_cut"] > 0
    edge = m.cells[m.cells["NearEdge"]]
    assert (edge["ToEdge_um"] < edge["NearestNeighbor_um"]).all()
    assert m.cells.loc[m.cells["DomainCut"], "DomainArea_um2"].isna().all()


def test_random_points_are_seldom_called_regular():
    """Random points are as regular as the random patterns: called regular (p < 0.05)
    about one time in twenty, so of ten sets, at most two."""
    rng = np.random.default_rng(7)
    called = 0
    for k in range(10):
        m = M.mosaic(_cells(rng.uniform(0, 300, (80, 2))), window="polygon", corners=SQUARE, samples=100, seed=k)
        called += m.summary["nnri_p"] < 0.05
    assert called <= 2
    s = m.summary
    assert s["density_per_mm2"] == pytest.approx(80 / 300**2 * 1e6)
    assert 1.4 < s["nnri_random_mean"] < 2.4


def test_a_random_null_is_the_same_for_the_same_seed():
    cells = _cells(np.random.default_rng(5).uniform(0, 200, (30, 2)))
    a = M.mosaic(cells, window="somata", samples=50, seed=9)
    b = M.mosaic(cells, window="somata", samples=50, seed=9)
    assert np.array_equal(a.random_nnri, b.random_nnri, equal_nan=True)
    c = M.mosaic(cells, window="somata", samples=50, seed=10)
    assert not np.array_equal(a.random_nnri, c.random_nnri, equal_nan=True)


def test_cells_without_a_soma_here_or_outside_the_window_are_left_out_and_said_why():
    cells = _cells(_hexagonal(30.0, 6))
    cells.append(M.MosaicCell("RC1", 900, "GAC Aii", (75.0, 60.0), 2.0))          # a piece of dendrite
    cells.append(M.MosaicCell("RC1", 901, "GAC Aii", None))                       # nothing of its body
    cells.append(M.MosaicCell("RC1", 902, "GAC Aii", (1000.0, 1000.0), 9.0))      # outside the window
    m = M.mosaic(cells, window="polygon", corners=[[-20, -20], [200, -20], [200, 160], [-20, 160]], samples=20)
    why = {r["CellID"]: r["Why"] for r in m.left_out}
    assert why[900].startswith("no soma here: its largest annotation is 2.0 µm across")
    assert why[901] == "no cell-body annotation"
    assert why[902] == "its soma is outside the window"
    assert m.summary["cells"] == 36 and m.summary["left_out"] == 3
    frame = M.cells_frame(m)
    assert list(frame["LeftOut"].iloc[-3:]) == [why[900], why[901], why[902]]
    # A blank in a left-out row leaves the IDs whole: never 1000.0 in the .csv.
    lines = frame.to_csv(index=False).splitlines()
    assert lines[1].split(",")[6] == "1000" and lines[-1].split(",")[6] == ""
    assert ".0," not in ",".join(line.split(",")[8] for line in lines[1:]) + ","
    with pytest.raises(ValueError, match="at least three cells with a soma; 2 of 3"):
        M.mosaic(cells[:2] + [cells[-3]])


def test_coverage_counts_the_fields_overlap():
    # Four 30 µm squares on a 20 µm grid: each overlaps its neighbors by a third.
    points = [(0, 0), (20, 0), (0, 20), (20, 20)]
    m = M.mosaic(_cells(points, half=15.0), window="polygon", corners=[[-20, -20], [40, -20], [40, 40], [-20, 40]],
                 samples=10)
    s = m.summary
    assert s["field_area_mean_um2"] == pytest.approx(900.0)
    assert s["coverage_union"] == pytest.approx(4 * 900 / 50**2)
    assert s["coverage_density"] == pytest.approx(4 / 60**2 * 900)
    assert s["window_covered"] == pytest.approx(50**2 / 60**2)
    assert s["field_to_spacing"] == pytest.approx(2 * math.sqrt(900 / math.pi) / 20.0)


def test_the_profile_bins_follow_the_spacing_unless_given():
    cells = _cells(_hexagonal(30.0, 8))
    auto = M.mosaic(cells, window="somata", samples=10)
    spacing = auto.summary["hexagonal_spacing_um"]
    assert auto.summary["drp_bin_um"] == M.nice_bin(spacing / 5)
    assert auto.summary["drp_bins"] == math.ceil(2.5 * spacing / auto.summary["drp_bin_um"])
    given = M.mosaic(cells, window="somata", samples=10, bin_width_um=4.0, num_bins=7)
    assert given.summary["drp_bin_um"] == 4.0 and given.summary["drp_bins"] == 7
    assert [M.nice_bin(v) for v in (7.3, 0.034, 1.0, 19.9, 0)] == [5.0, 0.02, 1.0, 10.0, 1.0]


def test_the_workbook_and_files_say_what_each_column_is():
    m = M.mosaic(_cells(_hexagonal(30.0, 6)), window="somata", samples=10)
    import openpyxl

    book = openpyxl.load_workbook(io.BytesIO(M.mosaic_to_xlsx(m, made=[("Made", "now")])))
    assert book.sheetnames == ["Summary", "Numbers", "Cells", "Profile", "Random", "About"]
    about = {r[0]: r[1] for r in book["About"].iter_rows(min_row=2, values_only=True)}
    assert about["Made"] == "now" and "Rodieck" in about["Edges"]
    assert [c.value for c in book["Cells"][1]][:5] == ["Volume", "CellID", "Label", "SomaX_um", "SomaY_um"]
    assert M.drp_frame(m).columns[:5].tolist() == ["From_um", "To_um", "Cells", "AreaInWindow_um2",
                                                   "Density_per_mm2"]
    rows = {r[0]: r[1] for r in M.summary_rows(m)}
    assert rows["Cells"] == "36"
    assert "e+" not in rows["Voronoi domain"]
    assert M.json_value(float("nan")) is None and M.json_value([1.0, float("inf")]) == [1.0, None]


def test_the_map_and_profile_draw():
    from sbfsem.analysis.synapse_distance import figure_bytes

    m = M.mosaic(_cells(_hexagonal(30.0, 6)), window="somata", samples=10)
    assert figure_bytes(M.map_plot(m), "svg").startswith(b"<?xml")
    assert figure_bytes(M.drp_plot(m), "png", dpi=50)[:4] == b"\x89PNG"


def test_three_or_four_cells_each_a_corner_of_the_somata_hull_are_all_in_its_window():
    """Advanced Find's Send to Mosaic (2.190.0) sends as few as three cells: every soma is then a
    corner of the hull, the window is the hull itself, and a soma on its edge counts as in."""
    for points in ([[0, 0], [40, 0], [10, 30]], [[0, 0], [40, 0], [40, 40], [0, 40]]):
        m = M.mosaic(_cells(points), window="somata", samples=20)
        assert m.summary["cells"] == len(points) and m.summary["left_out"] == 0

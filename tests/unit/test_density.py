"""Synapse density and direction (sbfsem.analysis.density), on a cell small
enough to work by hand: the cell of test_branches.py."""

from __future__ import annotations

import io
import math

import numpy as np
import pandas as pd
import pytest

from sbfsem.analysis import branches as B
from sbfsem.analysis import composition as C
from sbfsem.analysis import density as D
from sbfsem.core.structure import Neuron

SCALE = (1000.0, 1000.0, 1000.0)

# test_branches.py's cell, in µm: a soma of three sections (1 the widest, radius
# 5); a process straight up from 2 (4, 5); a dendrite along +X (10, 11) that
# branches at 11 into +X (12, 13) and +Y (14, 15); a dendrite along -X (20, 21);
# an axon along -Y from 2 (30, 31); a fragment the soma cannot reach (40, 41).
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
# Synapse structure -> (its annotation's ID, x, y, z, Viking TypeID, tags):
# conventional inputs on the +X dendrite (501), its +Y branch (502), the -X
# dendrite (503), the soma (505) and the axon (506); a ribbon output (504).
SYNAPSES = {
    501: (5001, 8, 1, 20, 35, "Conventional"),
    502: (5002, 16, 8, 20, 35, "Conventional"),
    503: (5003, -10, 1, 20, 35, "Conventional"),
    504: (5004, 24, 0, 20, 73, ""),
    505: (5005, 2, 1, 20, 35, "Conventional"),
    506: (5006, 1, -20, 21, 35, "Conventional"),
}
# The partners: an amacrine cell at two synapses, a ganglion cell, nothing at 506.
PARTNERS = pd.DataFrame(
    [(900, 501, "ConvPost", "SAC", "post"), (900, 502, "ConvPost", "SAC", "post"),
     (901, 503, "ConvPost", "ON parasol GC", "post"), (901, 505, "ConvPost", "ON parasol GC", "post"),
     (None, 506, "ConvPost", "", "post"), (902, 504, "RibbonPre", "SAC", "pre")],
    columns=["NeuronID", "SynapseID", "SynapseType", "NeuronLabel", "Direction"])


def _neuron(synapses=SYNAPSES) -> Neuron:
    rows = [(i, 100, x, y, z, r) for i, (x, y, z, r) in CELL.items()]
    rows += [(loc, sid, x, y, z, 0.2) for sid, (loc, x, y, z, *_rest) in synapses.items()]
    nodes = pd.DataFrame(rows, columns=["ID", "ParentID", "VolumeX", "VolumeY", "Z", "Radius"])
    nodes["X"] = nodes["VolumeX"]
    nodes["Y"] = nodes["VolumeY"]
    nodes["OffEdge"] = False
    nodes["Terminal"] = False
    nodes["TypeCode"] = 1
    edges = pd.DataFrame([(100, a, b) for a, b in LINKS], columns=["ID", "A", "B"])
    syn = pd.DataFrame([
        {"ID": sid, "ParentID": 100, "TypeID": t, "Tags": tags, "Label": ""}
        for sid, (_loc, _x, _y, _z, t, tags) in synapses.items()])
    return Neuron(100, "i", nodes=nodes, edges=edges, synapses=syn, volume_scale=SCALE,
                  viking={"Label": "test GC"})


def _parts(axon=(), placement="annotation", group_by="class", side="input"):
    neuron = _neuron()
    tree = B.arbor(neuron, axon=axon)
    samples = D.cable_samples(tree)
    places = D.synapse_places(neuron, tree, placement=placement)
    xyz = places.set_index("SynapseID")[["X_um", "Y_um", "Z_um"]]
    links = PARTNERS.join(xyz, on="SynapseID").rename(
        columns={"X_um": "SynapseX_um", "Y_um": "SynapseY_um", "Z_um": "SynapseZ_um"})
    links["IPLDepth_pct"] = links["SynapseZ_um"] * 2.0   # a stand-in depth: 2 % a micron
    links["Stratum"] = ""
    contacts = C.contacts(links, side=side, volume="i", cell_id=100)
    keyed = D.keyed_contacts(contacts, places, group_by=group_by)
    return neuron, tree, samples, places, keyed


# -- the cable --------------------------------------------------------------------------
def test_the_cable_leaves_out_the_soma_and_the_axon_a_person_names():
    _n, tree, samples, _p, _k = _parts()
    totals = D.cable_totals(tree, samples)
    # Every link: 1 + 1 + 1 + 8 + 8 x 7 + 10 x 3 + 20 + 6.
    assert totals["whole_um"] == pytest.approx(115.0)
    # The soma's two links, and the first links' parts inside it: 5 of (1, 10),
    # 5 of (1, 20), 4.8 of (2, 30); (2, 4) runs along Z, so none of it.
    assert totals["soma_um"] == pytest.approx(16.8)
    assert totals["dendritic_um"] == pytest.approx(98.2)
    assert totals["axon_um"] == 0.0
    assert totals["not_reached_um"] == pytest.approx(6.0)

    _n, tree, samples, _p, _k = _parts(axon=[30])
    totals = D.cable_totals(tree, samples)
    assert totals["axon_um"] == pytest.approx(5.2 + 20.0)
    assert totals["dendritic_um"] == pytest.approx(98.2 - 25.2)


def test_each_sample_has_its_path_from_the_soma_center():
    _n, _t, samples, _p, _k = _parts()
    assert samples["Length_um"].max() <= D.SAMPLE_STEP_UM + 1e-12
    # The kept part of (1, 10) runs 5 to 8 µm from the soma's center.
    on = samples[(samples["Y_um"].abs() < 1e-9) & (samples["X_um"].between(5, 8))
                 & (samples["Z_um"] == 20)]
    assert np.allclose(on["PathDistance_um"], on["X_um"])
    # The +Y branch: 16 to the branch point, then up.
    branch = samples[(samples["X_um"] == 16) & (samples["Y_um"] > 0)]
    assert np.allclose(branch["PathDistance_um"], 16 + branch["Y_um"])
    # The fragment has none.
    assert samples[samples["X_um"] > 49]["PathDistance_um"].isna().all()


# -- where the synapses are ----------------------------------------------------------
@pytest.mark.parametrize("placement", ["annotation", "segment"])
def test_a_synapse_is_on_the_soma_a_dendrite_or_the_axon(placement):
    _n, _t, _s, places, _k = _parts(axon=[30], placement=placement)
    region = places.set_index("SynapseID")["Region"].to_dict()
    assert region == {501: "dendrite", 502: "dendrite", 503: "dendrite", 504: "dendrite",
                      505: "soma", 506: "axon"}
    path = places.set_index("SynapseID")["PathDistance_um"]
    assert path[502] == pytest.approx(24.0, abs=1.01)
    assert path[503] == pytest.approx(10.0, abs=1.01)


def test_without_an_axon_named_the_axon_is_dendrite():
    _n, _t, _s, places, _k = _parts()
    assert places.set_index("SynapseID")["Region"][506] == "dendrite"


# -- density -------------------------------------------------------------------------
def test_density_counts_the_dendrites_synapses_over_their_cable():
    _n, tree, samples, _p, keyed = _parts(axon=[30])
    cable = D.cable_totals(tree, samples)
    table = D.density(keyed, cable, volume="i", cell_id=100).set_index("Group")
    # Inputs: 501, 502 (SAC: AC), 503, 505 (GC), 506 (no partner).
    every = table.loc[D.ALL]
    assert (every["Count"], every["Dendrite"], every["Soma"], every["Axon"]) == (5, 3, 1, 1)
    assert every["PerUm"] == pytest.approx(3 / 73.0)
    assert every["Per100um"] == pytest.approx(300 / 73.0)
    assert every["PerUmWholeCable"] == pytest.approx(5 / 115.0)
    assert table.loc["AC", "Dendrite"] == 2
    assert table.loc["GC", "Dendrite"] == 1 and table.loc["GC", "Soma"] == 1
    assert not table.loc["(not linked)", "Identified"]
    assert list(table.index)[-1] == D.ALL


def test_by_type_a_synapse_counts_once():
    _n, tree, samples, _p, keyed = _parts(group_by="type")
    table = D.density(keyed, D.cable_totals(tree, samples)).set_index("Group")
    assert table.loc["ConvPost", "Count"] == 5
    assert keyed.attrs["unit"] == "synapse"


def test_density_by_path_distance_bins_cable_and_synapses_alike():
    _n, _t, samples, _p, keyed = _parts(axon=[30])
    bins = D.by_distance(keyed, samples, step_um=5.0, groups=["AC"])
    every = bins[bins["Group"] == D.ALL].set_index("From")
    # 0-5 µm: (2, 4), 1 to 2 µm out, and (4, 5) from 2 to 5; (1, 10) and (1, 20) leave the soma at 5.
    assert every.loc[0.0, "Cable_um"] == pytest.approx(4.0)
    # The cable binned is the reached dendritic cable.
    assert every["Cable_um"].sum() == pytest.approx(73.0 - 6.0)
    # 501 at 8 µm, 503 at 10 µm, 502 at 24 µm.
    assert every.loc[5.0, "Count"] == 1 and every.loc[10.0, "Count"] == 1
    assert every.loc[20.0, "Count"] == 1
    assert every.loc[5.0, "PerUm"] == pytest.approx(1 / every.loc[5.0, "Cable_um"])
    ac = bins[bins["Group"] == "AC"].set_index("From")
    assert ac["Count"].sum() == 2


def test_density_by_depth_uses_each_samples_depth():
    _n, _t, samples, _p, keyed = _parts(axon=[30])
    depth = samples["Z_um"].to_numpy() * 2.0   # as the synapses' stand-in
    bins = D.by_depth(keyed, samples, depth, step_pct=5.0)
    every = bins[bins["Group"] == D.ALL]
    assert every["Cable_um"].sum() == pytest.approx(73.0)
    assert every["Count"].sum() == 3
    with pytest.raises(ValueError):
        D.by_depth(keyed, samples, depth[:-1])


# -- maps -------------------------------------------------------------------------
def test_the_smoother_keeps_the_total_and_spreads_a_spike():
    spike = np.zeros(21)
    spike[10] = 1.0
    smooth = D.smooth1d(spike, 1.0)
    assert smooth.sum() == pytest.approx(1.0)
    assert smooth[10] < 1.0 and smooth[9] > 0 and smooth[11] == pytest.approx(smooth[9])
    grid = np.zeros((9, 11))
    grid[4, 5] = 3.0
    assert D.smooth2d(grid).sum() == pytest.approx(3.0)
    assert np.array_equal(D.smooth1d(spike, 0.0), spike)


def test_maps_share_one_grid_with_y_in_rows():
    _n, _t, samples, _p, keyed = _parts(axon=[30])
    maps = D.density_maps(keyed, samples, bin_um=4.0, smoothing=1.0)
    assert maps["cable"].shape == maps["synapses"].shape == (len(maps["y_edges"]) - 1,
                                                             len(maps["x_edges"]) - 1)
    assert maps["cable"].sum() == pytest.approx(73.0, rel=1e-6)
    assert maps["synapses"].sum() == pytest.approx(3.0, rel=1e-6)
    assert maps["n_synapses"] == 3
    unsmoothed = D.density_maps(keyed, samples, bin_um=4.0, smoothing=0.0)
    # The -Y axon is left out: no cable below y = -4.
    rows = np.flatnonzero(unsmoothed["cable"].sum(axis=1))
    assert unsmoothed["y_edges"][rows.min()] >= -4.0
    with pytest.raises(ValueError, match="larger"):
        D.density_maps(keyed, samples, bin_um=0.01)


# -- direction -------------------------------------------------------------------
def test_angles_from_the_cells_soma():
    neuron, _t, _s, _p, keyed = _parts(axon=[30])
    table = D.directions(keyed, soma_xy=neuron.get_soma_xyz(), volume="i", cell_id=100)
    angle = table.drop_duplicates("SynapseID").set_index("SynapseID")["Angle_deg"]
    assert 506 not in angle.index   # on the axon
    assert angle[501] == pytest.approx(math.degrees(math.atan2(1, 8)))
    assert angle[502] == pytest.approx(math.degrees(math.atan2(8, 16)))
    assert angle[503] == pytest.approx(180 - math.degrees(math.atan2(1, 10)))


def test_angles_from_each_partners_soma():
    neuron, _t, _s, _p, keyed = _parts()
    table = D.directions(keyed, soma_xy=neuron.get_soma_xyz(), direction_from="partner",
                         partner_somas={900: (8, 9)})
    angle = table.set_index("SynapseID")["Angle_deg"]
    assert angle[501] == pytest.approx(270.0)    # straight down from (8, 9)
    assert angle[502] == pytest.approx(math.degrees(math.atan2(-1, 8)) % 360)
    assert math.isnan(angle[503])                # 901 not given
    with pytest.raises(ValueError):
        D.directions(keyed, soma_xy=(0, 0), direction_from="somewhere")


def test_rayleigh_matches_circstat():
    # circ_rtest on [10 20 30 40 350] degrees.
    angles = [10, 20, 30, 40, 350]
    a = np.radians(angles)
    big_r = math.hypot(np.cos(a).sum(), np.sin(a).sum())
    test = D.rayleigh(angles)
    assert test["n"] == 5
    assert test["r"] == pytest.approx(big_r / 5)
    assert test["z"] == pytest.approx(big_r ** 2 / 5)
    assert test["p"] == pytest.approx(math.exp(math.sqrt(1 + 20 + 4 * (25 - big_r ** 2)) - 11))
    assert test["mean_deg"] == pytest.approx(math.degrees(math.atan2(np.sin(a).sum(), np.cos(a).sum())))
    even = D.rayleigh(np.arange(0, 360, 30))
    assert even["r"] == pytest.approx(0.0, abs=1e-12) and even["p"] > 0.9
    assert math.isnan(D.rayleigh([45])["p"])
    assert D.rayleigh([])["n"] == 0


def test_the_summary_tests_each_group_and_every_synapse():
    neuron, _t, _s, _p, keyed = _parts(axon=[30])
    table = D.directions(keyed, soma_xy=neuron.get_soma_xyz())
    summary = D.direction_summary(table, ["AC", "GC"]).set_index("Group")
    assert summary.loc["AC", "N"] == 2
    assert summary.loc[D.ALL, "N"] == 4   # 501, 502, 503, 505: the axon's left out


# -- figures and files -----------------------------------------------------------
def test_figures_and_files():
    neuron, tree, samples, _p, keyed = _parts(axon=[30])
    table = D.density(keyed, D.cable_totals(tree, samples))
    colors = {"AC": "#1f77b4"}
    bins = D.by_distance(keyed, samples, groups=["AC"])
    for fig in (D.binned_plot(bins, ["AC"], colors, title="c100"),
                D.binned_plot(bins, ["AC"], colors, axis="depth"),
                D.map_plot(D.density_maps(keyed, samples), soma_xy=(0, 0)),
                D.polar_plot(D.directions(keyed, soma_xy=(0, 0)),
                             D.direction_summary(D.directions(keyed, soma_xy=(0, 0)), ["AC"]),
                             ["AC"], colors)):
        assert D.figure_bytes(fig, "png", dpi=60)[:4] == b"\x89PNG"
    with pytest.raises(ValueError):
        D.polar_plot(D.directions(keyed, soma_xy=(0, 0)), pd.DataFrame(columns=D.RAYLEIGH_COLUMNS),
                     [], {}, bin_deg=25)
    assert D.density_to_csv(table).decode().splitlines()[0].startswith("Volume,CellID,Side,Group")
    book = pd.read_excel(io.BytesIO(D.density_to_xlsx({"Density": table, "By distance": bins},
                                                       about={"Cell": "c100 (i)"})), sheet_name=None)
    assert list(book) == ["Density", "By distance", "About"]
    assert book["About"]["Item"].iloc[0] == "Cell"


def test_a_soma_is_as_wide_as_the_largest_annotation():
    assert D.soma_width_um(_neuron()) == pytest.approx(10.0)


def test_the_cables_own_direction_is_the_reference():
    neuron, tree, samples, _p, _k = _parts(axon=[30])
    ref = D.cable_direction(samples, neuron.get_soma_xyz())
    # The process straight up from the soma (9 µm) has no direction, so it is left out.
    assert ref["cable_um"] == pytest.approx(73.0 - 9.0)
    # +X carries 3 + 8 x 3 = 27 µm and the +Y branch 16 more, out at +X; -X 15 µm
    # and the fragment 6 µm at +X: the field leans to +X.
    assert ref["r"] > 0.2
    assert ref["mean_deg"] < 45 or ref["mean_deg"] > 315
    even = pd.DataFrame({"X_um": [1.0, -1.0, 0.0, 0.0], "Y_um": [0.0, 0.0, 1.0, -1.0], "Z_um": 0.0,
                         "Length_um": 1.0, "PathDistance_um": 1.0, "Region": "dendrite"})
    assert D.cable_direction(even, (0, 0))["r"] == pytest.approx(0.0, abs=1e-12)

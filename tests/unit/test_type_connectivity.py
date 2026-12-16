"""Connectivity by cell type (sbfsem.network.type_connectivity, 2.107.0, the analysis
plan's B1 to B3), on a small circuit counted by hand."""

from __future__ import annotations

import io
import math

import numpy as np
import pandas as pd
import pytest

from sbfsem.network import type_connectivity as T


def _links(rows) -> pd.DataFrame:
    return pd.DataFrame(rows, columns=["NeuronID", "SynapseID", "SynapseType", "NeuronLabel", "Direction",
                                       "PartnerSynapseID"])


# Three loaded cells: two ganglion cells (100, 200) and an amacrine cell (300).
# Partners not loaded: bipolar cells 10 ("DB4 BC") and 11 ("BC"), an amacrine
# cell 20 ("AC") and an unlabeled cell 30.
#   100's inputs: 3 ribbons from 10, 1 from 11, 2 conventional from 300, 1 from 20,
#                 1 linked to nothing (8 in all).
#   200's inputs: 2 ribbons from 10, 1 conventional from 300, 4 from 20 (7).
#   300: outputs 2 onto 100, 1 onto 200, 1 onto 30, 1 onto itself; inputs 2
#        ribbons from 11 and the one from itself (3).
G1 = _links([
    (10, 1001, "RibbonPost", "DB4 BC", "post", 5001),
    (10, 1002, "RibbonPost", "DB4 BC", "post", 5002),
    (10, 1003, "RibbonPost", "DB4 BC", "post", 5003),
    (11, 1004, "RibbonPost", "BC", "post", 5101),
    (300, 1005, "ConvPost", "AC wide field", "post", 3001),
    (300, 1006, "ConvPost", "AC wide field", "post", 3002),
    (20, 1007, "ConvPost", "AC", "post", 5201),
    (None, 1008, "ConvPost", "", "post", None),
])
G2 = _links([
    (10, 2001, "RibbonPost", "DB4 BC", "post", 5004),
    (10, 2002, "RibbonPost", "DB4 BC", "post", 5005),
    (300, 2003, "ConvPost", "AC wide field", "post", 3003),
    (20, 2004, "ConvPost", "AC", "post", 5202),
    (20, 2005, "ConvPost", "AC", "post", 5203),
    (20, 2006, "ConvPost", "AC", "post", 5204),
    (20, 2007, "ConvPost", "AC", "post", 5205),
])
A1 = _links([
    (100, 3001, "ConvPre", "ON parasol GC", "pre", 1005),
    (100, 3002, "ConvPre", "ON parasol GC", "pre", 1006),
    (200, 3003, "ConvPre", "ON parasol GC", "pre", 2003),
    (30, 3004, "ConvPre", "", "pre", 7001),
    (300, 3005, "ConvPre", "AC wide field", "pre", 3006),
    (300, 3006, "ConvPost", "AC wide field", "post", 3005),
    (11, 3007, "RibbonPost", "BC", "post", 5102),
    (11, 3008, "RibbonPost", "BC", "post", 5103),
])
CELLS = [T.LoadedCell(100, "ON parasol GC", G1), T.LoadedCell(200, "ON parasol GC", G2),
         T.LoadedCell(300, "AC wide field", A1)]


@pytest.fixture(scope="module")
def tc():
    return T.type_connectivity(CELLS, volume="NeitzInferiorMonkey")


def _pair(table, pre, post):
    rows = table[(table["PreGroup"] == pre) & (table["PostGroup"] == post)]
    assert len(rows) == 1, (pre, post)
    return rows.iloc[0]


def test_connections_are_counted_once_on_the_target_when_it_is_loaded(tc):
    c = tc.connections.set_index(["PreID", "PostID"])
    assert sorted(c.index) == [(10, 100), (10, 200), (11, 100), (11, 300), (20, 100), (20, 200),
                               (300, 30), (300, 100), (300, 200)]
    # Between two loaded cells, counted on the target (300 lists them too, as outputs).
    assert c.loc[(300, 100), "Synapses"] == 2 and c.loc[(300, 100), "CountedOn"] == "post"
    assert c.loc[(300, 30), "CountedOn"] == "pre" and np.isnan(c.loc[(300, 30), "InputFraction"])
    assert c.loc[(10, 100), "Types"] == "Ribbon input 3"
    assert c.loc[(10, 100), "PostInputs"] == 8 and c.loc[(10, 100), "InputFraction"] == pytest.approx(3 / 8)
    assert c.loc[(300, 100), "PreGroup"] == "AC" and c.loc[(300, 30), "PostGroup"] == "(no label)"
    cells = tc.cells.set_index("CellID")
    assert cells.loc[100, ["Inputs", "InputsLinked", "Outputs"]].tolist() == [8, 7, 0]
    # The autapse is an input and an output of 300, and no connection.
    assert cells.loc[300, ["Inputs", "Outputs", "Autapses"]].tolist() == [3, 5, 1]
    assert cells.loc[300, "Group"] == "AC" and cells.loc[100, "Group"] == "GC"


def test_type_pairs_by_hand(tc):
    pairs = T.type_pairs(tc, threshold=1)
    bc_gc = _pair(pairs, "BC", "GC")
    assert bc_gc["Connections"] == 3 and bc_gc["Synapses"] == 6
    assert bc_gc["SynapsesPerConnection_mean"] == pytest.approx(2.0)
    assert bc_gc["SynapsesPerConnection_sd"] == pytest.approx(1.0)
    assert bc_gc["SynapsesPerConnection_median"] == 2 and bc_gc["SynapsesPerConnection_max"] == 3
    # No bipolar cell is loaded: nothing to test pairs on, no divergence.
    assert bc_gc["PairsTested"] == 0 and math.isnan(bc_gc["ConnectionProbability"])
    assert bc_gc["Divergence_n"] == 0
    assert bc_gc["InputFraction_mean"] == pytest.approx(((3 + 1) / 8 + 2 / 7) / 2)
    assert bc_gc["InputFraction_n"] == 2
    assert bc_gc["Convergence_mean"] == pytest.approx(1.5) and bc_gc["Convergence_n"] == 2

    ac_gc = _pair(pairs, "AC", "GC")
    assert ac_gc["Connections"] == 4 and ac_gc["Synapses"] == 8
    assert ac_gc["SynapsesPerConnection_sd"] == pytest.approx(math.sqrt(2))
    assert ac_gc["PairsTested"] == 2 and ac_gc["PairsConnected"] == 2
    assert ac_gc["ConnectionProbability"] == 1.0
    assert ac_gc["InputFraction_mean"] == pytest.approx((3 / 8 + 5 / 7) / 2)
    assert ac_gc["Convergence_mean"] == 2 and ac_gc["Divergence_mean"] == 2 and ac_gc["Divergence_n"] == 1

    gc_gc = _pair(pairs, "GC", "GC")
    assert gc_gc["PairsTested"] == 2 and gc_gc["PairsConnected"] == 0 and gc_gc["ConnectionProbability"] == 0
    ac_ac = _pair(pairs, "AC", "AC")  # one loaded amacrine cell: no pair of two
    assert ac_ac["PairsTested"] == 0 and ac_ac["Connections"] == 0
    assert _pair(pairs, "BC", "AC")["InputFraction_mean"] == pytest.approx(2 / 3)
    assert T.group_order(tc) == ["GC", "AC", "BC", "(no label)"]


def test_a_threshold_drops_the_weak_connections_and_keeps_the_rows(tc):
    every = T.type_pairs(tc, threshold=1)
    two = T.type_pairs(tc, threshold=2)
    assert len(two) == len(every)
    bc_gc = _pair(two, "BC", "GC")
    assert bc_gc["Connections"] == 2 and bc_gc["Convergence_mean"] == 1
    # The input a fraction divides by stays every input.
    assert bc_gc["InputFraction_mean"] == pytest.approx((3 / 8 + 2 / 7) / 2)
    ac_gc = _pair(two, "AC", "GC")
    assert ac_gc["PairsConnected"] == 1 and ac_gc["ConnectionProbability"] == 0.5
    assert _pair(two, "AC", "(no label)")["Connections"] == 0
    with pytest.raises(ValueError, match="at least one"):
        T.type_pairs(tc, threshold=0)


def test_histogram(tc):
    h = T.connection_histogram(tc, pre_group="AC", post_group="GC")
    assert h["Synapses"].tolist() == [1, 2, 3, 4] and h["Connections"].tolist() == [2, 1, 0, 1]
    h2 = T.connection_histogram(tc, pre_group="AC", post_group="GC", threshold=2)
    assert h2["Synapses"].tolist() == [2, 3, 4] and h2["Connections"].tolist() == [1, 0, 1]
    assert T.connection_histogram(tc, pre_group="HC").empty


def test_shared_partners_and_jaccard(tc):
    shared = T.shared_partners(tc, side="input")
    assert shared["PartnerID"].tolist() == [10, 20, 11, 300]
    assert shared["SharedBy"].tolist() == [2, 2, 2, 2]
    first = shared.iloc[0]
    assert (first["c100"], first["c200"], first["c300"]) == (3, 2, 0) and first["Synapses"] == 5
    assert bool(shared.set_index("PartnerID").loc[300, "PartnerLoaded"])
    j = T.jaccard(tc, side="input").set_index(["CellA", "CellB"])
    assert j.loc[(100, 200), ["Shared", "PartnersA", "PartnersB", "Union"]].tolist() == [3, 4, 3, 4]
    assert j.loc[(100, 200), "Jaccard"] == pytest.approx(0.75)
    assert j.loc[(100, 300), "Jaccard"] == pytest.approx(0.25)
    assert j.loc[(200, 300), "Jaccard"] == 0
    # Of the bipolar cells only, at 2 synapses: 10 onto both ganglion cells.
    bc = T.shared_partners(tc, side="input", partner_group="BC", threshold=2)
    assert bc["PartnerID"].tolist() == [10]
    jb = T.jaccard(tc, side="input", partner_group="BC", threshold=2).set_index(["CellA", "CellB"])
    # 300 keeps bipolar 11 (two ribbons), which neither ganglion cell has at 2.
    assert jb.loc[(100, 200), "Jaccard"] == 1.0 and jb.loc[(200, 300), "Jaccard"] == 0
    out = T.shared_partners(tc, side="output")
    assert out.empty  # only 300 has outputs
    # Neither ganglion cell has an output: no union, no index.
    assert math.isnan(T.jaccard(tc, side="output").set_index(["CellA", "CellB"]).loc[(100, 200), "Jaccard"])
    with pytest.raises(ValueError, match="side"):
        T.shared_partners(tc, side="other")


def test_every_partner_pooled_over_the_loaded_cells(tc):
    """Each partner's synapses with the loaded cells together, as a paper pooling a
    few cells reports it (3.28 +- 2.64 ribbons from each S-ON BC onto two cells)."""
    every = T.shared_partners(tc, side="input", min_cells=1)
    assert sorted(every["PartnerID"]) == [10, 11, 20, 300]
    s = T.partner_summary(tc, side="input")
    assert (s["n"], s["shared"]) == (4, 4)
    assert s["mean"] == pytest.approx(4.0) and s["sd"] == pytest.approx(math.sqrt(4 / 3))
    assert s["median"] == 4 and s["max"] == 5
    bc = T.partner_summary(tc, side="input", partner_group="BC", threshold=2)
    assert (bc["n"], bc["shared"], bc["mean"]) == (2, 1, 3.5)  # 10: 3 + 2; 11: 2 onto 300
    out = T.partner_summary(tc, side="output")
    assert (out["n"], out["shared"]) == (3, 0) and math.isnan(out["sd"]) is False
    none = T.partner_summary(tc, side="input", partner_group="HC")
    assert none["n"] == 0 and math.isnan(none["mean"])


def test_labels_and_the_label_map():
    by_label = T.type_connectivity(CELLS, group_by="label")
    assert set(by_label.connections["PreGroup"]) == {"DB4 BC", "BC", "AC", "AC wide field"}
    mapped = T.type_connectivity(CELLS, label_map={"ON parasol GC": "ON parasol", "db4 bc": "DB4"})
    assert set(mapped.cells["Group"]) == {"ON parasol", "AC"}
    pairs = T.type_pairs(mapped)
    assert _pair(pairs, "DB4", "ON parasol")["Synapses"] == 5
    with pytest.raises(ValueError, match="group_by"):
        T.type_connectivity(CELLS, group_by="type")
    with pytest.raises(ValueError, match="twice"):
        T.type_connectivity([CELLS[0], CELLS[0]])


def test_rows_round_trip_and_files(tc):
    back = T.TypeConnectivity.from_rows(tc.cells.to_dict(orient="records"),
                                        tc.connections.to_dict(orient="records"),
                                        group_by="class", volume=tc.volume)
    pd.testing.assert_frame_equal(T.type_pairs(back, threshold=2), T.type_pairs(tc, threshold=2))
    text = T.table_to_csv(T.type_pairs(tc), tc.volume)
    assert text.splitlines()[0].startswith("Volume,PreGroup,PostGroup,Connections")
    assert text.splitlines()[1].startswith("NeitzInferiorMonkey,")
    book = pd.read_excel(io.BytesIO(T.type_connectivity_to_xlsx(tc, threshold=2)), sheet_name=None)
    assert list(book) == ["Type pairs", "Connections", "Shared partners", "Jaccard", "Cells", "About"]
    assert (book["Connections"]["Synapses"] >= 2).all() and book["Connections"]["Volume"].eq(tc.volume).all()
    assert any("at least 2 synapses" in str(v) for v in book["About"]["What it is"])

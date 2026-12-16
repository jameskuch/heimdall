"""Gap-junction coupling among the loaded cells (2.112.0; the analysis plan's B6)."""

from __future__ import annotations

import io

import numpy as np
import pandas as pd
import pytest
from openpyxl import load_workbook

from sbfsem.network.coupling import (
    CELL_COLUMNS,
    CLUSTER_COLUMNS,
    GROUP_COLUMNS,
    PAIR_COLUMNS,
    clusters,
    coupling,
    coupling_graph,
    coupling_to_xlsx,
    group_pairs,
    pajek_text,
    table_to_csv,
)
from sbfsem.network.links import LINK_COLUMNS
from sbfsem.network.type_connectivity import LoadedCell


def _row(partner, sid, kind="GapJunction", label="", direction="pre", other=None):
    return {"NeuronID": partner, "SynapseID": sid, "SynapseType": kind, "NeuronLabel": label,
            "Direction": direction, "PartnerSynapseID": other}


def _cell(cid, label, rows):
    return LoadedCell(cid, label, pd.DataFrame(rows, columns=LINK_COLUMNS))


# Three loaded cells and their partners:
#   c1 "AII" <-GJ x2-> c2 "AII" (both loaded; each lists both junctions)
#   c1 <-GJ-> c50 "ON cone bipolar" (not loaded); c1 has one gap junction linked to nothing
#   c2 <-GJ x3-> c51 "ON cone bipolar"; c2 ConvPre -> c60 (a chemical synapse, not coupling)
#   c3 "ON parasol" <-GJ-> c70 "Wide-field AC"; c3's own structures 300 and 301 linked (Self)
CELLS = [
    _cell(1, "AII", [
        _row(2, 10, label="AII", other=20), _row(2, 11, label="AII", direction="post", other=21),
        _row(50, 12, label="ON cone bipolar", other=500),
        _row(None, 13),
    ]),
    _cell(2, "AII", [
        _row(1, 20, label="AII", direction="post", other=10), _row(1, 21, label="AII", other=11),
        _row(51, 22, label="ON cone bipolar", other=510), _row(51, 23, label="ON cone bipolar", other=511),
        _row(51, 24, label="ON cone bipolar", other=512),
        _row(60, 25, kind="ConvPre", label="AC", other=600),
    ]),
    _cell(3, "ON parasol", [
        _row(70, 30, label="Wide-field AC", other=700),
        _row(3, 300, other=301), _row(3, 301, direction="post", other=300),
    ]),
]


def test_a_gap_junction_both_cells_list_is_one():
    c = coupling(CELLS, volume="NeitzInferiorMonkey")
    assert list(c.pairs.columns) == PAIR_COLUMNS and list(c.cells.columns) == CELL_COLUMNS
    pairs = {(r.CellA, r.CellB): r for r in c.pairs.itertuples()}
    assert set(pairs) == {(1, 2), (1, 50), (2, 51), (3, 70)}
    assert pairs[(1, 2)].GapJunctions == 2 and pairs[(1, 2)].Structures == "10-20; 11-21"
    assert pairs[(1, 2)].LoadedA and pairs[(1, 2)].LoadedB
    assert pairs[(2, 51)].GapJunctions == 3 and not pairs[(2, 51)].LoadedB
    # The chemical synapse onto c60 is no coupling.
    assert 60 not in set(c.pairs["CellB"])


def test_each_cells_counts_and_its_own_group():
    c = coupling(CELLS)
    cells = c.cells.set_index("CellID")
    assert cells.loc[1, "Annotated"] == 4 and cells.loc[1, "Linked"] == 3
    assert cells.loc[1, "Partners"] == 2 and cells.loc[1, "GapJunctions"] == 3
    # AII onto AII is homologous coupling; AC is the class of an "AII" label.
    assert cells.loc[1, "Group"] == "AC"
    assert cells.loc[1, "SameGroupPartners"] == 1 and cells.loc[1, "SameGroupGapJunctions"] == 2
    assert cells.loc[3, "Self"] == 1 and cells.loc[3, "Partners"] == 1 and cells.loc[3, "Linked"] == 1
    assert cells.loc[3, "Annotated"] == 3
    # c1 and c2 are one cluster; c3 another.
    assert cells.loc[1, "Cluster"] == cells.loc[2, "Cluster"] == 1 and cells.loc[3, "Cluster"] == 2
    by_label = coupling(CELLS, group_by="label").cells.set_index("CellID")
    assert by_label.loc[1, "Group"] == "AII" and by_label.loc[1, "SameGroupPartners"] == 1


def test_a_label_map_regroups_and_an_unidentified_group_is_never_homologous():
    c = coupling(CELLS, label_map={"AII": "AII amacrine", "ON cone bipolar": "AII amacrine"})
    pairs = {(r.CellA, r.CellB): r for r in c.pairs.itertuples()}
    assert pairs[(1, 50)].SameGroup
    unlabeled = coupling([_cell(1, "", [_row(9, 1, other=2)])])
    assert not unlabeled.pairs["SameGroup"].iloc[0]


def test_groups_count_partners_per_loaded_cell_and_coupling_between_loaded_cells():
    c = coupling(CELLS, group_by="label")
    table = group_pairs(c)
    assert list(table.columns) == GROUP_COLUMNS
    rows = {(r.Group, r.PartnerGroup): r for r in table.itertuples()}
    aii = rows[("AII", "AII")]
    assert aii.Cells == 2 and aii.CoupledCells == 2
    assert aii.PairsTested == 1 and aii.PairsCoupled == 1 and aii.CouplingProbability == 1.0
    assert aii.PerPair_mean == 2.0 and aii.Partners_mean == 1.0
    bc = rows[("AII", "ON cone bipolar")]
    # c1 has one bipolar partner (1 junction), c2 one (3): per cell 2 ± 1.414 junctions.
    assert bc.Partners_mean == 1.0 and bc.GapJunctions_mean == 2.0
    assert bc.GapJunctions_sd == pytest.approx(np.sqrt(2.0))
    assert bc.PairsTested == 0 and np.isnan(bc.CouplingProbability)
    cross = rows[("AII", "ON parasol")]
    assert cross.PairsTested == 2 and cross.PairsCoupled == 0 and cross.CouplingProbability == 0.0
    assert cross.CoupledCells == 0 and cross.Partners_mean == 0.0
    # The groups of the loaded cells come first.
    assert list(table["Group"].drop_duplicates()) == ["AII", "ON parasol"]


def test_clusters_and_the_graph():
    c = coupling(CELLS)
    table = clusters(c)
    assert list(table.columns) == CLUSTER_COLUMNS
    first = table.iloc[0]
    assert first.Cells == 4 and first.Loaded == 2 and first.GapJunctions == 6
    assert first.LoadedIDs == "c1; c2"
    graph = coupling_graph(c)
    assert not graph.is_directed() and graph[1][2]["weight"] == 2
    assert graph.nodes[50]["loaded"] is False and graph.nodes[1]["loaded"] is True
    lone = coupling([_cell(5, "GC", [_row(None, 1)])])
    assert clusters(lone).empty and lone.cells["Cluster"].iloc[0] == 0


def test_files_carry_the_volume_and_every_table():
    c = coupling(CELLS, volume="NeitzInferiorMonkey")
    text = table_to_csv(c.pairs, c.volume)
    assert text.splitlines()[0].startswith("Volume,CellA,")
    assert text.splitlines()[1].startswith("NeitzInferiorMonkey,1,")
    book = load_workbook(io.BytesIO(coupling_to_xlsx(c, made=[("Made", "now")])))
    assert book.sheetnames == ["Cells", "Pairs", "Groups", "Clusters", "About"]
    net = pajek_text(c)
    assert net.startswith("*Vertices 6\n1 \"c1 AII\"") and "*Edges\n1 2 2\n" in net


def test_bad_input_is_refused():
    with pytest.raises(ValueError):
        coupling(CELLS, group_by="partner")
    with pytest.raises(ValueError):
        coupling(CELLS, types=())
    with pytest.raises(ValueError):
        coupling([CELLS[0], CELLS[0]])
    # Other coupling types may be named.
    annular = coupling([_cell(1, "AII", [_row(2, 1, kind="AnnularGapJunction", other=2)])],
                       types=("GapJunction", "AnnularGapJunction"))
    assert annular.pairs["GapJunctions"].iloc[0] == 1
    assert coupling([_cell(1, "AII", [_row(2, 1, kind="AnnularGapJunction", other=2)])]).pairs.empty

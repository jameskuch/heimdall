"""Motifs among the loaded cells (sbfsem.network.motifs, 2.115.0, the analysis plan's
B4), on a small circuit counted by hand."""

from __future__ import annotations

import io
import itertools

import networkx as nx
import numpy as np
import pandas as pd
import pytest

from sbfsem.network import motifs as M
from sbfsem.network.type_connectivity import LoadedCell

COLUMNS = ["NeuronID", "SynapseID", "SynapseType", "NeuronLabel", "Direction", "PartnerSynapseID"]
LABELS = {1: "DB4 BC", 2: "AC narrow", 3: "ON parasol GC", 4: "AC wide", 50: "AC"}

# Four loaded cells: a bipolar cell 1, amacrine cells 2 and 4, a ganglion cell 3;
# an amacrine cell 50 not loaded.
#   1 onto 2: ribbons 7001 (a dyad, also onto 3) and 7002
#   1 onto 3: ribbons 7001, 7003, 7004
#   1 onto 4: ribbon 7005; ribbon 7006 linked to nothing
#   2 onto 3: 8001; 2 onto 4: 8002; 4 onto 2: 8101
#   2 onto 50: 8003; 50 onto 2: 8201, 8202 (a reciprocal pair with a cell not loaded)
# Among the loaded cells: 1->2, 1->3, 1->4, 2->3, 2->4, 4->2: six connections, one
# reciprocal pair (2, 4). Triads: (1,2,3) feed-forward 030T; (1,2,4) one onto a
# reciprocal pair 120D; (1,3,4) divergent 021D; (2,3,4) a reciprocal pair, one onto
# a third 111U.
CONNECTIONS = [  # pre, post, presynaptic structure, postsynaptic structure, type
    (1, 2, 7001, 9001, "Ribbon"), (1, 2, 7002, 9002, "Ribbon"),
    (1, 3, 7001, 9101, "Ribbon"), (1, 3, 7003, 9102, "Ribbon"), (1, 3, 7004, 9103, "Ribbon"),
    (1, 4, 7005, 9201, "Ribbon"),
    (2, 3, 8001, 9104, "Conv"), (2, 4, 8002, 9202, "Conv"), (4, 2, 8101, 9003, "Conv"),
    (2, 50, 8003, 9501, "Conv"), (50, 2, 8201, 9004, "Conv"), (50, 2, 8202, 9005, "Conv"),
]
UNLINKED = [(1, 7006, "RibbonPre")]


def _cells(connections=CONNECTIONS, unlinked=UNLINKED, loaded=(1, 2, 3, 4)):
    rows: dict[int, list] = {cid: [] for cid in loaded}
    for pre, post, pre_sid, post_sid, kind in connections:
        if pre in rows:
            rows[pre].append((post, pre_sid, f"{kind}Pre", LABELS[post], "pre", post_sid))
        if post in rows:
            rows[post].append((pre, post_sid, f"{kind}Post", LABELS[pre], "post", pre_sid))
    for cid, sid, kind in unlinked:
        if cid in rows:
            rows[cid].append((None, sid, kind, "", "pre", None))
    return [LoadedCell(cid, LABELS[cid], pd.DataFrame(rows[cid], columns=COLUMNS)) for cid in loaded]


def _row(table, motif):
    return table.set_index("Motif").loc[motif]


def test_the_census_is_networkx_s_on_random_graphs():
    rng = np.random.default_rng(3)
    for n, p in [(3, 0.5), (6, 0.3), (9, 0.2), (12, 0.15)]:
        graph = nx.gnp_random_graph(n, p, seed=int(rng.integers(1000)), directed=True)
        assert M.triad_census(graph) == nx.triadic_census(graph)


@pytest.mark.parametrize(("code", "name", "edges"), M.TRIADS)
def test_each_triad_s_pattern_is_its_kind(code, name, edges):
    graph = nx.DiGraph()
    graph.add_nodes_from("abc")
    graph.add_edges_from(edges)
    census = M.triad_census(graph)
    assert census[code] == 1 and sum(census.values()) == 1, (code, name)


def test_the_circuit_counted_by_hand():
    m = M.motifs(_cells(), volume="RC1", samples=50)
    motifs = m.motifs
    assert list(motifs.columns) == M.MOTIF_COLUMNS
    assert list(motifs["Motif"]) == ["connections", "reciprocal", "one-way", *(t[0] for t in M.TRIADS)]
    observed = dict(zip(motifs["Motif"], motifs["Observed"], strict=True))
    assert (observed["connections"], observed["reciprocal"], observed["one-way"]) == (6, 1, 4)
    assert {k: v for k, v in observed.items() if v and k not in ("connections", "reciprocal", "one-way")} == {
        "030T": 1, "120D": 1, "021D": 1, "111U": 1}
    assert _row(motifs, "030T")["Pattern"] == "a→b, b→c, a→c"

    cells = m.cells.set_index("CellID")
    assert list(m.cells.columns) == M.CELL_COLUMNS
    assert cells.loc[1, "Linked"] == pytest.approx(5 / 6)       # 7006 is linked to nothing
    assert (cells.loc[2, "FromLoaded"], cells.loc[2, "OntoLoaded"]) == (2, 2)
    assert cells.loc[2, "Partners"] == 4 and cells.loc[2, "ReciprocalPartners"] == 2   # 4 and 50
    assert cells.loc[3, "Partners"] == 2 and cells.loc[3, "ReciprocalPartners"] == 0


def test_feed_forward_lists_every_ordering_and_marks_the_exact_ones():
    m = M.motifs(_cells(), samples=10)
    ff = m.feed_forward
    assert list(ff.columns) == M.FEED_FORWARD_COLUMNS
    orderings = {(a, b, c): t for a, b, c, t in zip(ff["CellA"], ff["CellB"], ff["CellC"], ff["Triad"],
                                                    strict=True)}
    # 1->2->3 with 1->3 is only that; in (1, 2, 4) both 1->2->4 and 1->4->2 hold.
    assert orderings == {(1, 2, 3): "030T", (1, 2, 4): "120D", (1, 4, 2): "120D"}
    row = ff[(ff["CellA"] == 1) & (ff["CellB"] == 2) & (ff["CellC"] == 3)].iloc[0]
    assert (row["SynapsesAB"], row["SynapsesBC"], row["SynapsesAC"]) == (2, 1, 3)
    groups = m.feed_forward_groups
    assert list(groups.columns) == M.FEED_FORWARD_GROUP_COLUMNS
    by = {(a, b, c): (n, e) for a, b, c, n, e in groups.itertuples(index=False)}
    assert by == {("BC", "AC", "GC"): (1, 1), ("BC", "AC", "AC"): (2, 0)}


def test_reciprocal_pairs_reach_partners_not_loaded():
    m = M.motifs(_cells(), samples=10)
    pairs = m.reciprocal
    assert list(pairs.columns) == M.RECIPROCAL_COLUMNS
    got = {(a, b, la, lb, ab, ba) for a, b, la, lb, ab, ba in zip(
        pairs["CellA"], pairs["CellB"], pairs["LoadedA"], pairs["LoadedB"], pairs["SynapsesAB"],
        pairs["SynapsesBA"], strict=True)}
    assert got == {(2, 4, True, True, 1, 1), (2, 50, True, False, 1, 2)}
    reciprocity = m.reciprocity.set_index(["GroupA", "GroupB"])
    # Connected pairs touching a loaded cell: BC-AC (1-2, 1-4), BC-GC (1-3), AC-GC (2-3), AC-AC (2-4, 2-50).
    assert reciprocity.loc[("AC", "AC"), "ConnectedPairs"] == 2
    assert reciprocity.loc[("AC", "AC"), "ReciprocalPairs"] == 2
    assert reciprocity.loc[("BC", "AC"), "Reciprocity"] == 0.0


def test_output_synapses_by_their_partners():
    m = M.motifs(_cells(), samples=10)
    counts = m.synapse_partners.set_index(["CellID", "SynapseName"])
    ribbon = [k for k in counts.index if k[0] == 1][0]
    row = counts.loc[ribbon]
    assert (row["Synapses"], row["Unlinked"], row["OnePartner"], row["TwoPartners"]) == (6, 1, 4, 1)
    assert row["PartnersMean"] == pytest.approx(6 / 5)
    sets = m.partner_sets[m.partner_sets["CellID"] == 1]
    assert dict(zip(sets["Partners"], sets["Synapses"], strict=True)) == {"AC": 2, "GC": 2, "AC + GC": 1}
    assert sets["Share"].sum() == pytest.approx(1.0)


def test_a_threshold_keeps_the_connections_of_that_many_synapses():
    m = M.motifs(_cells(), threshold=2, samples=10)
    observed = dict(zip(m.motifs["Motif"], m.motifs["Observed"], strict=True))
    # Left: 1->2 (2 synapses) and 1->3 (3).
    assert observed["connections"] == 2 and observed["021D"] == 1 and observed["reciprocal"] == 0
    assert m.feed_forward.empty
    assert set(zip(m.reciprocal["CellA"], m.reciprocal["CellB"], strict=True)) == set()   # 2->50 has one


def test_the_comparison_waits_for_a_reconstructed_set():
    m = M.motifs(_cells(), min_linked=0.9, samples=20)
    assert not m.ready and not m.compared and m.samples == 0
    assert any(w.startswith("c1 has 83% of its synapses linked") for w in m.why), m.why
    assert m.motifs["NullMean"].isna().all()
    forced = M.motifs(_cells(), min_linked=0.9, samples=20, force=True)
    assert forced.compared and forced.samples == 20 and not forced.ready
    two = M.motifs(_cells(loaded=(1, 2)), samples=20)
    assert not two.ready and any("three or more" in w for w in two.why)


def _degrees_and_blocks(adjacency, groups):
    groups = np.asarray(groups)
    blocks = {(x, y): int(adjacency[np.ix_(groups == x, groups == y)].sum())
              for x in set(groups) for y in set(groups)}
    return adjacency.sum(axis=0).tolist(), adjacency.sum(axis=1).tolist(), blocks


def test_the_swap_keeps_degrees_and_group_pairs():
    rng = np.random.default_rng(7)
    n = 14
    adjacency = rng.random((n, n)) < 0.25
    np.fill_diagonal(adjacency, False)
    groups = np.array([k % 3 for k in range(n)])
    before = _degrees_and_blocks(adjacency, groups)
    changed = 0
    for _ in range(20):
        out = M._swap_network(adjacency, groups, rng, 10 * int(adjacency.sum()))
        assert not out.diagonal().any()
        assert _degrees_and_blocks(out, groups) == before
        changed += int((out != adjacency).any())
    assert changed >= 18


def test_the_null_is_reproducible_and_the_pairs_null_keeps_the_connections_on_average():
    cells = _cells()
    a = M.motifs(cells, samples=200, seed=4).motifs
    b = M.motifs(cells, samples=200, seed=4).motifs
    pd.testing.assert_frame_equal(a, b)
    swap = _row(a, "connections")
    assert swap["NullSD"] == 0 and swap["NullMean"] == 6 and np.isnan(swap["Z"])
    pairs = M.motifs(cells, null="pairs", samples=2000, seed=1).motifs
    assert _row(pairs, "connections")["NullMean"] == pytest.approx(6, abs=0.15)
    assert ((a["PHigh"] > 0) & (a["PHigh"] <= 1) & (a["PLow"] > 0) & (a["PLow"] <= 1)).all()
    assert (a["PHolm"] >= a["P"] - 1e-12).all()


def test_samples_are_lowered_when_there_are_many_triads(monkeypatch):
    monkeypatch.setattr(M, "MAX_TRIAD_WORK", 40)
    m = M.motifs(_cells(), samples=100)
    assert m.samples == 10 and m.samples_asked == 100       # 4 triads, 40 // 4
    assert "fewer drawn" in dict(M.about_lines(m))["Comparison"]


def test_bad_settings_are_refused():
    with pytest.raises(ValueError, match="null"):
        M.motifs(_cells(), null="erdos")
    with pytest.raises(ValueError, match="samples"):
        M.motifs(_cells(), samples=0)
    with pytest.raises(ValueError, match="share"):
        M.motifs(_cells(), min_linked=50)
    with pytest.raises(ValueError, match="threshold"):
        M.motifs(_cells(), threshold=0)


def test_the_workbook_and_the_csv():
    m = M.motifs(_cells(), volume="RC1", samples=10)
    sheets = pd.read_excel(io.BytesIO(M.motifs_to_xlsx(m, made=[("Made", "now")])), sheet_name=None)
    assert list(sheets) == ["Cells", "Motifs", "Feed-forward", "Feed-forward groups", "Reciprocal pairs",
                            "Reciprocity", "Synapse partners", "Partner sets", "About"]
    assert list(sheets["Motifs"].columns) == ["Volume", *M.MOTIF_COLUMNS]
    assert set(sheets["Cells"]["Volume"]) == {"RC1"}
    about = dict(zip(sheets["About"]["Item"], sheets["About"]["What it is"], strict=True))
    assert about["Made"] == "now" and "PubMed 12399590" in about["References"]
    text = M.table_to_csv(m.feed_forward, "RC1")
    assert text.splitlines()[0].startswith("Volume,CellA,LabelA,GroupA")


def test_every_triad_code_is_listed_once():
    assert [t[0] for t in M.TRIADS] == list(nx.algorithms.triads.TRIAD_NAMES)
    assert len({t[1] for t in M.TRIADS}) == 16
    assert len(list(itertools.combinations(range(5), 3))) == len(M._triples(5))


def _rows(frame):
    return [{k: (None if isinstance(v, float) and np.isnan(v) else v) for k, v in row.items()}
            for row in frame.to_dict("records")]


def test_the_tables_again_from_the_page_s_rows():
    full = M.motifs(_cells(), volume="RC1", samples=30, seed=2)
    base, connections = M.tables_from_rows(_rows(full.cells), _rows(full.connections))
    again = M.motif_tables(base, connections, volume="RC1", threshold=2, samples=30, seed=2)
    direct = M.motifs(_cells(), volume="RC1", threshold=2, samples=30, seed=2)
    for name in ("cells", "motifs", "feed_forward", "feed_forward_groups", "reciprocal", "reciprocity"):
        pd.testing.assert_frame_equal(getattr(again, name).reset_index(drop=True),
                                      getattr(direct, name).reset_index(drop=True), check_dtype=False, obj=name)
    assert again.synapse_partners.empty and not direct.synapse_partners.empty


def test_rows_that_do_not_fit_the_cells_are_refused():
    full = M.motifs(_cells(), samples=5)
    cells, connections = _rows(full.cells), _rows(full.connections)
    with pytest.raises(ValueError, match="no 'SynapsesLinked'"):
        M.tables_from_rows([{k: v for k, v in r.items() if k != "SynapsesLinked"} for r in cells], connections)
    with pytest.raises(ValueError, match="touches none"):
        M.tables_from_rows(cells[:1], connections)
    stray = [dict(connections[0], PreLoaded=not connections[0]["PreLoaded"])]
    with pytest.raises(ValueError, match="Loaded flags"):
        M.tables_from_rows(cells, stray)
    with pytest.raises(ValueError, match="twice"):
        M.tables_from_rows(cells + cells[:1], connections)
    with pytest.raises(ValueError, match="at most"):
        M.tables_from_rows(cells, connections, max_connections=3)

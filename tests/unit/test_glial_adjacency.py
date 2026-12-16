"""Glial Adjacency (Viking type 267) as its own kind: a glial contact, never a synapse.

Viking links a Glial Adjacency the way it links a postsynapse, from the
presynaptic structure of a neural pair to the glial cell lying against it (844
of RC1's 848 links on 2026-12-16; the rest from a postsynapse, a gap junction
or the other way round).  Before 2.163.0 the Connectivity tab counted each such
link as a chemical synapse onto the glial cell: 55 of the 89 output synapses of
RC1's CBb3 c1637 went to Müller cells.
"""

from __future__ import annotations

import httpx
import pandas as pd

from sbfsem.analysis import completeness as K
from sbfsem.analysis import composition as C
from sbfsem.analysis.synapse_distance import synapse_name
from sbfsem.core.structure import Neuron
from sbfsem.core.types import StructureTypes
from sbfsem.io.cache import DiskCache
from sbfsem.io.odata import ODataClient
from sbfsem.network import coupling as G
from sbfsem.network import type_connectivity as T
from sbfsem.network.graph import _is_directed
from sbfsem.network.links import GLIAL, all_linked_neurons, count_linked_neurons, linked_neurons
from sbfsem.network.paths import (
    GLIAL_ADJACENCY,
    LinkGraph,
    PathQuery,
    find_paths,
    input_synapses,
    is_chemical,
    neuron_edges_from_structure_links,
)

RIBBON, CONV, PSD, GJ, GA = 73, 34, 35, 28, 267


def _link(source_child, source_parent, source_type, target_child, target_parent, target_type):
    return {
        "SourceID": source_child, "TargetID": target_child, "Bidirectional": False,
        "Source": {"ID": source_child, "ParentID": source_parent, "TypeID": source_type},
        "Target": {"ID": target_child, "ParentID": target_parent, "TypeID": target_type},
    }


def _client(links, tmp_path):
    def handler(request):
        url = str(request.url)
        ids = [int(t) for t in url.replace("(", " ").replace(")", " ").replace(",", " ")
               .replace("%28", " ").replace("%29", " ").replace("%2C", " ").split() if t.isdigit()]
        field = "SourceID" if "SourceID" in url else "TargetID"
        return httpx.Response(200, json={"value": [k for k in links if k[field] in ids]})

    return ODataClient("i", client=httpx.Client(transport=httpx.MockTransport(handler)),
                       cache=DiskCache(tmp_path, enabled=False))


def _neuron(cell_id, synapses):
    """A cell with ``synapses``: ``[(structure ID, Viking type ID), ...]``."""
    nodes = pd.DataFrame({
        "ID": [1] + [10 + k for k in range(len(synapses))],
        "ParentID": [cell_id] + [sid for sid, _ in synapses],
        "VolumeX": 0.0, "VolumeY": 0.0, "Z": 1, "Radius": 1.0, "X": 0.0, "Y": 0.0,
        "OffEdge": False, "Terminal": False, "TypeCode": 1,
    })
    rows = pd.DataFrame({"ID": [sid for sid, _ in synapses], "ParentID": cell_id,
                         "TypeID": [t for _, t in synapses],
                         "Tags": ["Ribbon" if t == PSD else "" for _, t in synapses], "Label": ""})
    return Neuron(cell_id, "i", nodes=nodes, synapses=rows)


# A bipolar cell c100: ribbon 1000 onto ganglion cell c300 (its 3000) with
# Müller cell c900's Glial Adjacency 9000 against it; ribbon 1001 with only
# c900's 9001 linked; a postsynapse 1002 from amacrine c400's 4000, with 9002
# linked from it; and gap junction 1003 linked to 9003 alone.  The Müller cell
# also has 9004 linked the other way round (9004 -> c400's 4001) and 9005
# linked to nothing.
LINKS = [
    _link(1000, 100, RIBBON, 3000, 300, PSD),
    _link(1000, 100, RIBBON, 9000, 900, GA),
    _link(1001, 100, RIBBON, 9001, 900, GA),
    _link(4000, 400, CONV, 1002, 100, PSD),
    _link(1002, 100, PSD, 9002, 900, GA),
    _link(1003, 100, GJ, 9003, 900, GA),
    _link(9004, 900, GA, 4001, 400, CONV),
]
BIPOLAR = [(1000, RIBBON), (1001, RIBBON), (1002, PSD), (1003, GJ)]
MULLER = [(9000, GA), (9001, GA), (9002, GA), (9003, GA), (9004, GA), (9005, GA)]


def _rows(frame):
    rows = [(int(r.SynapseID), None if pd.isna(r.NeuronID) else int(r.NeuronID), r.Direction)
            for r in frame.itertuples(index=False)]
    return sorted(rows, key=lambda r: (r[0], -1 if r[1] is None else r[1], r[2]))


def test_the_kind():
    assert StructureTypes.GlialAdjacency.is_glial
    assert not StructureTypes.GlialAdjacency.is_pre and not StructureTypes.GlialAdjacency.is_post
    assert not StructureTypes.RibbonPre.is_glial
    assert C.side_of("GlialAdjacency") == "glial" and "glial" in C.SIDES
    assert synapse_name("GlialAdjacency") == "Glial adjacency"
    assert not is_chemical(GLIAL_ADJACENCY) and _is_directed(GLIAL_ADJACENCY)


def test_a_neurons_synapse_linked_to_glia_is_a_glial_contact(tmp_path):
    client = _client(LINKS, tmp_path)
    neuron = _neuron(100, BIPOLAR)
    ribbons = linked_neurons(neuron, "RibbonPre", client, structure_links=LINKS)
    # 1001 has only the Müller cell: a glial contact, and no neuron partner.
    assert _rows(ribbons) == [(1000, 300, "pre"), (1000, 900, GLIAL), (1001, None, "pre"),
                              (1001, 900, GLIAL)]
    # A postsynapse is read from the link's target, but a Glial Adjacency it
    # was linked to from its own side is still a glial contact.
    posts = linked_neurons(neuron, "RibbonPost", client, structure_links=LINKS)
    assert _rows(posts) == [(1002, 400, "post"), (1002, 900, GLIAL)]
    # A gap junction linked to a Glial Adjacency alone couples to no cell.
    gaps = linked_neurons(neuron, "GapJunction", client, structure_links=LINKS)
    assert _rows(gaps) == [(1003, None, "post"), (1003, 900, GLIAL)]


def test_a_glial_cells_adjacencies_are_glial_from_either_end(tmp_path):
    table = all_linked_neurons(_neuron(900, MULLER), _client(LINKS, tmp_path), resolve_labels=False)
    assert _rows(table) == [(9000, 100, GLIAL), (9001, 100, GLIAL), (9002, 100, GLIAL),
                            (9003, 100, GLIAL), (9004, 400, GLIAL), (9005, None, GLIAL)]
    assert set(table["SynapseType"]) == {"GlialAdjacency"}


def test_counts_name_the_contact_glial(tmp_path):
    table = all_linked_neurons(_neuron(100, BIPOLAR), _client(LINKS, tmp_path), resolve_labels=False)
    counts = count_linked_neurons(table)
    glial = counts[counts["NeuronID"] == 900]
    assert dict(zip(glial["SynapseType"], glial["Count"], strict=True)) == {"GlialAdjacency": 4}


def test_composition_puts_glial_contacts_on_their_own_side(tmp_path):
    table = all_linked_neurons(_neuron(100, BIPOLAR), _client(LINKS, tmp_path), resolve_labels=False)
    outputs = C.contacts(table, side="output")
    assert sorted(zip(outputs["SynapseID"], outputs["PartnerID"].astype(object).where(
        outputs["PartnerID"].notna(), None), strict=True)) == [(1000, 300), (1001, None)]
    assert outputs.set_index("SynapseID").loc[1000, "PartnersOfSynapse"] == 1
    inputs = C.contacts(table, side="input")
    assert inputs["PartnerID"].tolist() == [400]
    glial = C.contacts(table, side="glial")
    assert sorted(glial["SynapseID"]) == [1000, 1001, 1002, 1003]
    assert set(glial["PartnerID"]) == {900}
    other = C.contacts(table, side="other")
    assert other["SynapseID"].tolist() == [1003] and other["PartnerID"].isna().all()
    # A glial cell's adjacencies: glial contacts with the neurons.
    muller = all_linked_neurons(_neuron(900, MULLER), _client(LINKS, tmp_path), resolve_labels=False)
    assert C.contacts(muller, side="input").empty and C.contacts(muller, side="output").empty
    assert len(C.contacts(muller, side="glial")) == 6


def test_connectivity_tab_draws_one_glial_edge_from_neuron_to_glia():
    edges = {(e.source, e.target, e.synapse_type): e for e in neuron_edges_from_structure_links(LINKS)}
    assert (100, 300, "RibbonPre") in edges
    glial = edges[(100, 900, GLIAL_ADJACENCY)]
    assert glial.n_synapses == 4 and not glial.bidirectional and not glial.glial_reverse
    # Annotated the other way round, it still runs from the neuron to the glia.
    assert edges[(400, 900, GLIAL_ADJACENCY)].n_synapses == 1
    assert not any(t == 900 and kind != GLIAL_ADJACENCY for _, t, kind in edges)
    # From the glia only its reverse, which "any type" never follows (2.164.0).
    assert {(t, kind) for s, t, kind in edges if s == 900} == {(100, GLIAL_ADJACENCY), (400, GLIAL_ADJACENCY)}
    assert all(e.glial_reverse for e in edges.values() if e.source == 900)
    assert edges[(900, 100, GLIAL_ADJACENCY)].n_synapses == 4
    graph = LinkGraph()
    graph.add_edges(edges.values())
    graph.mark_expanded([100, 900])
    assert input_synapses(graph, 900) == 0


def test_coupling_and_connectivity_by_type_leave_glia_out(tmp_path):
    table = all_linked_neurons(_neuron(100, BIPOLAR), _client(LINKS, tmp_path), resolve_labels=False)
    cell = T.LoadedCell(100, "CBb3", table)
    coupled = G.coupling([cell])
    assert coupled.pairs.empty
    tc = T.type_connectivity([cell])
    assert 900 not in set(tc.connections["PostID"]) | set(tc.connections["PreID"])


def test_completeness_counts_no_glial_partner(tmp_path):
    table = all_linked_neurons(_neuron(100, BIPOLAR), _client(LINKS, tmp_path), resolve_labels=False)
    partners = K._partners(table)
    assert partners[1000] == {300} and partners[1001] == set() and partners[1003] == set()
    muller = all_linked_neurons(_neuron(900, MULLER), _client(LINKS, tmp_path), resolve_labels=False)
    assert K._partners(muller)[9004] == {400}


def test_a_query_from_the_glial_cell_finds_its_neurons_only_by_type():
    """Becca, 2026-12-16: GlialAdjacency from Müller cell c9025, downstream, found nothing:
    the edge ran only from the neuron.  Now it finds the neurons; "any type" still does not
    walk out of the glia, so a default two-hop query is not flooded through Müller cells."""
    graph = LinkGraph()
    graph.add_edges(neuron_edges_from_structure_links(LINKS))
    graph.mark_expanded([100, 300, 400, 900])

    def ends(**kw):
        search = find_paths(graph, PathQuery(**kw))
        return sorted({p[-1] if kw.get("direction", "downstream") == "downstream" else p[0]
                       for p in search.paths})

    assert ends(hops=1, start_ids=[900], edge_patterns=[GLIAL_ADJACENCY]) == [100, 400]
    assert ends(hops=1, start_ids=[900]) == []
    assert ends(hops=1, start_ids=[900], edge_patterns=[GLIAL_ADJACENCY],
                direction="upstream") == [100, 400]
    # From the neuron, unchanged: one glial step to the Müller cell, under its type or any.
    assert 900 in ends(hops=1, start_ids=[100], edge_patterns=[GLIAL_ADJACENCY])
    assert 900 in ends(hops=1, start_ids=[100])
    # Two hops of any type from the bipolar cell reach no neuron through the glia.
    two = find_paths(graph, PathQuery(hops=2, start_ids=[100]))
    assert not any(p[2] == 900 for p in two.paths if len(p) == 5)


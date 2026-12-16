"""Gap-junction coupling among the loaded cells and their partners (2.112.0; the
analysis plan's B6, ``docs/context/analysis-gaps-plan-2026-12-15.md``).

Which cells each loaded cell is coupled to by gap junctions, by type; whether a
cell couples with its own type (homologous coupling) or another (heterologous,
Sigulinsky et al. 2020's "coupling among parallel processing channels"); and
the coupled clusters the loaded set and its partners make: the undirected
coupling graph.

**Where the numbers come from.**  As in
:mod:`~sbfsem.network.type_connectivity`: a loaded cell's gap junctions are all
known, each linked (or not) to a partner; a partner that is not loaded is known
only through its gap junctions with the loaded cells.  So nothing here is about
two cells of which neither is loaded, and a cluster is the least it can be: two
partners may be coupled to each other with no loaded cell to say so.

**A gap junction** is one StructureLink between a gap-junction structure of one
cell and one of another (:data:`COUPLING_TYPES`): counted once, though both
cells list it when both are loaded.  Viking's source and target of a gap
junction are whichever end was annotated first, so a pair of cells is
unordered.  A cell's gap-junction structures linked to nothing are counted
(``Annotated`` minus ``Linked``), as are links between two of its own
structures (``Self``), which are no coupling.

**The groups** are the class or the label of
:func:`~sbfsem.network.type_connectivity.group_of`, the composition's label map
applied.  A pair is homologous (``SameGroup``) when both cells are in one group
that is a known class or label, never an unidentified one.

SDs are with n - 1, and missing (NaN) below two values.  No MATLAB function
computed any of this.
"""

from __future__ import annotations

import io
import itertools
from collections import Counter
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field

import networkx as nx
import numpy as np
import pandas as pd

from ..analysis.composition import NO_LABEL, UNIDENTIFIED, normalize_label_map
from .links import glial_rows
from .type_connectivity import GROUPINGS, LoadedCell, _clean, group_of

__all__ = [
    "COUPLING_TYPES",
    "CELL_COLUMNS",
    "PAIR_COLUMNS",
    "GROUP_COLUMNS",
    "CLUSTER_COLUMNS",
    "Coupling",
    "coupling",
    "group_pairs",
    "clusters",
    "coupling_graph",
    "about_lines",
    "table_to_csv",
    "coupling_to_xlsx",
    "pajek_text",
]

#: The synapse types that couple two cells.  Annular gap junctions (a junction
#: taken inside one cell), endocytosed ones (``GJEndo``) and the adherens beside
#: a junction (``PeriGJAdherens``) are not counted.
COUPLING_TYPES: tuple[str, ...] = ("GapJunction",)

#: One row per loaded cell.
CELL_COLUMNS = [
    "CellID", "Label", "Group", "Annotated", "Linked", "Partners", "GapJunctions",
    "SameGroupPartners", "SameGroupGapJunctions", "Self", "Cluster",
]

#: One row per coupled pair of cells, a loaded cell first.
PAIR_COLUMNS = [
    "CellA", "LabelA", "GroupA", "LoadedA", "CellB", "LabelB", "GroupB", "LoadedB",
    "GapJunctions", "SameGroup", "Structures",
]

#: One row per group of loaded cells and group of partners.
GROUP_COLUMNS = [
    "Group", "PartnerGroup", "Cells", "CoupledCells",
    "Partners_mean", "Partners_sd", "GapJunctions_mean", "GapJunctions_sd",
    "PerPair_mean", "PerPair_sd", "PerPair_max",
    "PairsTested", "PairsCoupled", "CouplingProbability",
]

#: One row per coupled cluster.
CLUSTER_COLUMNS = ["Cluster", "Cells", "Loaded", "GapJunctions", "LoadedIDs", "Groups"]


@dataclass
class Coupling:
    """The loaded cells (:data:`CELL_COLUMNS`) and every coupled pair that
    touches one (:data:`PAIR_COLUMNS`), grouped by ``group_by``."""

    cells: pd.DataFrame
    pairs: pd.DataFrame
    group_by: str = "class"
    volume: str = ""
    types: tuple[str, ...] = COUPLING_TYPES
    attrs: dict = field(default_factory=dict)

    @property
    def loaded(self) -> list[int]:
        return [int(i) for i in self.cells["CellID"]]


def _identified(group: str) -> bool:
    return bool(group) and group not in UNIDENTIFIED


def _other_structure(row) -> int | None:
    other = getattr(row, "PartnerSynapseID", None)
    if other is None or pd.isna(other):
        return None
    return int(other)


# -- the pairs -------------------------------------------------------------------
def coupling(cells: Sequence[LoadedCell], *, group_by: str = "class", label_map=None,
             volume: str = "", types: Iterable[str] = COUPLING_TYPES) -> Coupling:
    """Every gap junction of the loaded ``cells``, as coupled pairs of cells.

    ``cells`` carry their link tables
    (:func:`~sbfsem.network.links.all_linked_neurons`); a gap junction listed by
    both of its cells is one, by the two structures its link joins."""
    if group_by not in GROUPINGS:
        raise ValueError(f"group_by must be one of {sorted(GROUPINGS)}, not {group_by!r}")
    kinds = tuple(dict.fromkeys(str(t) for t in types))
    if not kinds:
        raise ValueError("name at least one coupling type")
    mapping = normalize_label_map(label_map)
    own_label = {int(c.id): _clean(c.label) for c in cells}
    if len(own_label) != len(cells):
        raise ValueError("a cell is given twice")

    labels: dict[int, str] = {}
    junctions: dict[tuple[int, int], set[tuple]] = {}
    per_cell: dict[int, dict[str, int]] = {}
    for cell in cells:
        cid = int(cell.id)
        frame = cell.links if cell.links is not None else pd.DataFrame()
        if not frame.empty:
            frame = frame[frame["SynapseType"].astype(str).isin(kinds) & ~glial_rows(frame)]
        annotated: set[int] = set()
        linked: set[int] = set()
        own_links: set[tuple[int, ...]] = set()
        for row in frame.itertuples(index=False):
            sid = int(row.SynapseID)
            annotated.add(sid)
            if row.NeuronID is None or pd.isna(row.NeuronID):
                continue
            pid = int(row.NeuronID)
            other = _other_structure(row)
            if pid == cid:
                own_links.add(tuple(sorted((sid, other if other is not None else -1))))
                continue
            linked.add(sid)
            labels.setdefault(pid, _clean(row.NeuronLabel))
            pair = (min(cid, pid), max(cid, pid))
            # One link joins two structures; without the other end's ID, one per
            # structure and partner.
            key = (tuple(sorted((sid, other))) if other is not None else ("structure", sid, pid))
            junctions.setdefault(pair, set()).add(key)
        per_cell[cid] = {"Annotated": len(annotated), "Linked": len(linked), "Self": len(own_links)}

    labels.update(own_label)
    groups = {cid: group_of(text, group_by, mapping) for cid, text in labels.items()}

    rows = []
    for (a, b), keys in sorted(junctions.items()):
        first, second = (a, b) if a in own_label or b not in own_label else (b, a)
        ga, gb = groups.get(first, NO_LABEL), groups.get(second, NO_LABEL)
        structures = sorted(k for k in keys if len(k) == 2)
        rows.append({
            "CellA": first, "LabelA": labels.get(first, ""), "GroupA": ga, "LoadedA": first in own_label,
            "CellB": second, "LabelB": labels.get(second, ""), "GroupB": gb, "LoadedB": second in own_label,
            "GapJunctions": len(keys), "SameGroup": bool(ga == gb and _identified(ga)),
            "Structures": "; ".join(f"{x}-{y}" for x, y in structures),
        })
    pairs = pd.DataFrame(rows, columns=PAIR_COLUMNS)

    cell_rows = []
    for cid, text in own_label.items():
        group = groups[cid]
        mine = pairs[(pairs["CellA"] == cid) | (pairs["CellB"] == cid)] if len(pairs) else pairs
        same = mine[mine["SameGroup"].astype(bool)] if len(mine) else mine
        cell_rows.append({
            "CellID": cid, "Label": text, "Group": group, **per_cell[cid],
            "Partners": int(len(mine)), "GapJunctions": int(mine["GapJunctions"].sum()) if len(mine) else 0,
            "SameGroupPartners": int(len(same)),
            "SameGroupGapJunctions": int(same["GapJunctions"].sum()) if len(same) else 0,
            "Cluster": 0,
        })
    cell_table = pd.DataFrame(cell_rows, columns=CELL_COLUMNS)
    result = Coupling(cells=cell_table, pairs=pairs, group_by=group_by, volume=volume, types=kinds,
                      attrs={"label_map": mapping})
    numbers = {int(cid): k for k, members in enumerate(_components(result), start=1) for cid in members}
    cell_table["Cluster"] = [numbers.get(int(cid), 0) for cid in cell_table["CellID"]]
    return result


# -- the graph -------------------------------------------------------------------
def coupling_graph(c: Coupling) -> nx.Graph:
    """The undirected coupling graph: every loaded cell and every partner, an
    edge per coupled pair weighted by its gap junctions, each node with its
    ``label``, ``group`` and whether it is ``loaded``."""
    graph = nx.Graph()
    for row in c.cells.itertuples(index=False):
        graph.add_node(int(row.CellID), label=row.Label, group=row.Group, loaded=True)
    for row in c.pairs.itertuples(index=False):
        for cid, label, group, loaded in ((row.CellA, row.LabelA, row.GroupA, row.LoadedA),
                                          (row.CellB, row.LabelB, row.GroupB, row.LoadedB)):
            if int(cid) not in graph:
                graph.add_node(int(cid), label=label, group=group, loaded=bool(loaded))
        graph.add_edge(int(row.CellA), int(row.CellB), weight=int(row.GapJunctions))
    return graph


def _components(c: Coupling) -> list[list[int]]:
    """The coupled clusters with a loaded cell, the largest first; a loaded cell
    coupled to nothing is no cluster."""
    graph = coupling_graph(c)
    parts = [sorted(int(n) for n in part) for part in nx.connected_components(graph) if len(part) > 1]
    return sorted(parts, key=lambda part: (-len(part), part[0]))


def clusters(c: Coupling) -> pd.DataFrame:
    """One row per coupled cluster (:data:`CLUSTER_COLUMNS`): its cells, how many
    are loaded and which, its gap junctions, and its cells by group."""
    graph = coupling_graph(c)
    rows = []
    for number, members in enumerate(_components(c), start=1):
        sub = graph.subgraph(members)
        loaded = [m for m in members if graph.nodes[m]["loaded"]]
        groups = Counter(str(graph.nodes[m]["group"]) for m in members)
        rows.append({
            "Cluster": number, "Cells": len(members), "Loaded": len(loaded),
            "GapJunctions": int(sum(d["weight"] for _, _, d in sub.edges(data=True))),
            "LoadedIDs": "; ".join(f"c{m}" for m in loaded),
            "Groups": "; ".join(f"{g} {n}" for g, n in sorted(groups.items(), key=lambda kv: (-kv[1], kv[0]))),
        })
    return pd.DataFrame(rows, columns=CLUSTER_COLUMNS)


# -- by group --------------------------------------------------------------------
def _stats(values) -> tuple[float, float]:
    arr = np.asarray(list(values), dtype=float)
    if not arr.size:
        return np.nan, np.nan
    return float(arr.mean()), float(arr.std(ddof=1)) if arr.size > 1 else np.nan


def group_order(c: Coupling) -> list[str]:
    """The groups as the tables list them: those of the loaded cells first, then
    by gap junctions, the unidentified ones last."""
    weight: Counter = Counter()
    for column in ("GroupA", "GroupB"):
        for name, n in zip(c.pairs[column], c.pairs["GapJunctions"], strict=True):
            weight[str(name)] += int(n)
    loaded = [g for g in dict.fromkeys(str(g) for g in c.cells["Group"]) if g not in UNIDENTIFIED]
    names = set(weight) | {str(g) for g in c.cells["Group"]}
    rest = sorted((g for g in names if g not in UNIDENTIFIED and g not in loaded),
                  key=lambda g: (-weight[g], g))
    return loaded + rest + [g for g in UNIDENTIFIED if g in names]


def group_pairs(c: Coupling) -> pd.DataFrame:
    """One row per group of loaded cells X and group of partners Y
    (:data:`GROUP_COLUMNS`), for every Y an X cell is coupled to and every Y
    with loaded cells: how many of the loaded X cells couple to a Y cell; the Y
    partners and the gap junctions with them per loaded X cell (zeros
    included); the gap junctions per coupled pair; and, between loaded cells
    only, the unordered pairs of an X and a Y cell, how many are coupled and
    the share."""
    order = {g: k for k, g in enumerate(group_order(c))}
    loaded_group = dict(zip(c.cells["CellID"].astype(int), c.cells["Group"].astype(str), strict=True))
    by_group: dict[str, list[int]] = {}
    for cid, g in loaded_group.items():
        by_group.setdefault(g, []).append(cid)

    # Each loaded cell's partners, by the partner's group: {cell: {group: {partner: junctions}}}.
    partners: dict[int, dict[str, dict[int, int]]] = {cid: {} for cid in loaded_group}
    for row in c.pairs.itertuples(index=False):
        for me, other, other_group in ((row.CellA, row.CellB, row.GroupB), (row.CellB, row.CellA, row.GroupA)):
            if int(me) in partners:
                partners[int(me)].setdefault(str(other_group), {})[int(other)] = int(row.GapJunctions)

    wanted = {(g, y) for g, cells in by_group.items() for cid in cells for y in partners[cid]}
    wanted |= {(x, y) for x in by_group for y in by_group}
    rows = []
    for x, y in sorted(wanted, key=lambda p: (order.get(p[0], 1e9), order.get(p[1], 1e9))):
        cells = by_group.get(x, [])
        counts = [len(partners[cid].get(y, {})) for cid in cells]
        junctions = [sum(partners[cid].get(y, {}).values()) for cid in cells]
        per_pair = [n for cid in cells for n in partners[cid].get(y, {}).values()]
        ys = by_group.get(y, [])
        if x == y:
            tested_pairs = list(itertools.combinations(sorted(cells), 2))
        else:
            tested_pairs = [(a, b) for a in cells for b in ys]
        coupled = sum(1 for a, b in tested_pairs if b in partners[a].get(y, {}))
        p_mean, p_sd = _stats(counts)
        j_mean, j_sd = _stats(junctions)
        pp_mean, pp_sd = _stats(per_pair)
        rows.append({
            "Group": x, "PartnerGroup": y, "Cells": len(cells),
            "CoupledCells": sum(1 for n in counts if n),
            "Partners_mean": p_mean, "Partners_sd": p_sd,
            "GapJunctions_mean": j_mean, "GapJunctions_sd": j_sd,
            "PerPair_mean": pp_mean, "PerPair_sd": pp_sd,
            "PerPair_max": float(max(per_pair)) if per_pair else np.nan,
            "PairsTested": len(tested_pairs), "PairsCoupled": coupled,
            "CouplingProbability": coupled / len(tested_pairs) if tested_pairs else np.nan,
        })
    return pd.DataFrame(rows, columns=GROUP_COLUMNS)


# -- files -----------------------------------------------------------------------
def about_lines(c: Coupling) -> list[tuple[str, str]]:
    """What each table holds and how it was counted, for a file's About sheet."""
    return [
        ("Volume", c.volume),
        ("Loaded cells", f"{len(c.cells)}: " + ", ".join(f"c{i}" for i in c.loaded)),
        ("Grouping", GROUPINGS[c.group_by]),
        ("Gap junction", "One StructureLink between a structure of one cell and one of another, of the types "
                         + ", ".join(c.types) + ": counted once, though both cells list it when both are "
                         "loaded. A pair of cells is unordered: Viking's source and target of a gap junction "
                         "are whichever end was annotated first."),
        ("Cells", "Annotated: the cell's gap-junction structures, linked or not; Linked: those linked to "
                  "another cell; Partners and GapJunctions: the cells coupled to it and its gap junctions "
                  "with them; SameGroup...: with cells of its own group, when that group is a known class "
                  "or label; Self: links between two of its own structures, no coupling; Cluster: its "
                  "coupled cluster."),
        ("Pairs", "One row per coupled pair, a loaded cell first: its gap junctions and the structure IDs "
                  "each link joins."),
        ("Groups", "For the loaded cells of a group (Group) and the cells of another (PartnerGroup): how "
                   "many of the loaded cells couple to one; partners and gap junctions per loaded cell, "
                   "zeros included; gap junctions per coupled pair; and between loaded cells only, the "
                   "unordered pairs of the two groups (PairsTested), those coupled and the share "
                   "(CouplingProbability). Only between two loaded cells can one tell they are not coupled."),
        ("Clusters", "The cells joined by gap junctions, directly or through others, among the loaded cells "
                     "and their partners. Partners not loaded are known only through their gap junctions "
                     "with loaded cells, so a cluster is the least it can be."),
        ("What is not known", "A partner that is not loaded is known only through its gap junctions with the "
                              "loaded cells: nothing here is about two cells of which neither is loaded."),
        ("SDs", "With n - 1; missing below two values."),
    ]


def _with_volume(table: pd.DataFrame, volume: str) -> pd.DataFrame:
    out = table.copy()
    out.insert(0, "Volume", volume)
    return out


def table_to_csv(table: pd.DataFrame, volume: str = "") -> str:
    """A table as CSV text with a ``Volume`` column first (IDs are numbered per
    volume), numbers to 6 significant digits."""
    return _with_volume(table, volume).to_csv(index=False, lineterminator="\n", float_format="%.6g")


def coupling_to_xlsx(c: Coupling, *, made: Sequence[tuple[str, str]] = ()) -> bytes:
    """Every table in one workbook: Cells, Pairs, Groups, Clusters and About."""
    sheets = {
        "Cells": c.cells,
        "Pairs": c.pairs,
        "Groups": group_pairs(c),
        "Clusters": clusters(c),
        "About": pd.DataFrame([*made, *about_lines(c)], columns=["Item", "What it is"]),
    }
    buffer = io.BytesIO()
    with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
        for name, frame in sheets.items():
            shown = frame if name == "About" else _with_volume(frame, c.volume)
            shown.to_excel(writer, sheet_name=name, index=False)
    return buffer.getvalue()


def pajek_text(c: Coupling) -> str:
    """The coupling graph as a Pajek ``.net``: the vertices (``c<ID>`` and the
    label), then one undirected ``*Edges`` line per coupled pair, weighted by its
    gap junctions."""
    graph = coupling_graph(c)
    ids = sorted(int(n) for n in graph.nodes)
    index = {node: k + 1 for k, node in enumerate(ids)}
    lines = [f"*Vertices {len(ids)}"]
    for node in ids:
        name = f"c{node} {graph.nodes[node]['label']}".strip().replace('"', "'")
        lines.append(f'{index[node]} "{name}"')
    lines.append("*Edges")
    for a, b, data in sorted(graph.edges(data=True), key=lambda e: (index[int(e[0])], index[int(e[1])])):
        first, second = sorted((index[int(a)], index[int(b)]))
        lines.append(f"{first} {second} {int(data['weight'])}")
    return "\n".join(lines) + "\n"

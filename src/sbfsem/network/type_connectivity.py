"""Connectivity by cell type among the loaded cells and their partners (2.107.0;
the analysis plan's B1 to B3, ``docs/context/analysis-gaps-plan-2026-12-15.md``).

What large connectomes report beside each cell's composition: how often cells of
one type connect to cells of another, with how many synapses, what share of the
target's input that is, how many cells of one type converge on one cell of
another, and which presynaptic cells two cells share.

**Where the numbers come from.**  A loaded cell's synapses are all known: every
input and output, each linked (or not) to a partner.  A partner that is not
loaded is known only through its synapses with the loaded cells.  So every
number here is about connections that touch a loaded cell, and the tables never
say anything about two cells of which neither is loaded.

**A connection** is an ordered pair of cells, presynaptic to postsynaptic, with
at least one chemical synapse between them (the ``...Pre`` and ``...Post``
types: :func:`~sbfsem.analysis.composition.side_of`; gap junctions, touches and
desmosomes are not connections here).  Its synapses are counted as contacts
(:func:`~sbfsem.analysis.composition.contacts`: a synapse once per partner) on
the target when the target is loaded, since its input is what the input
fraction divides by, and on the source otherwise.  A cell's synapses onto
itself (autapses) are counted per cell and are no connection.

**A threshold** of *k* synapses keeps the connections of at least *k*: a single
contact may be an annotation error, and large-scale papers show how their
results move with it.  Every table takes it; the input a fraction divides by
stays every input of the target.

**The type pairs** (:func:`type_pairs`), for presynaptic group X and
postsynaptic group Y, the groups being the partner classes or labels of
:mod:`~sbfsem.analysis.composition` (the label map applies to the loaded cells'
own labels too):

``Connections``, ``Synapses``, ``SynapsesPerConnection_*``
    Every connection from an X cell to a Y cell that touches a loaded cell.
``PairsTested``, ``PairsConnected``, ``ConnectionProbability``
    Only where both cells are loaded can one tell that two cells are *not*
    connected, so the probability is over the ordered pairs of distinct loaded
    cells, X then Y: ``PairsConnected / PairsTested``.
``InputFraction_*``
    Over the loaded Y cells with any input: the share of each one's input
    contacts (every one, linked or not) that comes from X cells.
``Convergence_*``
    Over the loaded Y cells: how many X cells each one receives connections from.
``Divergence_*``
    Over the loaded X cells: how many Y cells each one makes connections onto.

SDs are with n - 1, and missing (NaN) below two values.  No MATLAB function
computed any of this.
"""

from __future__ import annotations

import io
import itertools
from collections import Counter
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from ..analysis.composition import (
    NO_LABEL,
    UNIDENTIFIED,
    classify_partner,
    contacts,
    normalize_label_map,
)

__all__ = [
    "GROUPINGS",
    "METRICS",
    "CELL_COLUMNS",
    "CONNECTION_COLUMNS",
    "PAIR_COLUMNS",
    "JACCARD_COLUMNS",
    "LoadedCell",
    "TypeConnectivity",
    "group_of",
    "type_connectivity",
    "type_pairs",
    "group_order",
    "connection_histogram",
    "shared_partners",
    "partner_summary",
    "jaccard",
    "about_lines",
    "table_to_csv",
    "type_connectivity_to_xlsx",
]

#: How cells are grouped: the composition's groupings that belong to a cell.
GROUPINGS: dict[str, str] = {
    "class": "Class (GC, AC, BC, HC, PR from the label's words, or your label map)",
    "label": "Label, as written in Viking",
}

#: Each type pair's numbers, by the column that holds them, and what they are.
METRICS: dict[str, str] = {
    "Synapses": "Synapses from X cells onto Y cells, over every connection that touches a loaded cell.",
    "Connections": "Connected pairs of cells, X onto Y, that touch a loaded cell.",
    "SynapsesPerConnection_mean": "Synapses per connection, the mean over those connections.",
    "ConnectionProbability": "Of the ordered pairs of distinct loaded cells, an X cell then a Y cell, "
                             "the share that are connected. Only between two loaded cells can one tell "
                             "that they are not connected.",
    "InputFraction_mean": "Over the loaded Y cells with input: the share of each one's input contacts "
                          "(all, linked or not) from X cells, the mean.",
    "Convergence_mean": "Over the loaded Y cells: the X cells each receives connections from, the mean.",
    "Divergence_mean": "Over the loaded X cells: the Y cells each makes connections onto, the mean.",
}

#: One row per loaded cell.
CELL_COLUMNS = ["CellID", "Label", "Group", "Inputs", "InputsLinked", "Outputs", "OutputsLinked", "Autapses"]

#: One row per connection.
CONNECTION_COLUMNS = [
    "PreID", "PreLabel", "PreGroup", "PreLoaded",
    "PostID", "PostLabel", "PostGroup", "PostLoaded",
    "Synapses", "CountedOn", "Types", "PostInputs", "InputFraction",
]

#: One row per (presynaptic group, postsynaptic group).
PAIR_COLUMNS = [
    "PreGroup", "PostGroup", "Connections", "Synapses",
    "SynapsesPerConnection_mean", "SynapsesPerConnection_sd", "SynapsesPerConnection_median",
    "SynapsesPerConnection_max",
    "PairsTested", "PairsConnected", "ConnectionProbability",
    "InputFraction_mean", "InputFraction_sd", "InputFraction_n",
    "Convergence_mean", "Convergence_sd", "Convergence_n",
    "Divergence_mean", "Divergence_sd", "Divergence_n",
]

#: One row per pair of loaded cells.
JACCARD_COLUMNS = ["CellA", "CellB", "Shared", "PartnersA", "PartnersB", "Union", "Jaccard"]

_SIDES = ("input", "output")


@dataclass(frozen=True)
class LoadedCell:
    """A loaded cell: its Structure ID, its own label and its link table
    (:func:`~sbfsem.network.links.all_linked_neurons` or
    :func:`~sbfsem.network.links.link_report`)."""

    id: int
    label: str
    links: pd.DataFrame


@dataclass
class TypeConnectivity:
    """The loaded cells (:data:`CELL_COLUMNS`) and every connection that touches
    one (:data:`CONNECTION_COLUMNS`), grouped by ``group_by``."""

    cells: pd.DataFrame
    connections: pd.DataFrame
    group_by: str = "class"
    volume: str = ""
    attrs: dict = field(default_factory=dict)

    @property
    def loaded(self) -> list[int]:
        return [int(i) for i in self.cells["CellID"]]

    @classmethod
    def from_rows(cls, cells, connections, *, group_by: str = "class", volume: str = "") -> TypeConnectivity:
        """The two tables from their rows (dicts by column), as the page sends them back."""
        if group_by not in GROUPINGS:
            raise ValueError(f"group_by must be one of {sorted(GROUPINGS)}, not {group_by!r}")
        cell_table = pd.DataFrame(list(cells), columns=CELL_COLUMNS)
        table = pd.DataFrame(list(connections), columns=CONNECTION_COLUMNS)
        for column in ("CellID", "Inputs", "InputsLinked", "Outputs", "OutputsLinked", "Autapses"):
            cell_table[column] = cell_table[column].astype(int)
        for column in ("PreID", "PostID", "Synapses"):
            table[column] = table[column].astype(int)
        for column in ("PreLoaded", "PostLoaded"):
            table[column] = table[column].astype(bool)
        for column in ("PostInputs", "InputFraction"):
            table[column] = pd.to_numeric(table[column], errors="coerce").astype(float)
        if cell_table["CellID"].duplicated().any():
            raise ValueError("a cell is given twice")
        return cls(cells=cell_table, connections=table, group_by=group_by, volume=volume)


# -- groups ---------------------------------------------------------------------
def _clean(label) -> str:
    if label is None or (isinstance(label, float) and np.isnan(label)) or label is pd.NA:
        return ""
    return " ".join(str(label).split())


def group_of(label, group_by: str = "class", label_map: Mapping[str, str] | None = None) -> str:
    """A cell's group from its label: its class (the label map's, else the label's
    words; :data:`~sbfsem.analysis.composition.UNCLASSIFIED` when they name none)
    or the label as written.  ``label_map`` is
    :func:`~sbfsem.analysis.composition.normalize_label_map`'s output."""
    if group_by not in GROUPINGS:
        raise ValueError(f"group_by must be one of {sorted(GROUPINGS)}, not {group_by!r}")
    text = _clean(label)
    if group_by == "label":
        return text or NO_LABEL
    return classify_partner(text, label_map)


def _types_text(counter: Counter) -> str:
    return "; ".join(f"{name} {n}" for name, n in sorted(counter.items(), key=lambda kv: (-kv[1], kv[0])))


# -- the connections ------------------------------------------------------------
def type_connectivity(cells: Sequence[LoadedCell], *, group_by: str = "class",
                      label_map=None, volume: str = "") -> TypeConnectivity:
    """Every connection that touches one of ``cells``, with each end's group.

    A connection's synapses are counted on its target when the target is loaded
    and lists them, and on its source otherwise (``CountedOn``); a target's
    ``PostInputs`` is every input contact it has, linked or not, and
    ``InputFraction`` the connection's share of it."""
    if group_by not in GROUPINGS:
        raise ValueError(f"group_by must be one of {sorted(GROUPINGS)}, not {group_by!r}")
    mapping = normalize_label_map(label_map)
    own_label = {int(c.id): _clean(c.label) for c in cells}
    if len(own_label) != len(cells):
        raise ValueError("a cell is given twice")
    labels: dict[int, str] = {}
    on_post: dict[tuple[int, int], Counter] = {}
    on_pre: dict[tuple[int, int], Counter] = {}
    cell_rows = []
    for cell in cells:
        cid = int(cell.id)
        sides = {side: contacts(cell.links, side=side, label_map=mapping) for side in _SIDES}
        autapses = 0
        for side, frame in sides.items():
            target = on_post if side == "input" else on_pre
            for pid, label, name in zip(frame["PartnerID"], frame["PartnerLabel"], frame["SynapseName"],
                                        strict=True):
                if pd.isna(pid):
                    continue
                pid = int(pid)
                if pid == cid:
                    if side == "input":
                        autapses += 1
                    continue
                labels.setdefault(pid, _clean(label))
                key = (pid, cid) if side == "input" else (cid, pid)
                target.setdefault(key, Counter())[str(name)] += 1
        inputs, outputs = sides["input"], sides["output"]
        cell_rows.append({
            "CellID": cid, "Label": own_label[cid],
            "Group": group_of(own_label[cid], group_by, mapping),
            "Inputs": int(len(inputs)), "InputsLinked": int(inputs["PartnerID"].notna().sum()),
            "Outputs": int(len(outputs)), "OutputsLinked": int(outputs["PartnerID"].notna().sum()),
            "Autapses": autapses,
        })
    cell_table = pd.DataFrame(cell_rows, columns=CELL_COLUMNS)
    labels.update(own_label)
    inputs_of = dict(zip(cell_table["CellID"], cell_table["Inputs"], strict=True))
    groups = {cid: group_of(text, group_by, mapping) for cid, text in labels.items()}

    rows = []
    for pre, post in sorted(set(on_post) | set(on_pre)):
        if post in own_label and (pre, post) in on_post:
            counter, counted = on_post[(pre, post)], "post"
        else:
            counter, counted = on_pre[(pre, post)], "pre"
        n = int(sum(counter.values()))
        total = inputs_of.get(post)
        rows.append({
            "PreID": pre, "PreLabel": labels.get(pre, ""), "PreGroup": groups.get(pre, NO_LABEL),
            "PreLoaded": pre in own_label,
            "PostID": post, "PostLabel": labels.get(post, ""), "PostGroup": groups.get(post, NO_LABEL),
            "PostLoaded": post in own_label,
            "Synapses": n, "CountedOn": counted, "Types": _types_text(counter),
            "PostInputs": np.nan if total is None else float(total),
            "InputFraction": np.nan if not total else n / float(total),
        })
    table = pd.DataFrame(rows, columns=CONNECTION_COLUMNS)
    return TypeConnectivity(cells=cell_table, connections=table, group_by=group_by, volume=volume,
                            attrs={"label_map": mapping})




# -- the type pairs -------------------------------------------------------------
def _kept(tc: TypeConnectivity, threshold: int) -> pd.DataFrame:
    if int(threshold) < 1:
        raise ValueError("the threshold is at least one synapse")
    table = tc.connections
    return table[table["Synapses"] >= int(threshold)]


def group_order(tc: TypeConnectivity) -> list[str]:
    """The groups as the tables list them: those of the loaded cells first, then
    by synapses (every connection's), the unknown groups last."""
    table = tc.connections
    weight: Counter = Counter()
    for column in ("PreGroup", "PostGroup"):
        for name, n in zip(table[column], table["Synapses"], strict=True):
            weight[str(name)] += int(n)
    loaded = list(dict.fromkeys(str(g) for g in tc.cells["Group"]))
    names = set(weight) | set(loaded)
    known_loaded = [g for g in loaded if g not in UNIDENTIFIED]
    rest = sorted((g for g in names if g not in UNIDENTIFIED and g not in known_loaded),
                  key=lambda g: (-weight[g], g))
    return known_loaded + rest + [g for g in UNIDENTIFIED if g in names]


def _stats(values) -> tuple[float, float, int]:
    arr = np.asarray(list(values), dtype=float)
    n = int(arr.size)
    if not n:
        return np.nan, np.nan, 0
    return float(arr.mean()), float(arr.std(ddof=1)) if n > 1 else np.nan, n


def type_pairs(tc: TypeConnectivity, *, threshold: int = 1) -> pd.DataFrame:
    """One row per presynaptic and postsynaptic group (:data:`PAIR_COLUMNS`) for
    every pair with a connection at any threshold or with loaded cells on both
    sides, so the rows stay put as the threshold moves."""
    every = tc.connections
    kept = _kept(tc, threshold)
    order = {g: k for k, g in enumerate(group_order(tc))}
    group_of_cell = dict(zip(tc.cells["CellID"].astype(int), tc.cells["Group"].astype(str), strict=True))
    loaded_by_group: dict[str, list[int]] = {}
    for cid, g in group_of_cell.items():
        loaded_by_group.setdefault(g, []).append(cid)
    inputs = dict(zip(tc.cells["CellID"].astype(int), tc.cells["Inputs"].astype(int), strict=True))
    pairs = set(zip(every["PreGroup"].astype(str), every["PostGroup"].astype(str), strict=True))
    pairs |= {(a, b) for a in loaded_by_group for b in loaded_by_group}
    rows = []
    for pre_group, post_group in sorted(pairs, key=lambda p: (order.get(p[0], 1e9), order.get(p[1], 1e9))):
        sel = kept[(kept["PreGroup"] == pre_group) & (kept["PostGroup"] == post_group)]
        per = sel["Synapses"].to_numpy(dtype=float)
        mean, sd, _n = _stats(per)
        pre_cells = loaded_by_group.get(pre_group, [])
        post_cells = loaded_by_group.get(post_group, [])
        tested = len(pre_cells) * len(post_cells) - len(set(pre_cells) & set(post_cells))
        connected = int((sel["PreLoaded"].astype(bool) & sel["PostLoaded"].astype(bool)).sum())
        into = sel.groupby("PostID")
        from_x = into["Synapses"].sum().to_dict()
        senders = into["PreID"].nunique().to_dict()
        targets = sel.groupby("PreID")["PostID"].nunique().to_dict()
        fractions = [from_x.get(c, 0) / inputs[c] for c in post_cells if inputs.get(c, 0) > 0]
        frac = _stats(fractions)
        conv = _stats([senders.get(c, 0) for c in post_cells])
        div = _stats([targets.get(c, 0) for c in pre_cells])
        rows.append({
            "PreGroup": pre_group, "PostGroup": post_group,
            "Connections": int(len(sel)), "Synapses": int(per.sum()),
            "SynapsesPerConnection_mean": mean, "SynapsesPerConnection_sd": sd,
            "SynapsesPerConnection_median": float(np.median(per)) if per.size else np.nan,
            "SynapsesPerConnection_max": float(per.max()) if per.size else np.nan,
            "PairsTested": int(tested), "PairsConnected": connected,
            "ConnectionProbability": connected / tested if tested else np.nan,
            "InputFraction_mean": frac[0], "InputFraction_sd": frac[1], "InputFraction_n": frac[2],
            "Convergence_mean": conv[0], "Convergence_sd": conv[1], "Convergence_n": conv[2],
            "Divergence_mean": div[0], "Divergence_sd": div[1], "Divergence_n": div[2],
        })
    out = pd.DataFrame(rows, columns=PAIR_COLUMNS)
    out.attrs["threshold"] = int(threshold)
    return out


def connection_histogram(tc: TypeConnectivity, *, pre_group: str | None = None,
                         post_group: str | None = None, threshold: int = 1) -> pd.DataFrame:
    """How many connections (``Connections``) have each number of synapses
    (``Synapses``), from ``threshold`` to the most, for one type pair (or any)."""
    sel = _kept(tc, threshold)
    if pre_group is not None:
        sel = sel[sel["PreGroup"] == pre_group]
    if post_group is not None:
        sel = sel[sel["PostGroup"] == post_group]
    if sel.empty:
        return pd.DataFrame({"Synapses": pd.Series(dtype=int), "Connections": pd.Series(dtype=int)})
    counts = sel["Synapses"].value_counts()
    values = np.arange(int(threshold), int(sel["Synapses"].max()) + 1)
    return pd.DataFrame({"Synapses": values, "Connections": [int(counts.get(v, 0)) for v in values]})


# -- shared partners -------------------------------------------------------------
def _partner_sets(tc: TypeConnectivity, side: str, threshold: int,
                  partner_group: str | None) -> dict[int, dict[int, int]]:
    if side not in _SIDES:
        raise ValueError(f"side must be one of {list(_SIDES)}, not {side!r}")
    kept = _kept(tc, threshold)
    own, other, other_group = (("PostID", "PreID", "PreGroup") if side == "input"
                               else ("PreID", "PostID", "PostGroup"))
    if partner_group:
        kept = kept[kept[other_group] == partner_group]
    sets: dict[int, dict[int, int]] = {cid: {} for cid in tc.loaded}
    for cid, pid, n in zip(kept[own], kept[other], kept["Synapses"], strict=True):
        if int(cid) in sets:
            sets[int(cid)][int(pid)] = int(n)
    return sets


def shared_partners(tc: TypeConnectivity, *, side: str = "input", threshold: int = 1,
                    partner_group: str | None = None, min_cells: int = 2) -> pd.DataFrame:
    """The partners at least ``min_cells`` loaded cells share on ``side``
    (``input``: the cells presynaptic to them; ``output``: their targets), of
    ``partner_group`` if one is named: each one's ``SharedBy`` (loaded cells),
    ``Synapses`` in all, and a ``c<id>`` column per loaded cell with its synapses
    from (or onto) that partner."""
    sets = _partner_sets(tc, side, threshold, partner_group)
    other, other_label, other_group, other_loaded = (
        ("PreID", "PreLabel", "PreGroup", "PreLoaded") if side == "input"
        else ("PostID", "PostLabel", "PostGroup", "PostLoaded"))
    about = {int(r[other]): (r[other_label], r[other_group], bool(r[other_loaded]))
             for _, r in tc.connections.iterrows()}
    sharing: Counter = Counter()
    for partners in sets.values():
        sharing.update(partners.keys())
    columns = ["PartnerID", "PartnerLabel", "PartnerGroup", "PartnerLoaded", "SharedBy", "Synapses",
               *[f"c{cid}" for cid in sets]]
    rows = []
    for pid, n_cells in sharing.items():
        if n_cells < int(min_cells):
            continue
        label, group, loaded = about.get(pid, ("", NO_LABEL, False))
        counts = [sets[cid].get(pid, 0) for cid in sets]
        rows.append([pid, label, group, loaded, int(n_cells), int(sum(counts)), *counts])
    out = pd.DataFrame(rows, columns=columns)
    if not out.empty:
        out = out.sort_values(["SharedBy", "Synapses", "PartnerID"], ascending=[False, False, True],
                              kind="stable").reset_index(drop=True)
    out.attrs.update(side=side, threshold=int(threshold), partner_group=partner_group or "")
    return out


def partner_summary(tc: TypeConnectivity, *, side: str = "input", threshold: int = 1,
                    partner_group: str | None = None) -> dict[str, float | int]:
    """Every partner cell on ``side`` (of ``partner_group``, if named): how many
    there are (``n``), how many two or more loaded cells share (``shared``), and
    each one's synapses onto (or from) the loaded cells together: ``mean``,
    ``sd`` (n - 1), ``median`` and ``max``.  Papers that pool a few cells report
    this ("3.28 ± 2.64 ribbon synapses from each S-ON BC, n = 43", over two cells)."""
    table = shared_partners(tc, side=side, threshold=threshold, partner_group=partner_group, min_cells=1)
    totals = table["Synapses"].to_numpy(dtype=float)
    mean, sd, n = _stats(totals)
    return {"n": n, "shared": int((table["SharedBy"] >= 2).sum()), "mean": mean, "sd": sd,
            "median": float(np.median(totals)) if n else np.nan,
            "max": float(totals.max()) if n else np.nan}


def jaccard(tc: TypeConnectivity, *, side: str = "input", threshold: int = 1,
            partner_group: str | None = None) -> pd.DataFrame:
    """For each pair of loaded cells, their partner cells on ``side`` shared and
    in all, and the Jaccard index: shared over the union (NaN when both have none)."""
    sets = _partner_sets(tc, side, threshold, partner_group)
    rows = []
    for a, b in itertools.combinations(sets, 2):
        pa, pb = set(sets[a]), set(sets[b])
        union = len(pa | pb)
        shared = len(pa & pb)
        rows.append({"CellA": a, "CellB": b, "Shared": shared, "PartnersA": len(pa),
                     "PartnersB": len(pb), "Union": union,
                     "Jaccard": shared / union if union else np.nan})
    out = pd.DataFrame(rows, columns=JACCARD_COLUMNS)
    out.attrs.update(side=side, threshold=int(threshold), partner_group=partner_group or "")
    return out


# -- files ---------------------------------------------------------------------
def about_lines(tc: TypeConnectivity, *, threshold: int, side: str = "input",
                partner_group: str | None = None, min_cells: int = 2) -> list[tuple[str, str]]:
    """What each table holds and how it was counted, for a file's About sheet."""
    n = len(tc.cells)
    lines = [
        ("Volume", tc.volume),
        ("Loaded cells", f"{n}: " + ", ".join(f"c{c}" for c in tc.loaded)),
        ("Grouping", GROUPINGS[tc.group_by]),
        ("Threshold", f"A connection has at least {int(threshold)} synapse{'s' if int(threshold) != 1 else ''} "
                      "(contacts: a synapse once per partner). The input a fraction divides by is every "
                      "input contact of the target, at any threshold."),
        ("Connections", "Every ordered pair of cells, presynaptic then postsynaptic, with a chemical synapse "
                        "between them, of which at least one is loaded. Counted on the target when it is loaded, "
                        "on the source otherwise (CountedOn). Gap junctions, touches and desmosomes are not "
                        "counted; a cell's synapses onto itself are its Autapses."),
        ("What is not known", "A partner that is not loaded is known only through its synapses with the "
                              "loaded cells: nothing here is about two cells of which neither is loaded."),
    ]
    lines += list(METRICS.items())
    lines += [
        ("SDs", "With n - 1; missing below two values. _n is how many cells a mean is over."),
        ("Shared partners", f"Partner cells on the {side} side of at least {int(min_cells)} loaded "
                            f"cell{'s' if int(min_cells) != 1 else ''}"
                            + (f", of {partner_group}" if partner_group else "")
                            + "; each loaded cell's synapses from or onto each."),
        ("Jaccard", "For two loaded cells, the partner cells they share over all the partner cells "
                    "either has, on the same side and at the same threshold."),
    ]
    return lines


def _with_volume(table: pd.DataFrame, volume: str) -> pd.DataFrame:
    """The table with the volume named on every row: IDs are numbered per volume."""
    out = table.copy()
    out.insert(0, "Volume", volume)
    return out


def table_to_csv(table: pd.DataFrame, volume: str = "") -> str:
    """A table as CSV text with a ``Volume`` column first, numbers to 6 significant digits."""
    return _with_volume(table, volume).to_csv(index=False, lineterminator="\n", float_format="%.6g")


def type_connectivity_to_xlsx(tc: TypeConnectivity, *, threshold: int = 1, side: str = "input",
                              partner_group: str | None = None, min_cells: int = 2,
                              made: Sequence[tuple[str, str]] = ()) -> bytes:
    """Every table in one workbook: Type pairs, Connections, Shared partners,
    Jaccard, Cells and About."""
    sheets = {
        "Type pairs": type_pairs(tc, threshold=threshold),
        "Connections": _kept(tc, threshold),
        "Shared partners": shared_partners(tc, side=side, threshold=threshold, partner_group=partner_group,
                                           min_cells=min_cells),
        "Jaccard": jaccard(tc, side=side, threshold=threshold, partner_group=partner_group),
        "Cells": tc.cells,
        "About": pd.DataFrame([*made, *about_lines(tc, threshold=threshold, side=side,
                                                    partner_group=partner_group, min_cells=min_cells)],
                              columns=["Item", "What it is"]),
    }
    buffer = io.BytesIO()
    with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
        for name, frame in sheets.items():
            shown = frame if name == "About" else _with_volume(frame, tc.volume)
            shown.to_excel(writer, sheet_name=name, index=False)
    return buffer.getvalue()

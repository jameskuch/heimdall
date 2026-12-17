"""How complete a cell's tracing is, and which of its synapses to check
(the analysis plan's D4 and D2).

**Tips** (D4).  A tip is an annotation of the cell linked to one other or to
none, the soma left out (its largest annotation, and any tip at least
:data:`MIN_SOMA_UM` across: the top or bottom section of a soma).  Viking tags a tip *Terminal*
(the process really ends there) or *OffEdge* (it leaves the volume or the
traced region); an untagged tip is *open*: not finished, or not said to be.
A tip tagged both is counted OffEdge.  :func:`edge_text` writes the counts as
the one line every export of the cell carries.

**Attachment** (D4).  Each synapse is attached to a partner *with a soma in
the volume* (its largest annotation at least :data:`MIN_SOMA_UM` across, the
rule of :mod:`~sbfsem.analysis.mosaic` and :mod:`~sbfsem.analysis.density`),
to a partner *without one* (a fragment, or a cell whose soma lies past the
volume's edge), or to *nothing* (unlinked).  A synapse with several partners
counts once, as the best attached of them.

**Synapse check** (D2), a list like the Skeleton check's, one row per synapse
and problem:

- ``one-section``: drawn in fewer than ``min_sections`` sections (the papers
  ask for two at least);
- ``far``: none of its annotations within ``max_gap_um`` of the cell's own
  annotations (the gap to an annotation's edge in its section, and along Z);
- ``duplicate``: another of the cell's synapses with the same partner within
  ``duplicate_um`` (or, both unlinked, of the same type);
- ``unlinked``: linked to no partner.

The thresholds are the lab's to choose; the defaults are :data:`CHECK_DEFAULTS`.
"""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
from typing import Any

import numpy as np
import pandas as pd
from scipy.spatial import cKDTree

from ..network.links import label_details_by_id
from .composition import link_sides, side_of
from .synapse_distance import synapse_name

__all__ = [
    "ATTACHMENT_COLUMNS", "ATTACHMENTS", "CHECK_COLUMNS", "CHECK_DEFAULTS", "CHECK_KINDS",
    "MIN_SOMA_UM", "TIP_COLUMNS", "TIP_KINDS", "Completeness", "SynapseCheck", "Tips",
    "attachment", "check_synapses", "completeness", "completeness_to_xlsx", "edge_text", "tips",
]

#: A soma is at least this wide, µm (the mosaic's and the density card's rule).
MIN_SOMA_UM = 5.0
TIP_KINDS = ("Terminal", "OffEdge", "open")
#: What a synapse is attached to, best first.
ATTACHMENTS: dict[str, str] = {
    "soma": "a partner with its soma in the volume",
    "no-soma": "a partner without a soma here: a fragment, or a cell whose soma is outside",
    "none": "no partner: unlinked",
}
CHECK_KINDS: dict[str, str] = {
    "one-section": "drawn in fewer sections than asked",
    "far": "no annotation of the cell nearby",
    "duplicate": "another synapse to the same partner at the same place",
    "unlinked": "linked to no partner",
}
CHECK_DEFAULTS: dict[str, float] = {"min_sections": 2, "max_gap_um": 1.0, "duplicate_um": 0.1}

TIP_COLUMNS = ["Volume", "CellID", "LocationID", "Kind", "Section", "X_um", "Y_um", "Z_um"]
ATTACHMENT_COLUMNS = ["Volume", "CellID", "Side", "Synapses", "WithSoma", "WithoutSoma", "Unlinked",
                      "WithSoma_pct", "WithoutSoma_pct", "Unlinked_pct", "Partners", "PartnersWithSoma"]
CHECK_COLUMNS = ["Volume", "CellID", "Kind", "Problem", "SynapseID", "LocationID", "SynapseType",
                 "SynapseName", "LabelDetails", "PartnerIDs", "Value", "Section", "X_um", "Y_um", "Z_um"]


# -- tips -----------------------------------------------------------------------
@dataclass
class Tips:
    n: int
    counts: dict[str, int]
    #: Terminal or OffEdge tags on annotations that are not tips (mid-process).
    tagged_not_tips: int
    soma_location: int | None
    table: pd.DataFrame = field(repr=False)

    def share(self, kind: str) -> float:
        return 100.0 * self.counts.get(kind, 0) / self.n if self.n else float("nan")


def tips(neuron) -> Tips:
    """The cell's tips, each Terminal, OffEdge or open (module docstring)."""
    nodes = neuron.get_cell_nodes()
    if nodes.empty:
        empty = pd.DataFrame(columns=TIP_COLUMNS)
        return Tips(0, dict.fromkeys(TIP_KINDS, 0), 0, None, empty)
    graph = neuron.graph()
    soma = neuron.soma_row
    soma_id = int(soma["ID"].iloc[0]) if not soma.empty else None
    indexed = nodes.set_index("ID")
    terminal = indexed["Terminal"].astype(bool) if "Terminal" in indexed else pd.Series(False, indexed.index)
    off_edge = indexed["OffEdge"].astype(bool) if "OffEdge" in indexed else pd.Series(False, indexed.index)
    rows = []
    tip_ids = set()
    for node in indexed.index:
        node = int(node)
        if node == soma_id or (graph.degree(node) if node in graph else 0) > 1:
            continue
        if 2 * float(indexed.at[node, "Rum"]) >= MIN_SOMA_UM:   # a soma's top or bottom section
            continue
        tip_ids.add(node)
        kind = "OffEdge" if off_edge.get(node, False) else "Terminal" if terminal.get(node, False) else "open"
        row = indexed.loc[node]
        rows.append({"Volume": str(neuron.source), "CellID": int(neuron.id), "LocationID": node, "Kind": kind,
                     "Section": int(row["Z"]), "X_um": float(row["Xum"]), "Y_um": float(row["Yum"]),
                     "Z_um": float(row["Zum"])})
    table = pd.DataFrame(rows, columns=TIP_COLUMNS)
    counts = Counter(table["Kind"])
    tagged = set(indexed.index[terminal | off_edge].astype(int))
    return Tips(len(table), {k: int(counts.get(k, 0)) for k in TIP_KINDS}, len(tagged - tip_ids), soma_id,
                table)


def edge_text(neuron) -> str:
    """The cell's tips in one line, for every export's header: ``"120 tips: 30
    Terminal (25 %), 12 OffEdge (10 %), 78 open (65 %)"``; ``""`` without any."""
    return _edge_line(tips(neuron))


# -- attachment -----------------------------------------------------------------
def _partners(links: pd.DataFrame | None) -> dict[int, set[int]]:
    """Synapse ID -> its partner cells' IDs (empty for an unlinked synapse).

    The glial cell a synapse is linked to through a Glial Adjacency is no partner
    of it (2.163.0): a ribbon linked to a Müller cell alone is unlinked.  A glial
    cell's own Glial Adjacency has the neuron as its partner."""
    out: dict[int, set[int]] = {}
    if links is None or links.empty:
        return out
    glial = link_sides(links) == "glial"
    for row, contact in zip(links.itertuples(index=False), glial, strict=True):
        partners = out.setdefault(int(row.SynapseID), set())
        if contact and side_of(row.SynapseType) != "glial":
            continue
        if not pd.isna(row.NeuronID):
            partners.add(int(row.NeuronID))
    return out


def attachment(neuron, links: pd.DataFrame, with_soma: set[int]) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Per side (input, output, other, glial and all), how many synapses are attached to
    a partner with a soma, one without, or nothing; and a row per synapse.

    ``links`` is the cell's link table (:func:`~sbfsem.network.links.all_linked_neurons`),
    ``with_soma`` the partners whose largest annotation is a soma."""
    partners = _partners(links)
    details = label_details_by_id(neuron)
    kinds = {}
    if links is not None and not links.empty:
        kinds = dict(zip(links["SynapseID"].astype(int), links["SynapseType"].astype(str), strict=False))
    per_synapse = []
    for sid, cells in sorted(partners.items()):
        best = "soma" if cells & with_soma else "no-soma" if cells else "none"
        per_synapse.append({"SynapseID": sid, "SynapseType": kinds.get(sid, ""),
                            "LabelDetails": details.get(sid, ""),
                            "Side": side_of(kinds.get(sid, "")), "Attachment": best,
                            "PartnerIDs": "; ".join(str(c) for c in sorted(cells))})
    synapses = pd.DataFrame(per_synapse, columns=["SynapseID", "SynapseType", "LabelDetails", "Side",
                                                  "Attachment", "PartnerIDs"])
    rows = []
    for side in ("input", "output", "other", "glial", "all"):
        part = synapses if side == "all" else synapses[synapses["Side"] == side]
        n = len(part)
        count = Counter(part["Attachment"])
        cells = set().union(*(partners[s] for s in part["SynapseID"])) if n else set()

        def pct(k: str, n: int = n, count: Counter = count) -> float:
            return 100.0 * count.get(k, 0) / n if n else float("nan")

        rows.append({"Volume": str(neuron.source), "CellID": int(neuron.id), "Side": side, "Synapses": n,
                     "WithSoma": count.get("soma", 0), "WithoutSoma": count.get("no-soma", 0),
                     "Unlinked": count.get("none", 0), "WithSoma_pct": pct("soma"),
                     "WithoutSoma_pct": pct("no-soma"), "Unlinked_pct": pct("none"),
                     "Partners": len(cells), "PartnersWithSoma": len(cells & with_soma)})
    return pd.DataFrame(rows, columns=ATTACHMENT_COLUMNS), synapses


@dataclass
class Completeness:
    volume: str
    cell_id: int
    label: str
    tips: Tips
    attachment: pd.DataFrame
    synapses: pd.DataFrame = field(repr=False)
    with_soma: frozenset[int] = frozenset()
    min_soma_um: float = MIN_SOMA_UM

    def summary(self) -> dict[str, Any]:
        t = self.tips
        whole = self.attachment[self.attachment["Side"] == "all"].iloc[0].to_dict()
        return {
            "tips": t.n, **{f"tips_{k.lower()}": t.counts[k] for k in TIP_KINDS},
            **{f"tips_{k.lower()}_pct": t.share(k) for k in TIP_KINDS},
            "tagged_not_tips": t.tagged_not_tips, "edge": _edge_line(t),
            "synapses": int(whole["Synapses"]), "with_soma_pct": whole["WithSoma_pct"],
            "without_soma_pct": whole["WithoutSoma_pct"], "unlinked_pct": whole["Unlinked_pct"],
            "min_soma_um": self.min_soma_um,
        }


def _edge_line(t: Tips) -> str:
    if not t.n:
        return ""
    parts = ", ".join(f"{t.counts[k]} {k} ({t.share(k):.0f} %)" for k in TIP_KINDS)
    return f"{t.n} tip{'s' if t.n != 1 else ''}: {parts}"


def completeness(neuron, links: pd.DataFrame, with_soma) -> Completeness:
    """Tips and attachment of one cell (module docstring)."""
    table, synapses = attachment(neuron, links, {int(i) for i in with_soma})
    return Completeness(str(neuron.source), int(neuron.id), str(getattr(neuron, "label", "") or ""),
                        tips(neuron), table, synapses, frozenset(int(i) for i in with_soma))


def completeness_to_xlsx(c: Completeness, *, made=()) -> bytes:
    """Summary, Tips, Attachment, Synapses and About sheets."""
    import io

    s = c.summary()
    summary = pd.DataFrame([
        ("Volume", c.volume), ("CellID", c.cell_id), ("Label", c.label),
        ("Tips", s["tips"]), *[(f"Tips {k}", s[f"tips_{k.lower()}"]) for k in TIP_KINDS],
        *[(f"Tips {k} %", s[f"tips_{k.lower()}_pct"]) for k in TIP_KINDS],
        ("Terminal or OffEdge tags not on a tip", s["tagged_not_tips"]),
        ("Synapses", s["synapses"]), ("To a partner with a soma %", s["with_soma_pct"]),
        ("To a partner without one %", s["without_soma_pct"]), ("Unlinked %", s["unlinked_pct"]),
    ], columns=["Measure", "Value"])
    about = pd.DataFrame([
        ("Tips", "Annotations linked to one other or none, the soma's largest annotation left out. "
                 "Terminal and OffEdge are Viking's tags (both: OffEdge); open is untagged."),
        ("Attachment", f"A partner has a soma here when its largest annotation is at least "
                       f"{c.min_soma_um:g} µm across. A synapse with several partners counts once, "
                       "as the best attached."),
        ("Sides", "input: the cell is postsynaptic; output: presynaptic; other: gap junctions and "
                  "contacts with no side."),
        *[(str(k), str(v)) for k, v in made],
    ], columns=["Item", "Meaning"])
    out = io.BytesIO()
    with pd.ExcelWriter(out, engine="openpyxl") as book:
        summary.to_excel(book, sheet_name="Summary", index=False)
        c.tips.table.to_excel(book, sheet_name="Tips", index=False)
        c.attachment.to_excel(book, sheet_name="Attachment", index=False)
        c.synapses.to_excel(book, sheet_name="Synapses", index=False)
        about.to_excel(book, sheet_name="About", index=False)
    return out.getvalue()


# -- synapse check ----------------------------------------------------------------
@dataclass
class SynapseCheck:
    volume: str
    cell_id: int
    synapses: int
    thresholds: dict[str, float]
    rows: pd.DataFrame

    def counts(self) -> dict[str, int]:
        found = Counter(self.rows["Kind"])
        return {k: int(found.get(k, 0)) for k in CHECK_KINDS}

    def flagged(self) -> int:
        return int(self.rows["SynapseID"].nunique()) if len(self.rows) else 0


def _gap_to_cell(points: np.ndarray, cell: pd.DataFrame, reach: float) -> np.ndarray:
    """Each point's gap to the nearest cell annotation, µm: the distance in the
    section plane past its radius, with the Z difference; ``inf`` beyond ``reach``."""
    out = np.full(len(points), np.inf)
    if cell.empty or not len(points):
        return out
    centers = cell[["Xum", "Yum", "Zum"]].to_numpy(dtype=float)
    radii = cell["Rum"].to_numpy(dtype=float)
    tree = cKDTree(centers)
    r_max = float(np.nanmax(radii)) if len(radii) else 0.0
    for i, found in enumerate(tree.query_ball_point(points, reach + r_max)):
        if not found:
            continue
        d = centers[found] - points[i]
        plane = np.maximum(np.hypot(d[:, 0], d[:, 1]) - radii[found], 0.0)
        out[i] = float(np.min(np.hypot(plane, d[:, 2])))
    return out


def check_synapses(neuron, links: pd.DataFrame | None, *, min_sections: int = 2, max_gap_um: float = 1.0,
                   duplicate_um: float = 0.1) -> SynapseCheck:
    """The synapses to look at again (module docstring)."""
    if min_sections < 1 or max_gap_um <= 0 or duplicate_um <= 0:
        raise ValueError("min_sections must be at least 1, and both distances above 0")
    marks = neuron.get_synapse_nodes(only_unique=False)
    cell = neuron.get_cell_nodes()
    syn = getattr(neuron, "synapses", None)
    kinds: dict[int, str] = {}
    if syn is not None and len(syn):
        for sid, kind in zip(syn["ID"], syn["LocalName"] if "LocalName" in syn else syn["TypeID"], strict=True):
            kinds[int(sid)] = str(getattr(kind, "value", kind))
    if links is not None and not links.empty:
        for sid, kind in zip(links["SynapseID"].astype(int), links["SynapseType"].astype(str), strict=False):
            kinds.setdefault(sid, kind)
    partners = _partners(links)
    details = label_details_by_id(neuron)
    rows: list[dict] = []
    if marks.empty:
        return SynapseCheck(str(neuron.source), int(neuron.id), 0,
                            {"min_sections": min_sections, "max_gap_um": max_gap_um, "duplicate_um": duplicate_um},
                            pd.DataFrame(columns=CHECK_COLUMNS))
    marks = marks.sort_values(["ParentID", "ID"]).reset_index(drop=True)
    first = marks.drop_duplicates("ParentID").set_index("ParentID")

    def row(kind: str, sid: int, value, problem: str, where=None) -> None:
        at = where if where is not None else first.loc[sid]
        kind_name = kinds.get(sid, "")
        rows.append({
            "Volume": str(neuron.source), "CellID": int(neuron.id), "Kind": kind, "Problem": problem,
            "SynapseID": int(sid), "LocationID": int(at["ID"]), "SynapseType": kind_name,
            "SynapseName": synapse_name(kind_name) if kind_name else "",
            "LabelDetails": details.get(int(sid), ""),
            "PartnerIDs": "; ".join(str(c) for c in sorted(partners.get(sid, ()))),
            "Value": value, "Section": int(at["Z"]), "X_um": float(at["Xum"]), "Y_um": float(at["Yum"]),
            "Z_um": float(at["Zum"]),
        })

    # Sections.
    sections = marks.groupby("ParentID")["Z"].nunique()
    for sid, n in sections.items():
        if n < min_sections:
            row("one-section", int(sid), int(n),
                f"drawn in {n} section{'s' if n != 1 else ''}; at least {min_sections} asked")
    # Gap to the cell.
    points = marks[["Xum", "Yum", "Zum"]].to_numpy(dtype=float)
    gaps = pd.Series(_gap_to_cell(points, cell, max_gap_um), index=marks.index)
    for sid, k in gaps.groupby(marks["ParentID"]).idxmin().items():
        gap = float(gaps[k])
        if gap > max_gap_um:
            row("far", int(sid), gap if np.isfinite(gap) else None,
                f"{gap:.2f} µm from the cell's annotations, over {max_gap_um:g} µm" if np.isfinite(gap)
                else f"over {max_gap_um:g} µm from the cell's annotations", where=marks.loc[k])
    # Duplicates: two synapses, the same partner (or both unlinked, the same type), close together.
    owner = marks["ParentID"].to_numpy(dtype=np.int64)
    seen: set[tuple[int, int]] = set()
    for i, j in sorted(cKDTree(points).query_pairs(duplicate_um)):
        a, b = int(owner[i]), int(owner[j])
        if a == b or (min(a, b), max(a, b)) in seen:
            continue
        pa, pb = partners.get(a, set()), partners.get(b, set())
        same = bool(pa & pb) or (not pa and not pb and kinds.get(a) and kinds.get(a) == kinds.get(b))
        if not same:
            continue
        seen.add((min(a, b), max(a, b)))
        gap = float(np.linalg.norm(points[i] - points[j]))
        for one, other, k in ((a, b, i), (b, a, j)):
            row("duplicate", one, other, f"{gap:.3f} µm from synapse {other}, the same "
                f"{'partner' if pa & pb else 'type, both unlinked'}", where=marks.loc[k])
    # Unlinked.
    if links is not None:
        for sid in sorted(int(s) for s in first.index):
            if sid in partners and not partners[sid]:
                row("unlinked", sid, None, "linked to no partner")
    order = {k: n for n, k in enumerate(CHECK_KINDS)}
    table = pd.DataFrame(rows, columns=CHECK_COLUMNS)
    if len(table):
        table = (table.assign(_o=table["Kind"].map(order)).sort_values(["_o", "SynapseID"], kind="stable")
                 .drop(columns="_o").reset_index(drop=True))
    return SynapseCheck(str(neuron.source), int(neuron.id), int(marks["ParentID"].nunique()),
                        {"min_sections": min_sections, "max_gap_um": max_gap_um, "duplicate_um": duplicate_um},
                        table)

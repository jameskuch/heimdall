"""A cell as NEURON's ``.hoc``, and its synapses by section (the analysis plan's D5).

Each segment of :func:`sbfsem.analysis.branches.arbor` (from the soma or a
branch point to the next branch point or tip) becomes a section: ``dend[i]``,
or ``axon[i]`` past where the Branches card says the axon starts.  Its 3-D
points are the segment's annotations in µm, in the frame the cell was drawn in,
each with its annotation's diameter; a primary dendrite starts where it leaves
the soma, at its first annotation's diameter.  A child section is connected at
its 0 end to its parent's 1 end.

The soma is one section, a cylinder along X through the soma's centre, as long
as it is wide: its area is then the sphere's, 4πr², with r the soma's radius
(:class:`~sbfsem.analysis.branches.Soma`).  Annotations the soma's tree never
reaches (unlinked pieces) are left out, and the header says how many.

:func:`synapse_sections` places each synapse where the Synapse distance card
does (on the nearest link or annotation) and gives its section and position
along it, 0 to 1, for a point process: ``dend[12](0.43)``.
"""
from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import Any

import numpy as np
import pandas as pd

from ..network.links import label_details_by_id

__all__ = ["SYNAPSE_COLUMNS", "hoc_text", "section_names", "synapse_sections"]

SYNAPSE_COLUMNS = ["Volume", "CellID", "SynapseID", "LocationID", "SynapseType", "SynapseName",
                   "LabelDetails", "PartnerIDs", "Section", "X", "Region", "PathDistance_um", "NeuronPath_um",
                   "X_um", "Y_um", "Z_um"]


def section_names(tree) -> dict[int, str]:
    """Segment ID -> ``dend[i]`` or ``axon[i]``, numbered in segment order."""
    names: dict[int, str] = {}
    count = {"dend": 0, "axon": 0}
    for seg, axon in zip(tree.segments["SegmentID"], tree.segments["Axon"], strict=True):
        kind = "axon" if bool(axon) else "dend"
        names[int(seg)] = f"{kind}[{count[kind]}]"
        count[kind] += 1
    return names


def _diameters(tree, seg: int) -> list[float]:
    radius = tree.skeleton.radius
    chain = tree.chains[seg]
    out = [2.0 * float(radius[n]) for n in chain[1:]]
    return [out[0], *out]


def hoc_text(tree, *, header: Iterable[str] = ()) -> str:
    """The ``.hoc`` for ``tree`` (an :class:`~sbfsem.analysis.branches.Arbor`)."""
    names = section_names(tree)
    n_dend = sum(1 for v in names.values() if v.startswith("dend"))
    n_axon = len(names) - n_dend
    cx, cy, cz = (float(v) for v in tree.soma.center_um)
    r = float(tree.soma.radius_um)
    lines = [f"// {line}" if line else "//" for line in header]
    lines += [
        "// Units: um. The soma is a cylinder along X as long as it is wide (area 4 pi r^2).",
        "", "create soma",
    ]
    if n_dend:
        lines.append(f"create dend[{n_dend}]")
    if n_axon:
        lines.append(f"create axon[{n_axon}]")
    lines += ["", "soma {", "  pt3dclear()",
              f"  pt3dadd({cx - r:.4f}, {cy:.4f}, {cz:.4f}, {2 * r:.4f})",
              f"  pt3dadd({cx + r:.4f}, {cy:.4f}, {cz:.4f}, {2 * r:.4f})", "}"]
    for seg in tree.segments["SegmentID"]:
        seg = int(seg)
        lines += ["", f"{names[seg]} {{", "  pt3dclear()"]
        for (x, y, z), d in zip(tree.paths[seg], _diameters(tree, seg), strict=True):
            lines.append(f"  pt3dadd({x:.4f}, {y:.4f}, {z:.4f}, {d:.4f})")
        lines.append("}")
    lines.append("")
    for seg, parent in zip(tree.segments["SegmentID"], tree.segments["ParentSegmentID"], strict=True):
        to = "soma(0.5)" if int(parent) == 0 else f"{names[int(parent)]}(1)"
        lines.append(f"connect {names[int(seg)]}(0), {to}")
    return _ascii("\n".join(lines) + "\n")


#: Characters a label or note may carry, as NEURON's parser on any code page reads them.
_PLAIN = str.maketrans({"µ": "u", "μ": "u", "π": "pi", "²": "^2", "³": "^3", "°": " deg", "–": "-", "—": "-",
                        "’": "'", "‘": "'", "“": '"', "”": '"', "×": "x", "±": "+/-", "…": "..."})


def _ascii(text: str) -> str:
    """The file as plain ASCII: NEURON reads a .hoc byte by byte in the system's code page."""
    return text.translate(_PLAIN).encode("ascii", "replace").decode("ascii")


def _links_index(tree) -> tuple[dict[tuple[int, int], tuple[int, float, float, float]],
                                 dict[int, tuple[int, float]], dict[int, float]]:
    """Each tree link (parent, child) -> (segment, its length so far, its own length,
    how much of it lies in the soma); each annotation -> (its segment, how far
    along); each segment -> its length."""
    xyz = tree.skeleton.xyz
    links: dict[tuple[int, int], tuple[int, float, float, float]] = {}
    nodes: dict[int, tuple[int, float]] = {}
    lengths: dict[int, float] = {}
    for seg, chain in tree.chains.items():
        path = tree.paths[seg]
        done = 0.0
        for i, (a, b) in enumerate(zip(chain[:-1], chain[1:], strict=True)):
            full = float(np.linalg.norm(xyz[b] - xyz[a]))
            inside = float(np.linalg.norm(path[0] - xyz[a])) if i == 0 else 0.0
            own = float(np.linalg.norm(path[i + 1] - path[i]))
            links[(a, b)] = (seg, done, own, inside if full > 0 else 0.0)
            done += own
            nodes[b] = (seg, done)
        lengths[seg] = done
    return links, nodes, lengths


def _section_starts(tree, lengths: dict[int, float]) -> dict[int, float]:
    """How far each section's 0 end is from ``soma(0.5)`` along the sections, as NEURON's
    ``distance()`` counts it: the parents' lengths, the soma none (every child of the soma
    is connected at its middle)."""
    parent = {int(s): int(p) for s, p in zip(tree.segments["SegmentID"], tree.segments["ParentSegmentID"],
                                             strict=True)}
    starts: dict[int, float] = {}
    for seg in parent:
        chain = []
        at = seg
        while at not in starts and at != 0:
            chain.append(at)
            at = parent[at]
        base = 0.0 if at == 0 else starts[at] + lengths[at]
        for s in reversed(chain):
            starts[s] = base
            base += lengths[s]
    return starts


def synapse_sections(neuron, tree, *, links: pd.DataFrame | None = None,
                     placement: str = "annotation") -> pd.DataFrame:
    """Each synapse's section and position along it, 0 to 1 (:data:`SYNAPSE_COLUMNS`).

    A synapse placed in the soma is on ``soma`` at 0.5; one on a link the tree
    left out (a loop's) or on an annotation it never reached has no section.
    ``PathDistance_um`` is the Synapse distance card's path, from the soma's center
    annotation through its stack; ``NeuronPath_um`` is what NEURON's ``distance()`` gives
    from ``soma(0.5)`` to ``Section(X)``, the stretch inside the soma left out."""
    from ..analysis.synapse_distance import _path_to, _place_synapses, _synapse_points, synapse_name

    points = _synapse_points(neuron)
    if points.empty:
        return pd.DataFrame(columns=SYNAPSE_COLUMNS)
    names = section_names(tree)
    by_link, by_node, lengths = _links_index(tree)
    starts = _section_starts(tree, lengths)
    by_name = {v: k for k, v in names.items()}
    in_soma = set(tree.soma.location_ids)
    xyz = points[["Xum", "Yum", "Zum"]].to_numpy(dtype=float)
    raw = _place_synapses(tree.skeleton, xyz, placement)
    kinds: dict[int, str] = {}
    syn = getattr(neuron, "synapses", None)
    if syn is not None and len(syn):
        column = syn["LocalName"] if "LocalName" in syn else syn["TypeID"]
        kinds = {int(i): str(getattr(k, "value", k)) for i, k in zip(syn["ID"], column, strict=True)}
    details = label_details_by_id(neuron)
    partners: dict[int, list[int]] = {}
    if links is not None and not links.empty:
        for sid, pid in zip(links["SynapseID"], links["NeuronID"], strict=True):
            if not pd.isna(pid):
                partners.setdefault(int(sid), []).append(int(pid))
    rows = []
    for k, (place, row) in enumerate(zip(raw, points.itertuples(index=False), strict=True)):
        section, x = "", np.nan
        a, b, t = int(place.a), int(place.b), float(place.t)
        if a == b:
            if a in in_soma:
                section, x = "soma", 0.5
            elif a in by_node:
                seg, along = by_node[a]
                section, x = names[seg], along / lengths[seg] if lengths[seg] > 0 else 1.0
        else:
            key = (a, b) if (a, b) in by_link else (b, a) if (b, a) in by_link else None
            if key is not None:
                if key != (a, b):
                    t = 1.0 - t
                seg, before, own, inside = by_link[key]
                s = t * (own + inside) - inside
                if s < 0:
                    section, x = "soma", 0.5
                else:
                    section, x = names[seg], (before + s) / lengths[seg] if lengths[seg] > 0 else 1.0
            elif a in in_soma and b in in_soma:
                section, x = "soma", 0.5
        sid = int(row.SynapseID)
        kind = kinds.get(sid, "")
        x = float(np.clip(x, 0.0, 1.0)) if section else np.nan
        seg_of = by_name.get(section)
        neuron_path = (0.0 if section == "soma" else
                       starts[seg_of] + x * lengths[seg_of] if seg_of is not None else np.nan)
        rows.append({
            "Volume": str(neuron.source), "CellID": int(neuron.id), "SynapseID": sid,
            "LocationID": int(row.LocationID), "SynapseType": kind,
            "SynapseName": synapse_name(kind) if kind else "",
            "LabelDetails": details.get(sid, ""),
            "PartnerIDs": "; ".join(str(p) for p in sorted(set(partners.get(sid, [])))),
            "Section": section, "X": x,
            "Region": "" if not section else section.split("[")[0].replace("dend", "dendrite"),
            "PathDistance_um": _path_to(place, tree.skeleton.from_soma),
            "NeuronPath_um": neuron_path,
            "X_um": float(xyz[k, 0]), "Y_um": float(xyz[k, 1]), "Z_um": float(xyz[k, 2]),
        })
    return pd.DataFrame(rows, columns=SYNAPSE_COLUMNS)


def header_lines(neuron, tree, *, made: Mapping[str, Any] | Iterable[tuple[str, Any]] = ()) -> list[str]:
    """What the ``.hoc`` says of itself: the cell, its volume, what was left out."""
    items = made.items() if isinstance(made, Mapping) else made
    label = str(getattr(neuron, "label", "") or "")
    out = [f"c{int(neuron.id)} in {neuron.source}" + (f" ({label})" if label else ""),
           f"Sections: soma, {sum(1 for v in section_names(tree).values() if v.startswith('dend'))} dend, "
           f"{sum(1 for v in section_names(tree).values() if v.startswith('axon'))} axon"]
    if tree.axon_starts:
        out.append("Axon from Location " + ", ".join(str(i) for i in tree.axon_starts))
    if tree.not_reached:
        out.append(f"Left out: {len(tree.not_reached)} annotations the soma's tree never reaches "
                   f"({tree.not_reached_um:.1f} µm of cable)")
    if tree.n_loops:
        out.append(f"Loops: {tree.n_loops} link(s) a tree cannot hold were left out")
    out += [f"{k}: {v}" for k, v in items if v not in (None, "")]
    return out

"""Branches, segments and Sholl of a cell's traced skeleton; its soma and
primary dendrites; the shape of its dendritic and synapse fields.

The analysis plan of 2026-12-15 (``docs/context/analysis-gaps-plan-2026-12-15.md``,
items A3, A7 and A8).  There is no MATLAB counterpart: ``DendriticFieldHull`` and
``tortuosity`` (``sbfsem.analysis.dendrite``) are the nearest.

Everything is read off the annotation graph as traced, from the soma's
shortest-path tree (the tree ``sbfsem.analysis.synapse_distance`` measures
along):

* **The soma** is the stack of annotations linked to the largest one whose
  centers lie within its radius in XY and that are at least a third as wide
  (:data:`SOMA_RATIO`, the Skeleton check's spoke ratio).  Viking somas are a
  disc or outline per section, tapering slowly over about one radius up and
  down (Inferior c19698, c6219, c21768, 2026-12-15); a process leaving the soma
  is either outside its footprint or much thinner.  This is not the 80 % rule
  the Morphology card's soma uses, which keeps only the widest sections and
  would make the soma's own top and bottom look like dendrites.
* **A segment** runs between branch points, the soma and tips.  A primary
  dendrite's first segment starts where its first link leaves the soma
  annotation's profile (its circle, or its traced outline), not at that
  annotation's center.
* **Loops** in Viking are broken by the tree; annotations the soma cannot reach
  (unlinked fragments) are listed as not reached and are in no segment.
* **The axon** is what a person names: the annotations at and beyond the
  Location IDs given as ``axon`` (away from the soma).  It is left out of the
  dendritic field and the Sholl count, and its segments are marked.  An axon
  annotated in Viking as a child structure of type Axon is not a cell-body
  annotation and is never in any of this.
"""

from __future__ import annotations

import io
from collections import deque
from dataclasses import dataclass, field

import networkx as nx
import numpy as np
import pandas as pd

from .composition import side_of
from .skeleton_check import _inside_fraction, _outlines
from .synapse_distance import _skeleton

__all__ = [
    "SOMA_RATIO",
    "SHOLL_STEP_UM",
    "SHOLL_MODES",
    "PRIMARY_WINDOW_UM",
    "END_KINDS",
    "SEGMENT_COLUMNS",
    "Soma",
    "Arbor",
    "ellipse_of",
    "soma_of",
    "arbor",
    "sholl",
    "sholl_summary",
    "field_shape",
    "synapse_fields",
    "by_order",
    "branch_summary",
    "branches_plot",
    "branches_to_csv",
    "branches_to_xlsx",
]

#: A soma annotation is at least ``1 / SOMA_RATIO`` as wide as the largest.
SOMA_RATIO = 3.0
#: Sholl's circles (or spheres) are this far apart, microns.
SHOLL_STEP_UM = 5.0
#: ``plane``: circles in the section (XY) plane, the retina's en-face view;
#: ``sphere``: spheres in 3-D.
SHOLL_MODES = ("plane", "sphere")
#: Where a primary dendrite's diameter is read: this far past the soma, along it, microns.
PRIMARY_WINDOW_UM = (0.5, 1.5)
#: How a segment ends: at a branch point, at a tip Viking tags Terminal or
#: OffEdge, at an untagged tip (open: not finished, or not said to be), or where
#: the tree broke a loop.
END_KINDS = ("branch", "Terminal", "OffEdge", "open", "loop")

SEGMENT_COLUMNS = [
    "Volume", "CellID", "SegmentID", "ParentSegmentID", "PrimaryID", "Order", "Strahler",
    "StartLocationID", "EndLocationID", "EndKind", "Annotations", "Length_um", "LengthXY_um",
    "Chord_um", "ChordXY_um", "Tortuosity", "Tortuosity3D", "MeanDiameter_um",
    "StartPath_um", "Axon",
]


# -- shapes ----------------------------------------------------------------
def _polygon_moments(points: np.ndarray) -> tuple[float, float, np.ndarray, np.ndarray]:
    """Area, perimeter, centroid and covariance (per unit area) of a closed polygon."""
    x, y = points[:, 0], points[:, 1]
    x1, y1 = np.roll(x, -1), np.roll(y, -1)
    cross = x * y1 - x1 * y
    area = cross.sum() / 2.0
    perimeter = float(np.hypot(x1 - x, y1 - y).sum())
    if abs(area) < 1e-15:
        return 0.0, perimeter, points.mean(axis=0), np.zeros((2, 2))
    cx = ((x + x1) * cross).sum() / (6.0 * area)
    cy = ((y + y1) * cross).sum() / (6.0 * area)
    ixx = ((x * x + x * x1 + x1 * x1) * cross).sum() / 12.0     # integral of x^2
    iyy = ((y * y + y * y1 + y1 * y1) * cross).sum() / 12.0     # integral of y^2
    ixy = ((x * y1 + 2 * x * y + 2 * x1 * y1 + x1 * y) * cross).sum() / 24.0
    cov = np.array([[ixx / area - cx * cx, ixy / area - cx * cy],
                    [ixy / area - cx * cy, iyy / area - cy * cy]])
    return float(abs(area)), perimeter, np.array([cx, cy]), cov


def ellipse_of(points) -> dict:
    """The ellipse with a closed polygon's area moments: its ``major_um`` and
    ``minor_um`` diameters, ``elongation`` (major over minor), the major axis's
    ``orientation_deg`` (from +X toward +Y, 0 to 180), and the polygon's own
    ``area_um2`` and ``perimeter_um``.  A circle of radius r gives 2r and 2r."""
    points = np.asarray(points, dtype=float)
    nan = float("nan")
    if len(points) < 3:
        return {"area_um2": 0.0, "perimeter_um": 0.0, "major_um": nan, "minor_um": nan,
                "elongation": nan, "orientation_deg": nan}
    area, perimeter, _center, cov = _polygon_moments(points)
    values, vectors = np.linalg.eigh(cov)
    values = np.clip(values, 0.0, None)
    major, minor = 4.0 * np.sqrt(values[1]), 4.0 * np.sqrt(values[0])
    angle = float(np.degrees(np.arctan2(vectors[1, 1], vectors[0, 1]))) % 180.0
    return {"area_um2": area, "perimeter_um": perimeter, "major_um": float(major),
            "minor_um": float(minor),
            "elongation": float(major / minor) if minor > 1e-12 else nan,
            "orientation_deg": angle if major - minor > 1e-9 * max(major, 1e-12) else nan}


def _circle(radius: float) -> dict:
    return {"area_um2": float(np.pi * radius * radius), "perimeter_um": float(2 * np.pi * radius),
            "major_um": 2.0 * radius, "minor_um": 2.0 * radius, "elongation": 1.0,
            "orientation_deg": float("nan")}


# -- the soma ----------------------------------------------------------------
@dataclass
class Soma:
    """The soma: its largest annotation's shape and the stack it belongs to."""

    #: The largest cell-body annotation.
    location_id: int
    #: The soma's annotations (:data:`SOMA_RATIO`, see the module).
    location_ids: list[int]
    center_um: tuple[float, float, float]
    #: The largest annotation's stored radius.
    radius_um: float
    #: Whether the largest annotation is a traced outline (else its circle).
    traced: bool
    #: The largest annotation's shape: area, perimeter, and its moments
    #: ellipse's diameters, elongation and orientation.
    major_um: float
    minor_um: float
    area_um2: float
    perimeter_um: float
    elongation: float
    orientation_deg: float
    #: The stack's extent in Z, one section included.
    height_um: float
    #: The stack's volume: each section's area (an outline's, else its circle's)
    #: over its thickness, the trapezoid across sections skipped.
    volume_um3: float
    n_sections: int

    def as_dict(self) -> dict:
        out = dict(self.__dict__)
        out["center_um"] = [float(v) for v in self.center_um]
        return out


def _soma_stack(tree: nx.DiGraph, soma_id: int, xyz, radius, ratio: float) -> list[int]:
    """The soma's annotations: from the largest along the tree, each within its
    footprint and at least ``1/ratio`` as wide."""
    big = radius[soma_id]
    center = xyz[soma_id][:2]
    stack = [soma_id]
    frontier = [soma_id]
    while frontier:
        nxt = []
        for node in frontier:
            for child in tree.successors(node):
                if child not in xyz:
                    continue
                if (np.hypot(*(xyz[child][:2] - center)) <= big
                        and radius[child] * ratio >= big):
                    stack.append(child)
                    nxt.append(child)
        frontier = nxt
    return stack


def soma_of(neuron, *, ratio: float = SOMA_RATIO, skeleton=None) -> Soma:
    """The soma of a cell (see the module): the largest annotation's shape and
    the volume of the stack of annotations it belongs to."""
    skeleton = skeleton or _skeleton(neuron)
    stack = _soma_stack(skeleton.tree, skeleton.soma_id, skeleton.xyz, skeleton.radius, ratio)
    outlines = _outlines(neuron)
    largest = skeleton.soma_id
    shape = (ellipse_of(outlines[largest]) if largest in outlines
             else _circle(skeleton.radius[largest]))
    thickness = float(neuron.volume_scale[2]) * 1e-3
    by_section: dict[int, tuple[float, float]] = {}
    for node in stack:
        area = (ellipse_of(outlines[node])["area_um2"] if node in outlines
                else float(np.pi * skeleton.radius[node] ** 2))
        section = skeleton.section[node]
        z = float(skeleton.xyz[node][2])
        if section not in by_section or area > by_section[section][1]:
            by_section[section] = (z, area)
    z_area = np.array(sorted(by_section.values()))
    zs, areas = z_area[:, 0], z_area[:, 1]
    # Trapezoids between the sections annotated, and half a section past each end:
    # a stack of one annotation per section comes to its areas times the thickness.
    between = float(np.sum((areas[1:] + areas[:-1]) / 2.0 * np.diff(zs))) if len(zs) > 1 else 0.0
    volume = between + thickness * float(areas[0] + areas[-1]) / 2.0
    return Soma(
        location_id=int(largest), location_ids=[int(i) for i in stack],
        center_um=(float(skeleton.xyz[largest][0]), float(skeleton.xyz[largest][1]),
                   float(skeleton.xyz[largest][2])),
        radius_um=float(skeleton.radius[largest]), traced=largest in outlines,
        major_um=shape["major_um"], minor_um=shape["minor_um"], area_um2=shape["area_um2"],
        perimeter_um=shape["perimeter_um"], elongation=shape["elongation"],
        orientation_deg=shape["orientation_deg"],
        height_um=float(zs.max() - zs.min() + thickness), volume_um3=volume,
        n_sections=len(by_section),
    )


# -- the arbor -----------------------------------------------------------------
@dataclass
class Arbor:
    """A cell's segments and primary dendrites, from the soma's tree."""

    neuron_id: int
    source: str
    soma: Soma
    #: One row per segment (:data:`SEGMENT_COLUMNS`).
    segments: pd.DataFrame
    #: One row per primary dendrite (a process leaving the soma).
    primaries: pd.DataFrame
    #: Annotations the soma cannot reach along links, and their cable.
    not_reached: list[int]
    not_reached_um: float
    #: Links of the reached cell the tree does not hold (loops in Viking).
    n_loops: int
    #: The axon's annotations (at and beyond ``axon_starts``), and the starts asked
    #: for that are not annotations of this cell.
    axon_ids: frozenset[int] = frozenset()
    axon_starts: list[int] = field(default_factory=list)
    axon_not_found: list[int] = field(default_factory=list)
    #: Each segment's points in microns (start, then each annotation), for the figure.
    paths: dict[int, np.ndarray] = field(default_factory=dict, repr=False)
    #: Segment ID -> its annotations' Location IDs, from its start (the soma's or
    #: its parent's last) to its end; ``paths`` holds their positions, the first moved
    #: to where a primary dendrite leaves the soma (the NEURON export, 2.136.0).
    chains: dict[int, list[int]] = field(default_factory=dict, repr=False)
    #: For the Sholl count: every link of the cell as two points, the soma's
    #: links left out and a process's first link starting where it leaves the soma.
    links: np.ndarray = field(default_factory=lambda: np.empty((0, 2, 3)), repr=False)
    link_axon: np.ndarray = field(default_factory=lambda: np.empty(0, dtype=bool), repr=False)
    #: Each of ``links``' two annotations (a process's first link: the soma's
    #: first), and where along it from the first the link starts (0, or where
    #: the process leaves the soma), for :mod:`sbfsem.analysis.density`.
    link_nodes: np.ndarray = field(default_factory=lambda: np.empty((0, 2), dtype=np.int64), repr=False)
    link_from: np.ndarray = field(default_factory=lambda: np.empty(0), repr=False)
    #: The skeleton the tree was cut from (path lengths from the soma, the graph).
    skeleton: object = field(default=None, repr=False, compare=False)


def _exit_fraction(skeleton, outlines, soma_node: int, first: int) -> float:
    """How far along the link ``soma_node -> first`` it leaves the soma annotation."""
    a, b = skeleton.xyz[soma_node], skeleton.xyz[first]
    if np.hypot(*(b[:2] - a[:2])) < 1e-9:
        return 0.0   # straight along Z: none of it is in the plane of the soma's profile
    return _inside_fraction(a[:2], b[:2], skeleton.radius[soma_node], outlines.get(soma_node))


def _parse_ids(values) -> list[int]:
    out = []
    for value in values or ():
        out.append(int(value))
    return list(dict.fromkeys(out))


def arbor(neuron, *, axon=(), soma_ratio: float = SOMA_RATIO,
          window_um: tuple[float, float] = PRIMARY_WINDOW_UM) -> Arbor:
    """The cell's segments, branch orders, Strahler orders and primary dendrites.

    Centrifugal order counts from the soma: a primary dendrite's first segment
    is 1, each branching adds 1.  Strahler order counts from the tips: a segment
    ending at a tip is 1; one ending at a branch takes its children's highest,
    plus 1 when two or more children share it.  A primary dendrite's diameter
    is the median of the diameters along it from ``window_um[0]`` to
    ``window_um[1]`` past where it leaves the soma, sampled every 0.1 µm and
    interpolated between annotations (P19, Patterson 2019, measured 0.5 to
    1.5 µm out); on its first link it is the first annotation's.
    """
    skeleton = _skeleton(neuron)
    outlines = _outlines(neuron)
    soma = soma_of(neuron, ratio=soma_ratio, skeleton=skeleton)
    in_soma = set(soma.location_ids)
    xyz, radius = skeleton.xyz, skeleton.radius
    tree = skeleton.tree.subgraph([n for n in skeleton.tree if n in xyz])
    nodes = neuron.get_cell_nodes().set_index("ID")
    terminal = nodes["Terminal"].astype(bool).to_dict() if "Terminal" in nodes else {}
    off_edge = nodes["OffEdge"].astype(bool).to_dict() if "OffEdge" in nodes else {}

    # The axon: every annotation at or beyond a start, along the tree.
    starts = _parse_ids(axon)
    not_found = [s for s in starts if s not in tree]
    for start in starts:
        if start in in_soma:
            raise ValueError(f"Location {start} is in the soma: the axon starts past it")
    axon_ids: set[int] = set()
    for start in starts:
        if start in tree:
            axon_ids.add(start)
            axon_ids.update(nx.descendants(tree, start))

    def length(a: int, b: int) -> tuple[float, float]:
        d = xyz[b] - xyz[a]
        return float(np.linalg.norm(d)), float(np.hypot(d[0], d[1]))

    rows: list[dict] = []
    paths: dict[int, np.ndarray] = {}
    chains: dict[int, list[int]] = {}
    children_of: dict[int, list[int]] = {}
    primaries: list[dict] = []
    # Each primary dendrite: a tree link from the soma stack out of it.
    roots = [(u, v) for u in soma.location_ids for v in tree.successors(u) if v not in in_soma]
    roots.sort(key=lambda uv: (skeleton.from_soma.get(uv[1], 0.0), uv[1]))
    # (start, first, parent segment, primary), breadth first: a child's ID is above its parent's.
    pending: deque[tuple[int, int, int, int]] = deque(
        (u, v, 0, k) for k, (u, v) in enumerate(roots, start=1))
    next_id = 1
    order_of: dict[int, int] = {}
    while pending:
        start, first, parent, primary = pending.popleft()
        chain = [start, first]
        while tree.out_degree(chain[-1]) == 1:
            chain.append(next(iter(tree.successors(chain[-1]))))
        end = chain[-1]
        seg = next_id
        next_id += 1
        lengths = [length(a, b) for a, b in zip(chain[:-1], chain[1:], strict=True)]
        start_point = xyz[start].copy()
        if parent == 0:
            f = _exit_fraction(skeleton, outlines, start, first)
            l3, lxy = lengths[0]
            lengths[0] = ((1 - f) * l3, (1 - f) * lxy)
            start_point = xyz[start] + f * (xyz[first] - xyz[start])
        path_um = float(sum(a for a, _ in lengths))
        path_xy = float(sum(b for _, b in lengths))
        chord = float(np.linalg.norm(xyz[end] - start_point))
        chord_xy = float(np.hypot(*(xyz[end][:2] - start_point[:2])))
        out_degree = tree.out_degree(end)
        if out_degree >= 2:
            kind = "branch"
        elif skeleton.graph.degree(end) > 1:
            kind = "loop"
        elif terminal.get(end, False):
            kind = "Terminal"
        elif off_edge.get(end, False):
            kind = "OffEdge"
        else:
            kind = "open"
        order = 1 if parent == 0 else order_of[parent] + 1
        order_of[seg] = order
        rows.append({
            "SegmentID": seg, "ParentSegmentID": parent, "PrimaryID": primary, "Order": order,
            "StartLocationID": int(start), "EndLocationID": int(end), "EndKind": kind,
            "Annotations": len(chain) - 1, "Length_um": path_um, "LengthXY_um": path_xy,
            "Chord_um": chord, "ChordXY_um": chord_xy,
            "Tortuosity": path_xy / chord_xy if chord_xy > 1e-9 else float("nan"),
            "Tortuosity3D": path_um / chord if chord > 1e-9 else float("nan"),
            "MeanDiameter_um": float(np.mean([2 * radius[n] for n in chain[1:]])),
            "StartPath_um": float(skeleton.from_soma.get(start, float("nan"))),
            "Axon": bool(end in axon_ids),
        })
        paths[seg] = np.vstack([start_point, *[xyz[n] for n in chain[1:]]])
        chains[seg] = [int(n) for n in chain]
        children_of[seg] = []
        if parent:
            children_of[parent].append(seg)
        if out_degree >= 2:
            for child in sorted(tree.successors(end)):
                pending.append((end, child, seg, primary))

    # Strahler, from the tips up.
    strahler: dict[int, int] = {}
    for seg in sorted(children_of, reverse=True):   # a child's ID is above its parent's
        kids = [strahler[c] for c in children_of[seg]]
        if not kids:
            strahler[seg] = 1
        else:
            top = max(kids)
            strahler[seg] = top + 1 if kids.count(top) >= 2 else top
    segments = pd.DataFrame(rows)
    if segments.empty:
        segments = pd.DataFrame(columns=[c for c in SEGMENT_COLUMNS if c not in ("Volume", "CellID")])
    else:
        segments.insert(5, "Strahler", [strahler[s] for s in segments["SegmentID"]])
    segments.insert(0, "Volume", neuron.source)
    segments.insert(1, "CellID", int(neuron.id))
    segments = segments[SEGMENT_COLUMNS]

    # Primary dendrites: diameter near the soma, and what each holds.
    lo, hi = window_um
    samples = np.arange(lo, hi + 1e-9, 0.1)
    for k, (u, v) in enumerate(roots, start=1):
        f = _exit_fraction(skeleton, outlines, u, v)
        l3 = length(u, v)[0]
        first_out = (1 - f) * l3     # v's distance past the soma's edge
        dist = {v: first_out}
        found: list[float] = []
        # The first link: the dendrite's own width is v's.
        for s in samples:
            if s <= first_out:
                found.append(2 * radius[v])
        stack = [v]
        in_window = int(lo <= first_out <= hi)
        while stack:
            a = stack.pop()
            for b in tree.successors(a):
                d = dist[a] + length(a, b)[0]
                dist[b] = d
                if lo <= d <= hi:
                    in_window += 1
                for s in samples:
                    if dist[a] < s <= d:
                        t = (s - dist[a]) / (d - dist[a])
                        found.append(2 * (radius[a] + t * (radius[b] - radius[a])))
                if d <= hi:   # past the window nothing more is read
                    stack.append(b)
        mine = segments[segments["PrimaryID"] == k]
        primaries.append({
            "Volume": neuron.source, "CellID": int(neuron.id), "PrimaryID": k,
            "SomaLocationID": int(u), "FirstLocationID": int(v),
            "Diameter_um": float(np.median(found)) if found else float("nan"),
            "Samples": len(found), "AnnotationsInWindow": in_window,
            "Segments": len(mine), "Tips": int((mine["EndKind"] != "branch").sum()),
            "Cable_um": float(mine["Length_um"].sum()),
            "MaxOrder": int(mine["Order"].max()) if len(mine) else 0,
            # All of it ends before the window does: a stub, not a dendrite.
            "Stub": bool(mine["Length_um"].sum() < hi),
            "Axon": bool(v in axon_ids),
        })
    primary_frame = pd.DataFrame(primaries, columns=[
        "Volume", "CellID", "PrimaryID", "SomaLocationID", "FirstLocationID", "Diameter_um",
        "Samples", "AnnotationsInWindow", "Segments", "Tips", "Cable_um", "MaxOrder", "Stub",
        "Axon"])

    # What the soma does not reach, and the loops the tree broke.
    reached = set(skeleton.from_soma)
    unreached = sorted(int(n) for n in xyz if n not in reached)
    cable_unreached = float(sum(length(a, b)[0] for a, b in skeleton.graph.edges()
                                if a not in reached and b not in reached
                                and a in xyz and b in xyz))
    reached_edges = sum(1 for a, b in skeleton.graph.edges() if a in reached and b in reached)
    n_loops = int(reached_edges - (len(reached) - 1))

    # The links Sholl counts: none inside the soma, a process's first from its exit.
    link_rows, link_axon, link_nodes, link_from = [], [], [], []
    for a, b in skeleton.graph.edges():
        if a not in xyz or b not in xyz or a == b:
            continue
        if a in in_soma and b in in_soma:
            continue
        if a in in_soma or b in in_soma:
            u, v = (a, b) if a in in_soma else (b, a)
            f = _exit_fraction(skeleton, outlines, u, v)
            link_rows.append((xyz[u] + f * (xyz[v] - xyz[u]), xyz[v]))
            link_axon.append(v in axon_ids)
            link_nodes.append((int(u), int(v)))
            link_from.append(f)
            continue
        link_rows.append((xyz[a], xyz[b]))
        link_axon.append(a in axon_ids and b in axon_ids)
        link_nodes.append((int(a), int(b)))
        link_from.append(0.0)
    links = np.array(link_rows, dtype=float).reshape(-1, 2, 3)

    return Arbor(
        neuron_id=int(neuron.id), source=str(neuron.source), soma=soma, segments=segments,
        primaries=primary_frame, not_reached=unreached, not_reached_um=cable_unreached,
        n_loops=max(n_loops, 0), axon_ids=frozenset(axon_ids), axon_starts=starts,
        axon_not_found=not_found, paths=paths, chains=chains, links=links,
        link_axon=np.array(link_axon, dtype=bool),
        link_nodes=np.array(link_nodes, dtype=np.int64).reshape(-1, 2),
        link_from=np.array(link_from, dtype=float), skeleton=skeleton,
    )


# -- Sholl -----------------------------------------------------------------------
def sholl(tree_or_neuron, *, step_um: float = SHOLL_STEP_UM, mode: str = "plane",
          axon=(), include_axon: bool = False) -> pd.DataFrame:
    """Sholl's count: how many times the cell's processes cross each circle (in
    the section plane, ``mode="plane"``, the retina's en-face convention) or
    sphere (``"sphere"``) around the soma, ``step_um`` apart.

    Takes an :class:`Arbor` or a neuron (then ``axon`` as for :func:`arbor`).
    The soma's own links are left out, and a process's first link counts from
    where it leaves the soma.  The axon is left out unless ``include_axon``.
    Annotations the soma does not reach are counted where they are.  Every link
    is the straight line between two annotation centers, crossed once or twice.
    Returns ``Radius_um`` and ``Intersections``.
    """
    if mode not in SHOLL_MODES:
        raise ValueError(f"mode must be one of {SHOLL_MODES}, not {mode!r}")
    if not step_um > 0:
        raise ValueError(f"step_um must be positive, not {step_um!r}")
    tree = tree_or_neuron if isinstance(tree_or_neuron, Arbor) else arbor(tree_or_neuron, axon=axon)
    links = tree.links if include_axon else tree.links[~tree.link_axon]
    center = np.asarray(tree.soma.center_um, dtype=float)
    dims = 2 if mode == "plane" else 3
    if len(links) == 0:
        return pd.DataFrame({"Radius_um": np.empty(0), "Intersections": np.empty(0, dtype=int)})
    a = links[:, 0, :dims] - center[:dims]
    b = links[:, 1, :dims] - center[:dims]
    da = np.linalg.norm(a, axis=1)
    db = np.linalg.norm(b, axis=1)
    seg = b - a
    with np.errstate(invalid="ignore", divide="ignore"):
        t = np.clip(-np.einsum("ij,ij->i", a, seg) / np.einsum("ij,ij->i", seg, seg), 0.0, 1.0)
    t = np.nan_to_num(t)
    dmin = np.linalg.norm(a + t[:, None] * seg, axis=1)
    reach = float(max(da.max(), db.max()))
    if reach / step_um > 100_000:
        raise ValueError(f"step_um {step_um:g} over {reach:.0f} um is too many circles")
    radii = np.arange(1, int(np.floor(reach / step_um)) + 1) * float(step_um)
    # A link crosses circle r once on each side of its nearest point that ends
    # past r: r in (dmin, da] and r in (dmin, db].
    lows = np.sort(np.concatenate([dmin, dmin]))
    highs = np.sort(np.concatenate([da, db]))
    counts = np.searchsorted(lows, radii, side="left") - np.searchsorted(highs, radii, side="left")
    table = pd.DataFrame({"Radius_um": radii, "Intersections": counts.astype(int)})
    table.attrs.update(mode=mode, step_um=float(step_um), include_axon=bool(include_axon))
    return table


def sholl_summary(table: pd.DataFrame, n_primary: int | None = None) -> dict:
    """The Sholl curve in numbers: its ``peak`` and the ``critical_radius_um``
    where it is first reached, the ``enclosing_radius_um`` (the last circle
    crossed), the ``sum`` of intersections, and Schoenen's ``ramification_index``
    (the peak over the primary dendrites)."""
    nan = float("nan")
    if table.empty or int(table["Intersections"].max()) == 0:
        return {"peak": 0, "critical_radius_um": nan, "enclosing_radius_um": nan, "sum": 0,
                "ramification_index": nan}
    counts = table["Intersections"].to_numpy()
    radii = table["Radius_um"].to_numpy()
    k = int(np.argmax(counts))
    crossed = np.nonzero(counts > 0)[0]
    return {
        "peak": int(counts[k]), "critical_radius_um": float(radii[k]),
        "enclosing_radius_um": float(radii[crossed[-1]]), "sum": int(counts.sum()),
        "ramification_index": (float(counts[k]) / n_primary) if n_primary else nan,
    }


# -- fields ----------------------------------------------------------------------
def _hull(xy: np.ndarray) -> np.ndarray:
    from scipy.spatial import ConvexHull, QhullError

    if len(xy) < 3:
        return np.empty((0, 2))
    try:
        hull = ConvexHull(xy)
    except QhullError:
        return np.empty((0, 2))
    return xy[hull.vertices]


def field_shape(neuron, *, exclude=()) -> dict:
    """The dendritic field's convex hull in XY, the annotations ``exclude``
    names (an axon) left out: ``area_um2``, ``perimeter_um``,
    ``equivalent_diameter_um`` (the circle of the same area), its moments
    ellipse's ``major_um``, ``minor_um``, ``elongation`` and ``orientation_deg``,
    and ``points_um``.  Every cell-body annotation, the soma's included."""
    nodes = neuron.get_cell_nodes()
    drop = {int(i) for i in exclude}
    keep = ~nodes["ID"].astype(int).isin(drop)
    points = _hull(nodes.loc[keep, ["Xum", "Yum"]].to_numpy(dtype=float))
    shape = ellipse_of(points)
    shape["equivalent_diameter_um"] = float(2 * np.sqrt(shape["area_um2"] / np.pi))
    shape["points_um"] = points
    shape["n_left_out"] = int((~keep).sum())
    return shape


def synapse_fields(neuron, dendritic_area_um2: float | None = None) -> pd.DataFrame:
    """The field of each kind of synapse: the convex hull in XY of the inputs,
    of the outputs, and of each synapse type, one point per synapse.  Columns
    ``Field``, ``Synapses``, ``Area_um2``, ``EquivalentDiameter_um``,
    ``Elongation`` and ``OfDendriticField_pct`` (its area over the dendritic
    field's, when that is given)."""
    columns = ["Field", "Synapses", "Area_um2", "EquivalentDiameter_um", "Elongation",
               "OfDendriticField_pct"]
    synapses = neuron.synapses
    if synapses is None or synapses.empty:
        return pd.DataFrame(columns=columns)
    unique = neuron.get_synapse_nodes(only_unique=True)
    where = unique.drop_duplicates("ParentID").set_index("ParentID")[["Xum", "Yum"]]
    kinds = {int(r.ID): r.LocalName for r in synapses.itertuples(index=False)}
    groups: dict[str, list[int]] = {"Inputs": [], "Outputs": []}
    by_type: dict[str, list[int]] = {}
    for sid, kind in kinds.items():
        if sid not in where.index:
            continue
        side = side_of(kind)
        if side == "input":
            groups["Inputs"].append(sid)
        elif side == "output":
            groups["Outputs"].append(sid)
        name = getattr(kind, "value", str(kind))
        by_type.setdefault(name, []).append(sid)
    rows = []
    for name, ids in [*groups.items(), *sorted(by_type.items())]:
        if not ids:
            continue
        shape = ellipse_of(_hull(where.loc[ids].to_numpy(dtype=float)))
        area = shape["area_um2"]
        rows.append({
            "Field": name, "Synapses": len(ids), "Area_um2": area,
            "EquivalentDiameter_um": float(2 * np.sqrt(area / np.pi)),
            "Elongation": shape["elongation"],
            "OfDendriticField_pct": (100.0 * area / dendritic_area_um2
                                     if dendritic_area_um2 else float("nan")),
        })
    return pd.DataFrame(rows, columns=columns)


# -- summaries -------------------------------------------------------------------
def by_order(segments: pd.DataFrame, *, include_axon: bool = False) -> pd.DataFrame:
    """Segments per centrifugal order: how many, and their length (mean, median, total)."""
    columns = ["Order", "Segments", "MeanLength_um", "MedianLength_um", "TotalLength_um",
               "MeanDiameter_um"]
    frame = segments if include_axon else segments[~segments["Axon"].astype(bool)]
    if frame.empty:
        return pd.DataFrame(columns=columns)
    grouped = frame.groupby("Order")
    return pd.DataFrame({
        "Order": list(grouped.groups),
        "Segments": grouped.size().to_numpy(),
        "MeanLength_um": grouped["Length_um"].mean().to_numpy(),
        "MedianLength_um": grouped["Length_um"].median().to_numpy(),
        "TotalLength_um": grouped["Length_um"].sum().to_numpy(),
        "MeanDiameter_um": grouped["MeanDiameter_um"].mean().to_numpy(),
    })[columns]


def branch_summary(tree: Arbor, sholl_table: pd.DataFrame | None = None) -> dict:
    """The arbor in numbers, the axon left out: segments, orders, primary
    dendrites (stubs shorter than the diameter's window apart) and their median
    diameter, tips by kind, and the Sholl curve's."""
    seg = tree.segments[~tree.segments["Axon"].astype(bool)]
    not_axon = tree.primaries[~tree.primaries["Axon"].astype(bool)]
    stub = not_axon["Stub"].astype(bool)
    prim = not_axon[~stub]
    ends = seg["EndKind"].value_counts().to_dict() if len(seg) else {}
    out: dict[str, int | float] = {
        "n_segments": int(len(seg)),
        "n_primary_dendrites": int(len(prim)),
        "n_primary_stubs": int(stub.sum()),
        "primary_diameter_um": (float(np.nanmedian(prim["Diameter_um"]))
                                if len(prim) and prim["Diameter_um"].notna().any() else float("nan")),
        "max_branch_order": int(seg["Order"].max()) if len(seg) else 0,
        "max_strahler": int(seg["Strahler"].max()) if len(seg) else 0,
        "n_branch_ends": int(ends.get("branch", 0)),
        "n_tips_terminal": int(ends.get("Terminal", 0)),
        "n_tips_off_edge": int(ends.get("OffEdge", 0)),
        "n_tips_open": int(ends.get("open", 0)),
        "n_loop_ends": int(ends.get("loop", 0)),
        "mean_tortuosity": (float(np.nanmean(seg["Tortuosity"]))
                            if len(seg) and seg["Tortuosity"].notna().any() else float("nan")),
        "n_not_reached": len(tree.not_reached),
        "not_reached_um": float(tree.not_reached_um),
        "n_loops": int(tree.n_loops),
        "n_axon_segments": int(tree.segments["Axon"].astype(bool).sum()),
    }
    if sholl_table is not None:
        sholl_numbers = sholl_summary(sholl_table, int(out["n_primary_dendrites"]))
        out.update({f"sholl_{k}": v for k, v in sholl_numbers.items()})
    return out


# -- figures ----------------------------------------------------------------------
#: Past this many orders the top-down view's legend becomes a color bar.
_LEGEND_ORDERS = 8


def _order_colors(max_order: int):
    """Order -> color along viridis, order 1 darkest; the scale stops short of
    viridis's pale yellow, which vanishes on white."""
    from matplotlib import colormaps

    cmap = colormaps["viridis"]
    span = max(int(max_order) - 1, 1)
    return lambda order: cmap(0.88 * (int(order) - 1) / span)


def branches_plot(tree: Arbor, kind: str = "topdown", *, sholl_table: pd.DataFrame | None = None,
                  field: dict | None = None, title: str | None = None):
    """A figure: ``topdown`` (the skeleton from +Z, each segment colored by its
    order, the axon gray, the soma and the dendritic field's hull),
    ``sholl`` (the Sholl curve) or ``lengths`` (segment length per order)."""
    import matplotlib

    matplotlib.use("Agg", force=False)
    from matplotlib.figure import Figure

    if kind not in ("topdown", "sholl", "lengths"):
        raise ValueError("kind must be topdown, sholl or lengths")
    fig = Figure(figsize=(5.5, 4.5) if kind != "topdown" else (5.5, 5.5))
    ax = fig.add_subplot(1, 1, 1)
    label = title or f"c{tree.neuron_id}"
    in_axon = tree.segments["Axon"].astype(bool)
    max_order = int(tree.segments.loc[~in_axon, "Order"].max()) if (~in_axon).any() else 1
    color_of = _order_colors(max_order)
    if kind == "topdown":
        for row in tree.segments.itertuples(index=False):
            points = tree.paths.get(int(row.SegmentID))
            if points is None:
                continue
            color = "#9a9a9a" if row.Axon else color_of(row.Order)
            ax.plot(points[:, 0], points[:, 1], color=color, linewidth=0.8, zorder=2)
        soma = tree.soma
        from matplotlib.patches import Circle, Polygon

        # Under the skeleton and see-through: what starts inside the soma stays in view.
        ax.add_patch(Circle(soma.center_um[:2], soma.radius_um, facecolor="#d9d9d9", alpha=0.6,
                            edgecolor="#555555", linewidth=0.6, zorder=1))
        if field is not None and len(field.get("points_um", [])) >= 3:
            ax.add_patch(Polygon(field["points_um"], closed=True, fill=False, linestyle="--",
                                 edgecolor="#333333", linewidth=0.8, zorder=3))
        orders = sorted(int(o) for o in tree.segments.loc[~in_axon, "Order"].unique())
        if len(orders) > _LEGEND_ORDERS:
            from matplotlib.cm import ScalarMappable
            from matplotlib.colors import BoundaryNorm, ListedColormap

            steps = ListedColormap([color_of(o) for o in range(1, max_order + 1)])
            norm = BoundaryNorm(np.arange(0.5, max_order + 1.5), steps.N)
            bar = fig.colorbar(ScalarMappable(norm=norm, cmap=steps), ax=ax, shrink=0.6, pad=0.02,
                               ticks=sorted({1, *range(5, max_order + 1, 5), max_order}))
            bar.set_label("Branch order", fontsize=7)
            bar.ax.tick_params(labelsize=7)
        else:
            for order in orders:
                ax.plot([], [], color=color_of(order), label=f"order {order}")
        if in_axon.any():
            ax.plot([], [], color="#9a9a9a", label="axon")
        if orders and (len(orders) <= _LEGEND_ORDERS or in_axon.any()):
            ax.legend(fontsize=7, frameon=False, loc="best")
        ax.set_aspect("equal", adjustable="datalim")
        ax.set_xlabel("X (µm)")
        ax.set_ylabel("Y (µm)")
        ax.set_title(f"{label}: branches by order, seen from +Z", fontsize=9)
    elif kind == "sholl":
        table = sholl_table if sholl_table is not None else sholl(tree)
        ax.plot(table["Radius_um"], table["Intersections"], marker="o", markersize=2.5,
                linewidth=1.0, color="#1f77b4")
        numbers = sholl_summary(table)
        if numbers["peak"]:
            ax.axvline(numbers["critical_radius_um"], color="#999999", linewidth=0.6, linestyle=":")
        mode = table.attrs.get("mode", "plane")
        ax.set_xlabel(f"Distance from the soma (µm, {'in the section plane' if mode == 'plane' else '3-D'})")
        ax.set_ylabel("Intersections")
        ax.set_title(f"{label}: Sholl, {'circles' if mode == 'plane' else 'spheres'} "
                     f"{table.attrs.get('step_um', SHOLL_STEP_UM):g} µm apart", fontsize=9)
    else:
        seg = tree.segments[~tree.segments["Axon"].astype(bool)]
        orders = sorted(int(o) for o in seg["Order"].unique()) if len(seg) else []
        data = [seg.loc[seg["Order"] == o, "Length_um"].to_numpy() for o in orders]
        if data:
            parts = ax.boxplot(data, positions=orders, widths=0.6, showfliers=True,
                               patch_artist=True)
            for patch, order in zip(parts["boxes"], orders, strict=True):
                patch.set_facecolor(color_of(order))
                patch.set_alpha(0.6)
            ax.set_xticks(orders)
            ax.set_xticklabels([f"{o}\nn={len(v)}" for o, v in zip(orders, data, strict=True)],
                               fontsize=7)
        ax.set_xlabel("Branch order (from the soma)")
        ax.set_ylabel("Segment length (µm)")
        ax.set_title(f"{label}: segment length by order", fontsize=9)
    fig.tight_layout()
    return fig


# -- files -----------------------------------------------------------------------
def _rounded(frame: pd.DataFrame, digits: int = 4) -> pd.DataFrame:
    out = frame.copy()
    for column in out.columns:
        if out[column].dtype.kind == "f":
            out[column] = out[column].round(digits)
    return out


def branches_to_csv(segments: pd.DataFrame) -> bytes:
    """The segment table as CSV."""
    return _rounded(segments).to_csv(index=False, lineterminator="\n").encode("utf-8")


_ABOUT = [
    ("Segment", "The skeleton between two of: the soma, a branch point, a tip. A primary "
     "dendrite's first segment starts where its first link leaves the soma annotation's "
     "profile (its circle, or its traced outline)."),
    ("Soma", "The largest cell-body annotation and the stack of annotations linked to it whose "
     "centers lie within its radius in XY and that are at least a third as wide."),
    ("Order", "Centrifugal branch order: 1 for a primary dendrite's first segment, one more "
     "past each branch point."),
    ("Strahler", "1 for a segment ending at a tip; a segment ending at a branch takes its "
     "children's highest, plus 1 when two or more share it."),
    ("EndKind", "branch; Terminal or OffEdge (a tip Viking tags so); open (an untagged tip: "
     "unfinished, or not said to be); loop (the tree broke a loop in Viking there)."),
    ("Length_um / LengthXY_um", "Summed straight links between annotation centers, in 3-D / "
     "in the section plane."),
    ("Chord_um / ChordXY_um", "Straight distance from the segment's start to its end."),
    ("Tortuosity / Tortuosity3D", "Length over chord in the section plane (the default: "
     "section-to-section jitter adds Z steps that are not cable) / in 3-D."),
    ("MeanDiameter_um", "Mean of twice the stored radius of the segment's annotations, its "
     "start left out (it belongs to the segment before)."),
    ("StartPath_um", "Path length from the soma annotation to the segment's start."),
    ("Axon", "The segment ends in the axon: at or beyond a Location ID given as the axon's start."),
    ("Primary dendrite diameter", "Median diameter 0.5 to 1.5 µm past where the process leaves "
     "the soma, sampled every 0.1 µm, interpolated between annotations (Patterson 2019). A soma "
     "that tapers into its dendrite gives a wide first reading: check FirstLocationID."),
    ("Stub", "A process from the soma whose whole cable is shorter than 1.5 µm: listed, not "
     "counted as a primary dendrite."),
    ("Sholl", "How many times the processes cross each circle in the section plane (or sphere) "
     "around the soma's largest annotation; the soma's links left out, the axon left out."),
    ("Ramification index", "The Sholl peak over the number of primary dendrites (Schoenen)."),
    ("Field", "Convex hull in the section plane of every cell-body annotation, the axon left out; "
     "elongation is the major over the minor diameter of the ellipse with its area moments."),
    ("Synapse field", "Convex hull in the section plane of one point per synapse."),
]


def branches_to_xlsx(tree: Arbor, sholl_table: pd.DataFrame, summary: dict,
                     field_numbers: dict, synapse_table: pd.DataFrame,
                     about: dict | None = None) -> bytes:
    """Summary, Segments, By order, Primary dendrites, Sholl, Soma, Field, Synapse
    fields and About sheets."""
    soma = tree.soma.as_dict()
    soma["location_ids"] = ", ".join(str(i) for i in soma["location_ids"])
    soma["center_um"] = ", ".join(f"{v:.4f}" for v in soma["center_um"])
    field_rows = {k: v for k, v in field_numbers.items() if k != "points_um"}
    buffer = io.BytesIO()
    with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
        pd.DataFrame([*(about or {}).items(), *summary.items()], columns=["Item", "Value"]).to_excel(
            writer, sheet_name="Summary", index=False)
        _rounded(tree.segments).to_excel(writer, sheet_name="Segments", index=False)
        _rounded(by_order(tree.segments)).to_excel(writer, sheet_name="By order", index=False)
        _rounded(tree.primaries).to_excel(writer, sheet_name="Primary dendrites", index=False)
        sholl_table.to_excel(writer, sheet_name="Sholl", index=False)
        pd.DataFrame(list(soma.items()), columns=["Item", "Value"]).to_excel(
            writer, sheet_name="Soma", index=False)
        pd.DataFrame(list(field_rows.items()), columns=["Item", "Value"]).to_excel(
            writer, sheet_name="Field", index=False)
        _rounded(synapse_table).to_excel(writer, sheet_name="Synapse fields", index=False)
        pd.DataFrame(_ABOUT, columns=["Term", "Meaning"]).to_excel(
            writer, sheet_name="About", index=False)
    return buffer.getvalue()

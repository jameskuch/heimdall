"""How a population of one type of cell tiles the retina: its mosaic.

2.128.0, the analysis plan's C1 (``docs/context/analysis-gaps-plan-2026-12-15.md``).
Each cell is placed at its soma, the centre of its largest cell-body annotation
in the section plane (F019's rule, :attr:`Structure.soma_row`).  A cell whose
largest annotation is under :data:`MIN_SOMA_UM` across has no soma in the volume
(a piece of dendrite, or a cell whose soma lies past the volume's edge) and is
left out, said so.  Its field is the convex hull of its annotations in the plane,
the axon left out where a person says it starts (A8's field,
:func:`sbfsem.analysis.branches.field_shape`).

**The window** is the region the cells were sampled from, in µm in the volume's
frame.  No volume carries its extent, so it is one of:

- ``somata``: the convex hull of the somata, grown about its centroid by
  ``sqrt(n / (n - m))``, ``m`` the hull's corners: the hull of points is smaller
  than the region they came from (Ripley and Rasson 1977, *J Appl Probab*
  14:483-491);
- ``fields``: the convex hull of the cells' fields and somata: wherever any of
  them was traced;
- ``polygon``: corners a person gives.

A soma outside the window is left out.

**The volume's edges are left out explicitly**, as Shapson-Coe et al. (2024)
did: a cell nearer the window's edge than to its nearest neighbor has no nearest
neighbor counted (its true one may lie past the edge); a Voronoi domain the edge
cuts is not one of the domains measured; the density recovery profile counts
only the area of each annulus inside the window (Rodieck 1991,
:func:`sbfsem.analysis.drp.edge_corrected_drp`).

**Regularity.**  The nearest-neighbor regularity index is the distances' mean
over their SD (Wässle and Riemann 1978, *Proc R Soc Lond B* 200:441-461); the
Voronoi domains' index is the same of their areas.  Each is compared with
``samples`` random patterns of as many cells, uniform in the same window, their
edges treated the same way.  Random points give a nearest-neighbor index near 1.9
(Cook 1996, *Vis Neurosci* 13:15-30).  ``p`` is the share of random patterns at
least as regular, ``(k + 1) / (samples + 1)``.

**Coverage.**  ``coverage_union`` is the fields' summed area over the area they
cover together; ``coverage_density`` the density times the mean field area
(Wässle, Peichl and Boycott 1981, *Nature* 292:344-345); ``field_to_spacing`` the
mean field diameter over the mean nearest-neighbor distance (P20).  Fields at the
volume's edge are cut by it, so both coverages there are the least they can be.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

import numpy as np
import pandas as pd

from .drp import EdgeCorrectedDRP, edge_corrected_drp

__all__ = [
    "MAX_CELLS", "MIN_SOMA_UM", "WINDOWS", "Mosaic", "MosaicCell", "cells_frame", "drp_frame",
    "about_lines", "drp_plot", "json_value", "map_plot", "mosaic", "mosaic_to_xlsx", "nice_bin",
    "summary_rows", "window_of",
]

#: A cell whose largest annotation is narrower than this, µm, has no soma here
#: (as :data:`sbfsem.analysis.density.MIN_SOMA_UM`).
MIN_SOMA_UM = 5.0
#: The most cells one mosaic takes.
MAX_CELLS = 2000
#: The most random points drawn over all the random patterns.
MAX_RANDOM_POINTS = 4_000_000
#: The most corners a typed window has.
MAX_CORNERS = 500

#: What each window is, as the card offers them.
WINDOWS = {
    "somata": "Somata's hull, grown (Ripley–Rasson)",
    "fields": "Fields' hull: wherever the cells were traced",
    "polygon": "Corners you give, µm",
}


@dataclass
class MosaicCell:
    """One cell as the mosaic sees it."""

    volume: str
    id: int
    label: str = ""
    #: The soma's centre in the plane, µm, or None when it has none here.
    soma_xy: tuple[float, float] | None = None
    #: The largest cell-body annotation's diameter, µm.
    soma_diameter_um: float = 0.0
    soma_location: int | None = None
    #: The field's convex hull in the plane, ``(k, 2)`` µm (empty for none).
    field: np.ndarray = field(default_factory=lambda: np.empty((0, 2)))
    #: Annotations of the axon left out of the field.
    axon_left_out: int = 0


@dataclass
class Mosaic:
    """A mosaic's numbers (see the module)."""

    cells: pd.DataFrame
    window: Any
    window_kind: str
    drp: EdgeCorrectedDRP | None
    summary: dict
    #: Each kept cell's Voronoi domain, clipped to the window: ``(k, 2)`` µm.
    domains: list[np.ndarray]
    random_nnri: np.ndarray
    random_vdri: np.ndarray
    left_out: list[dict]
    #: Each kept cell's field, ``(k, 2)`` µm, in the order of ``cells``.
    fields: list[np.ndarray] = field(default_factory=list)


def _hull(points: np.ndarray) -> np.ndarray:
    from scipy.spatial import ConvexHull, QhullError

    pts = np.unique(np.asarray(points, dtype=float).reshape(-1, 2), axis=0)
    if len(pts) < 3:
        return pts
    try:
        return pts[ConvexHull(pts).vertices]
    except QhullError:
        return pts


def _polygon(corners):
    from shapely.geometry import Polygon
    from shapely.validation import make_valid

    poly = Polygon(np.asarray(corners, dtype=float))
    if not poly.is_valid:
        poly = make_valid(poly)
        if poly.geom_type != "Polygon":
            poly = poly.convex_hull
    return poly


def window_of(kind: str, somata: np.ndarray, fields: Sequence[np.ndarray] = (), corners=None):
    """The sampling window (a shapely polygon, µm) of one of :data:`WINDOWS`."""
    from shapely.geometry import Polygon

    somata = np.asarray(somata, dtype=float).reshape(-1, 2)
    if kind == "polygon":
        pts = np.asarray(corners if corners is not None else [], dtype=float)
        if pts.ndim != 2 or pts.shape[1] != 2 or len(pts) < 3:
            raise ValueError("A window of corners needs at least three, each x and y in µm")
        if len(pts) > MAX_CORNERS:
            raise ValueError(f"A window has at most {MAX_CORNERS} corners")
        if not np.isfinite(pts).all():
            raise ValueError("Every corner must be a number")
        poly = _polygon(pts)
    elif kind == "fields":
        pts = np.vstack([somata, *[f for f in fields if len(f)]]) if len(somata) or fields else somata
        hull = _hull(pts)
        if len(hull) < 3:
            raise ValueError("The cells' fields span no area")
        poly = Polygon(hull)
    elif kind == "somata":
        hull = _hull(somata)
        if len(hull) < 3:
            raise ValueError("The somata span no area: at least three, not in a line")
        n, m = len(somata), len(hull)
        poly = Polygon(hull)
        if n > m:
            # Ripley and Rasson (1977): the hull grown about its centroid.
            c = np.asarray(poly.centroid.coords[0])
            poly = Polygon(c + (hull - c) * math.sqrt(n / (n - m)))
    else:
        raise ValueError(f"No window {kind!r}: one of {', '.join(WINDOWS)}")
    if poly.area <= 0:
        raise ValueError("The window has no area")
    return poly


def nice_bin(width: float) -> float:
    """``width`` rounded down to 1, 2 or 5 times a power of ten."""
    if not np.isfinite(width) or width <= 0:
        return 1.0
    power = 10 ** math.floor(math.log10(width))
    for step in (5, 2, 1):
        if step * power <= width:
            return float(step * power)
    return float(power)


def _nearest(points: np.ndarray):
    from scipy.spatial import cKDTree

    distances, index = cKDTree(points).query(points, k=2)
    return distances[:, 1], index[:, 1]


def _edge_distance(window, points: np.ndarray) -> np.ndarray:
    import shapely

    return shapely.distance(window.boundary, shapely.points(points))


def _ri(values: np.ndarray) -> float:
    values = np.asarray(values, dtype=float)
    if len(values) < 2:
        return float("nan")
    sd = float(np.std(values, ddof=1))
    return float(np.mean(values) / sd) if sd > 0 else float("inf")


def _frame_points(window) -> np.ndarray:
    """Far points around the window, so every cell's Voronoi region is bounded."""
    x0, y0, x1, y1 = window.bounds
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    r = 10 * max(x1 - x0, y1 - y0, 1.0)
    angles = np.linspace(0, 2 * np.pi, 16, endpoint=False)
    return np.column_stack([cx + r * np.cos(angles), cy + r * np.sin(angles)])


def _voronoi_regions(points: np.ndarray, frame: np.ndarray):
    """Each point's Voronoi region's corners (bounded by ``frame``)."""
    from scipy.spatial import Voronoi

    vor = Voronoi(np.vstack([points, frame]))
    out: list[np.ndarray | None] = []
    for i in range(len(points)):
        region = vor.regions[vor.point_region[i]]
        if not region or -1 in region:
            out.append(None)
        else:
            out.append(vor.vertices[region])
    return out


def _shoelace(corners: np.ndarray) -> float:
    x, y = corners[:, 0], corners[:, 1]
    return float(0.5 * abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))))


def _interior_areas(points: np.ndarray, window, frame: np.ndarray) -> np.ndarray:
    """The areas of the Voronoi domains the window's edge does not cut."""
    import shapely

    areas: list[float] = []
    for corners in _voronoi_regions(points, frame):
        if corners is None:
            continue
        if shapely.contains_xy(window, corners[:, 0], corners[:, 1]).all():
            areas.append(_shoelace(corners))
    return np.asarray(areas, dtype=float)


def _random_points(rng: np.random.Generator, window, n: int) -> np.ndarray:
    import shapely

    x0, y0, x1, y1 = window.bounds
    share = max(window.area / max((x1 - x0) * (y1 - y0), 1e-12), 1e-3)
    out = np.empty((0, 2))
    while len(out) < n:
        k = int((n - len(out)) / share * 1.3) + 8
        cand = np.column_stack([rng.uniform(x0, x1, k), rng.uniform(y0, y1, k)])
        cand = cand[shapely.contains_xy(window, cand[:, 0], cand[:, 1])]
        out = np.vstack([out, cand])
    return out[:n]


def _random_indices(rng, window, n: int, samples: int, frame: np.ndarray, stop=None):
    """The two regularity indices of ``samples`` random patterns of ``n`` cells."""
    nnri = np.full(samples, np.nan)
    vdri = np.full(samples, np.nan)
    for s in range(samples):
        if stop is not None and s % 50 == 0:
            stop(s)
        pts = _random_points(rng, window, n)
        nnd, _ = _nearest(pts)
        kept = nnd[_edge_distance(window, pts) >= nnd]
        nnri[s] = _ri(kept)
        vdri[s] = _ri(_interior_areas(pts, window, frame))
    return nnri, vdri


def _p_regular(observed: float, random: np.ndarray) -> float | None:
    random = random[np.isfinite(random)]
    if not np.isfinite(observed) or not len(random):
        return None
    return float((np.sum(random >= observed) + 1) / (len(random) + 1))


def _stats(values) -> tuple[float, float, int]:
    values = np.asarray(values, dtype=float)
    values = values[np.isfinite(values)]
    if not len(values):
        return float("nan"), float("nan"), 0
    mean = float(np.mean(values))
    sd = float(np.std(values, ddof=1)) if len(values) > 1 else float("nan")
    if np.isfinite(sd) and sd <= 1e-9 * max(1.0, abs(mean)):
        sd = 0.0    # equal values, not rounding's spread
    return mean, sd, int(len(values))


def mosaic(cells: list[MosaicCell], *, window: str = "somata", corners=None,
           bin_width_um: float | None = None, num_bins: int | None = None,
           samples: int = 1000, seed: int = 0, progress=None) -> Mosaic:
    """The mosaic of ``cells`` (see the module).

    ``bin_width_um`` and ``num_bins`` are the density recovery profile's; left
    out, the bin is a fifth of the hexagonal spacing at this density (rounded
    down to 1, 2 or 5 times a power of ten) and the bins reach 2.5 spacings.
    ``progress(stage, done, total)``, when given, hears how far the random
    patterns have got.
    """
    if len(cells) > MAX_CELLS:
        raise ValueError(f"A mosaic takes at most {MAX_CELLS} cells")
    if not 1 <= int(samples) <= 10_000:
        raise ValueError("samples must be 1 to 10,000")
    left_out: list[dict] = []
    placed: list[MosaicCell] = []
    for c in cells:
        if c.soma_xy is None:
            left_out.append({"Volume": c.volume, "CellID": c.id, "Label": c.label,
                             "Why": "no cell-body annotation"})
        elif c.soma_diameter_um < MIN_SOMA_UM:
            left_out.append({"Volume": c.volume, "CellID": c.id, "Label": c.label,
                             "Why": f"no soma here: its largest annotation is {c.soma_diameter_um:.1f} µm across"})
        else:
            placed.append(c)
    if len(placed) < 3:
        without = ", ".join(f"c{r['CellID']} ({r['Why']})" for r in left_out[:8])
        raise ValueError(f"A mosaic needs at least three cells with a soma; {len(placed)} of {len(cells)} "
                         f"have one here" + (f". Without: {without}" if without else ""))
    somata = np.array([c.soma_xy for c in placed], dtype=float).reshape(-1, 2)
    fields = [np.asarray(c.field, dtype=float).reshape(-1, 2) for c in placed]
    win = window_of(window, somata, fields, corners)

    import shapely

    # On the window's edge counts as in: with every soma a corner of the hull (three or four cells)
    # the window is the hull itself, and contains_xy would leave them all out.
    inside = shapely.intersects_xy(win, somata[:, 0], somata[:, 1]) if len(somata) else np.zeros(0, bool)
    for c, keep in zip(placed, inside, strict=True):
        if not keep:
            left_out.append({"Volume": c.volume, "CellID": c.id, "Label": c.label,
                             "Why": "its soma is outside the window"})
    kept = [c for c, k in zip(placed, inside, strict=True) if k]
    points = somata[inside] if len(somata) else somata
    fields = [f for f, k in zip(fields, inside, strict=True) if k]
    n = len(kept)
    if n < 3:
        raise ValueError(f"A mosaic needs at least three cells with a soma in the window; {n} here")

    area_um2 = float(win.area)
    density = n / area_um2
    nnd, nearest = _nearest(points)
    to_edge = _edge_distance(win, points)
    edge = to_edge < nnd
    nnd_kept = nnd[~edge]
    nnri = _ri(nnd_kept)

    frame = _frame_points(win)
    regions = _voronoi_regions(points, frame)
    domains: list[np.ndarray] = []
    domain_area = np.full(n, np.nan)
    cut = np.ones(n, dtype=bool)
    for i, corners_i in enumerate(regions):
        if corners_i is None:
            domains.append(np.empty((0, 2)))
            continue
        poly = _polygon(corners_i)
        clipped = poly.intersection(win)
        cut[i] = not shapely.contains_xy(win, corners_i[:, 0], corners_i[:, 1]).all()
        if not cut[i]:
            domain_area[i] = _shoelace(corners_i)
        domains.append(np.asarray(clipped.exterior.coords)[:-1] if clipped.geom_type == "Polygon"
                       and not clipped.is_empty else np.empty((0, 2)))
    vdri = _ri(domain_area[~cut])

    # Random patterns of as many cells in the same window.
    samples = int(samples)
    budget = max(1, MAX_RANDOM_POINTS // max(n, 1))
    samples_run = min(samples, budget)
    rng = np.random.default_rng(int(seed))

    def told(s: int) -> None:
        if progress is not None:
            progress("random patterns", s, samples_run)

    random_nnri, random_vdri = _random_indices(rng, win, n, samples_run, frame, told)

    # The density recovery profile.
    spacing = math.sqrt(2.0 / (math.sqrt(3.0) * density))
    width = float(bin_width_um) if bin_width_um else nice_bin(spacing / 5)
    bins = int(num_bins) if num_bins else max(4, min(60, math.ceil(2.5 * spacing / width)))
    if width <= 0 or not 1 <= bins <= 200:
        raise ValueError("The profile needs a bin wider than 0 and 1 to 200 bins")
    drp = edge_corrected_drp(points, win, bin_width=width, num_bins=bins)

    # The fields.
    field_area = np.array([float(_polygon(f).area) if len(f) >= 3 else np.nan for f in fields])
    field_diameter = 2 * np.sqrt(field_area / np.pi)
    with_field = [f for f in fields if len(f) >= 3]
    union = shapely.union_all([_polygon(f) for f in with_field]) if with_field else None
    summed = float(np.nansum(field_area)) if with_field else float("nan")
    coverage_union = summed / union.area if union is not None and union.area > 0 else float("nan")
    covered = float(union.intersection(win).area / area_um2) if union is not None else float("nan")
    mean_field, sd_field, n_field = _stats(field_area)
    mean_diam, sd_diam, _ = _stats(field_diameter)
    mean_nnd, sd_nnd, n_nnd = _stats(nnd_kept)
    mean_dom, sd_dom, n_dom = _stats(domain_area[~cut])

    rows = []
    for i, c in enumerate(kept):
        rows.append({
            "Volume": c.volume, "CellID": c.id, "Label": c.label,
            "SomaX_um": float(points[i, 0]), "SomaY_um": float(points[i, 1]),
            "SomaDiameter_um": float(c.soma_diameter_um), "SomaLocationID": c.soma_location,
            "NearestNeighbor_um": float(nnd[i]), "NearestCellID": int(kept[int(nearest[i])].id),
            "ToEdge_um": float(to_edge[i]), "NearEdge": bool(edge[i]),
            "DomainArea_um2": float(domain_area[i]), "DomainCut": bool(cut[i]),
            "FieldArea_um2": float(field_area[i]), "FieldDiameter_um": float(field_diameter[i]),
            "AxonLeftOut": int(c.axon_left_out),
        })
    frame_cells = pd.DataFrame(rows, columns=CELL_COLUMNS)

    def interval(values):
        values = values[np.isfinite(values)]
        if not len(values):
            return [float("nan"), float("nan")]
        return [float(np.percentile(values, 2.5)), float(np.percentile(values, 97.5))]

    summary = {
        "window": window, "window_label": WINDOWS[window], "window_area_um2": area_um2,
        "cells": n, "density_per_mm2": density * 1e6,
        "nnd_mean_um": mean_nnd, "nnd_sd_um": sd_nnd, "nnd_n": n_nnd, "near_edge": int(edge.sum()),
        "nnri": nnri, "nnri_random_mean": _stats(random_nnri)[0], "nnri_random_95": interval(random_nnri),
        "nnri_p": _p_regular(nnri, random_nnri),
        "domain_mean_um2": mean_dom, "domain_sd_um2": sd_dom, "domains": n_dom, "domains_cut": int(cut.sum()),
        "vdri": vdri, "vdri_random_mean": _stats(random_vdri)[0], "vdri_random_95": interval(random_vdri),
        "vdri_p": _p_regular(vdri, random_vdri),
        "samples": samples_run, "samples_asked": samples, "seed": int(seed),
        "hexagonal_spacing_um": spacing,
        "drp_bin_um": drp.bin_width, "drp_bins": len(drp.counts),
        "effective_radius_um": drp.effective_radius, "maximal_radius_um": drp.maximal_radius,
        "packing_factor": drp.packing_factor,
        "fields": n_field, "field_area_mean_um2": mean_field, "field_area_sd_um2": sd_field,
        "field_diameter_mean_um": mean_diam, "field_diameter_sd_um": sd_diam,
        "coverage_union": coverage_union, "coverage_density": density * mean_field if n_field else float("nan"),
        "window_covered": covered,
        "field_to_spacing": mean_diam / mean_nnd if n_field and n_nnd and mean_nnd > 0 else float("nan"),
        "left_out": len(left_out),
    }
    return Mosaic(frame_cells, win, window, drp, summary, domains, random_nnri, random_vdri, left_out,
                  fields)


CELL_COLUMNS = ["Volume", "CellID", "Label", "SomaX_um", "SomaY_um", "SomaDiameter_um", "SomaLocationID",
                "NearestNeighbor_um", "NearestCellID", "ToEdge_um", "NearEdge", "DomainArea_um2", "DomainCut",
                "FieldArea_um2", "FieldDiameter_um", "AxonLeftOut"]


def cells_frame(m: Mosaic) -> pd.DataFrame:
    """Each cell of the mosaic, then those left out (with why)."""
    out = m.cells.copy()
    out["LeftOut"] = ""
    if m.left_out:
        extra = pd.DataFrame([{**r, "LeftOut": r["Why"]} for r in m.left_out]).drop(columns=["Why"])
        out = pd.concat([out, extra], ignore_index=True)
    # IDs stay whole numbers (a blank in a left-out row would make them 66702.0).
    for column in ("CellID", "SomaLocationID", "NearestCellID", "AxonLeftOut"):
        if column in out:
            out[column] = pd.to_numeric(out[column], errors="coerce").round().astype("Int64")
    return out


def drp_frame(m: Mosaic) -> pd.DataFrame:
    """The density recovery profile, a row per bin, densities per mm²."""
    d = m.drp
    if d is None:
        return pd.DataFrame(columns=["From_um", "To_um", "Cells", "AreaInWindow_um2", "Density_per_mm2"])
    return pd.DataFrame({
        "From_um": d.edges[:-1], "To_um": d.edges[1:], "Cells": d.counts,
        "AreaInWindow_um2": d.areas, "Density_per_mm2": d.density * 1e6,
        "MeanDensity_per_mm2": d.mean_density * 1e6,
    })


def _fmt(v, digits: int = 3) -> str:
    if v is None:
        return "—"
    if isinstance(v, float) and not np.isfinite(v):
        return "—"
    if isinstance(v, float):
        return f"{v:.0f}" if abs(v) >= 10 ** digits else f"{v:.{digits}g}"
    return str(v)


def summary_rows(m: Mosaic) -> list[tuple[str, str, str]]:
    """The mosaic in rows: what, the number, and what it is."""
    s = m.summary
    lo, hi = s["nnri_random_95"]
    vlo, vhi = s["vdri_random_95"]
    return [
        ("Cells", str(s["cells"]), f"with a soma in the window; {s['left_out']} left out"),
        ("Window", s["window_label"], f"{s['window_area_um2'] / 1e6:.4g} mm²"),
        ("Density", f"{s['density_per_mm2']:.4g} per mm²", "cells over the window's area"),
        ("Nearest neighbor", f"{_fmt(s['nnd_mean_um'])} ± {_fmt(s['nnd_sd_um'])} µm",
         f"mean ± SD of {s['nnd_n']} cells; {s['near_edge']} nearer the edge than their nearest neighbor left out"),
        ("Regularity index (nearest neighbor)", _fmt(s["nnri"]),
         f"random: {_fmt(s['nnri_random_mean'])} (95 % {_fmt(lo)} to {_fmt(hi)}), p = {_fmt(s['nnri_p'], 2)}"),
        ("Voronoi domain", f"{_fmt(s['domain_mean_um2'])} ± {_fmt(s['domain_sd_um2'])} µm²",
         f"{s['domains']} domains the edge does not cut; {s['domains_cut']} cut"),
        ("Regularity index (Voronoi)", _fmt(s["vdri"]),
         f"random: {_fmt(s['vdri_random_mean'])} (95 % {_fmt(vlo)} to {_fmt(vhi)}), p = {_fmt(s['vdri_p'], 2)}"),
        ("Effective radius", f"{_fmt(s['effective_radius_um'])} µm",
         f"Rodieck's, from the profile ({_fmt(s['drp_bin_um'])} µm bins)"),
        ("Packing factor", _fmt(s["packing_factor"]),
         f"(effective / maximal radius)², maximal {_fmt(s['maximal_radius_um'])} µm; 0 random, 1 hexagonal"),
        ("Field diameter", f"{_fmt(s['field_diameter_mean_um'])} ± {_fmt(s['field_diameter_sd_um'])} µm",
         f"circle of the hull's area, {s['fields']} cells"),
        ("Coverage (union)", _fmt(s["coverage_union"]), "fields' summed area over the area they cover"),
        ("Coverage (density × area)", _fmt(s["coverage_density"]), "density times the mean field area"),
        ("Window covered", _fmt(s["window_covered"]), "share of the window inside a field"),
        ("Field diameter ÷ spacing", _fmt(s["field_to_spacing"]), "mean field diameter over mean nearest neighbor"),
    ]


# -- figures and files -------------------------------------------------------------
def _new_figure(width: float, height: float):
    from matplotlib.figure import Figure

    return Figure(figsize=(width, height), layout="constrained")


def map_plot(m: Mosaic, *, title: str | None = None, show_fields: bool = True, show_domains: bool = True):
    """The window, each cell's field and Voronoi domain, and its soma, top down, +Y up.
    A domain the edge cuts is dashed; a soma nearer the edge than its nearest
    neighbor is hollow."""
    from matplotlib.patches import Polygon as Patch

    fig = _new_figure(6.4, 6.0)
    ax = fig.subplots()
    win = np.asarray(m.window.exterior.coords)
    ax.add_patch(Patch(win, closed=True, fill=True, fc="#f4f4f4", ec="#555555", lw=1.2, zorder=0))
    cells = m.cells
    if show_domains:
        for corners, cut in zip(m.domains, cells["DomainCut"], strict=True):
            if len(corners) >= 3:
                ax.add_patch(Patch(corners, closed=True, fill=False, ec="#8c8c8c", lw=0.6,
                                   ls="--" if cut else "-", zorder=1))
    if show_fields:
        for f in m.fields:
            if len(f) >= 3:
                ax.add_patch(Patch(f, closed=True, fill=True, fc="#1f77b4", alpha=0.08, ec="#1f77b4",
                                   lw=0.6, zorder=2))
    near = cells["NearEdge"].astype(bool).to_numpy()
    x, y = cells["SomaX_um"].to_numpy(), cells["SomaY_um"].to_numpy()
    ax.scatter(x[~near], y[~near], s=22, c="#d62728", zorder=3, label="soma")
    ax.scatter(x[near], y[near], s=22, facecolors="none", edgecolors="#d62728", zorder=3,
               label="soma, nearer the edge than its neighbor")
    ax.set_aspect("equal")
    ax.autoscale_view()
    ax.set_xlabel("X (µm)")
    ax.set_ylabel("Y (µm)")
    ax.legend(fontsize=7, loc="upper right", framealpha=0.8)
    s = m.summary
    ax.set_title(title or f"{s['cells']} cells, {s['density_per_mm2']:.4g} per mm²", fontsize=10)
    fig.supxlabel(f"Window: {s['window_label']}. Fields shaded, Voronoi domains outlined "
                  "(dashed where the edge cuts them).", fontsize=7)
    return fig


def drp_plot(m: Mosaic, *, title: str | None = None):
    """The density recovery profile: density per mm² by distance, the mean dashed,
    the effective radius marked."""
    d = m.drp
    fig = _new_figure(6.4, 3.6)
    ax = fig.subplots()
    if d is not None:
        ax.bar(d.edges[:-1], d.density * 1e6, width=d.bin_width, align="edge", color="#7f7f7f",
               edgecolor="white", lw=0.5)
        ax.axhline(d.mean_density * 1e6, ls="--", color="#d62728", lw=1, label="mean density")
        if d.effective_radius > 0:
            ax.axvline(d.effective_radius, ls=":", color="#1f77b4", lw=1.2,
                       label=f"effective radius {d.effective_radius:.3g} µm")
        ax.legend(fontsize=7, loc="lower right")
    ax.set_xlabel("Distance from each cell (µm)")
    ax.set_ylabel("Cells per mm²")
    s = m.summary
    ax.set_title(title or f"Density recovery profile, packing factor {s['packing_factor']:.2f}", fontsize=10)
    fig.supxlabel("Rodieck (1991), each annulus counting only its area inside the window", fontsize=7)
    return fig


def about_lines(m: Mosaic) -> list[tuple[str, str]]:
    """What each sheet and column is."""
    s = m.summary
    return [
        ("Window", f"{s['window_label']}: {s['window_area_um2']:.6g} µm²"),
        ("Soma", "the centre of each cell's largest cell-body annotation; a cell whose largest is under "
                 f"{MIN_SOMA_UM:g} µm across has none here and is left out"),
        ("Field", "the convex hull of the cell's annotations in the plane, the axon left out where a person "
                  "said it starts"),
        ("Edges", "a cell nearer the window's edge than to its nearest neighbor has no nearest neighbor counted "
                  "(NearEdge); a Voronoi domain the edge cuts is not measured (DomainCut); the density recovery "
                  "profile counts only each annulus's area inside the window (Rodieck 1991)"),
        ("Regularity index", "mean over SD, of the nearest-neighbor distances or of the Voronoi domains' areas "
                             "(Wässle and Riemann 1978)"),
        ("Random", f"{s['samples']} patterns of {s['cells']} points uniform in the same window, edges treated the "
                   f"same way, seed {s['seed']}; p is the share at least as regular, (k + 1) / (n + 1)"),
        ("Effective radius", "Rodieck's: the radius of a hole with the profile's dip below the mean density, up "
                             "to the first bin that reaches it"),
        ("Packing factor", "(effective radius / maximal radius)², the maximal the spacing of a hexagonal mosaic "
                           "of this density: 0 for random points, 1 for a perfect hexagonal mosaic"),
        ("Coverage (union)", "the fields' summed area over the area they cover together"),
        ("Coverage (density × area)", "the density times the mean field area (Wässle, Peichl and Boycott 1981)"),
        ("Field diameter ÷ spacing", "the mean field diameter (circle of the hull's area) over the mean "
                                     "nearest-neighbor distance"),
        ("Units", "µm and µm² in the volume's frame, as the cells are drawn (live registration and section "
                  "correction as the volume's defaults); densities per mm²"),
    ]


def mosaic_to_xlsx(m: Mosaic, *, made=()) -> bytes:
    """Summary, Cells (those left out last), Profile, Random and About."""
    import io

    rows = summary_rows(m)
    s = m.summary
    sheets = {
        "Summary": pd.DataFrame(rows, columns=["Measure", "Value", "What it is"]),
        "Numbers": pd.DataFrame([(k, json_value(v)) for k, v in s.items()], columns=["Key", "Value"]),
        "Cells": cells_frame(m),
        "Profile": drp_frame(m),
        "Random": pd.DataFrame({"NearestNeighborRI": m.random_nnri, "VoronoiRI": m.random_vdri}),
        "About": pd.DataFrame([*made, *about_lines(m)], columns=["Item", "What it is"]),
    }
    buffer = io.BytesIO()
    with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
        for name, frame in sheets.items():
            frame.to_excel(writer, sheet_name=name, index=False)
    return buffer.getvalue()


def json_value(v):
    """A summary value as JSON or a spreadsheet takes it: NaN and inf as None."""
    if isinstance(v, (list, tuple)):
        return [json_value(x) for x in v] if not isinstance(v, str) else v
    if isinstance(v, float) and not np.isfinite(v):
        return None
    if isinstance(v, np.generic):
        return json_value(v.item())
    return v

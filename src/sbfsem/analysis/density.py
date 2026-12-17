"""Synapse density along a cell's dendrites, and each synapse's direction from a soma.

The analysis plan's A2 and A6 (``docs/context/analysis-gaps-plan-2026-12-15.md``).

**Cable.**  A cell's links, as :func:`sbfsem.analysis.branches.arbor` cuts
them, are sampled every :data:`SAMPLE_STEP_UM` µm.  The *dendritic* cable
leaves out the soma's own links, the part of a process's first link inside
the soma, and the axon where a person says it starts; the *whole* cable is
every link of the cell, the soma's and the axon's included.  A link the soma
cannot reach along links (a fragment) is dendritic cable with no path
distance.

**Where a synapse is.**  Each synapse is one annotation (the ``Unique`` one,
as everywhere in the library), placed on the skeleton as the Synapse distance
card places it (:mod:`sbfsem.analysis.synapse_distance`: ``annotation`` or
``segment``).  It is on the soma when it is placed on a soma annotation or on
the part of a link inside the soma, on the axon when on an axon link, and on
a dendrite otherwise.  Its path distance is from the soma's center (the
largest annotation) along links: the Synapse distance card's
``PathDistance_um``.

**Density.**  Synapses (or, grouped by partner, contacts: one synapse with one
partner, as the Input composition card counts them) on the dendrites, per µm
of dendritic cable; beside it, every synapse on the side per µm of the whole
cable.  Binned by path distance from the soma and by IPL depth, each bin's
synapses over that bin's cable.

**Maps.**  Top-down, smoothed two-dimensional histograms of the dendritic
cable and of the synapses on it, by Eilers and Goeman's smoother (2004), as
Patterson et al. (2024, eNeuro) mapped a smooth monostratified ganglion
cell's synapses and dendrites (there with ``λ = 1``, the bins 9.7 µm for the
synapses and 6.3 µm for the dendrites, and the dendrites' annotations counted
rather than their length).

**Direction.**  The angle in the section plane of the vector from a soma to
each synapse: 0° along +X and 90° along +Y, as the top-down figures draw
them (+Y up; Viking draws +Y down).  From the cell's own soma, or from each
partner's: Patterson et al. (2022, Curr Biol) took the angle from each
presynaptic starburst amacrine cell's soma to its synapses onto one recursive
monostratified ganglion cell.  A partner whose largest annotation is under
:data:`MIN_SOMA_UM` across has no soma to measure from: most of a cell's
partners are pieces of dendrite.  The Rayleigh test is CircStat's
``circ_rtest`` (Berens 2009, after Zar 1999), the test that paper used.
"""

from __future__ import annotations

import io
import math

import numpy as np
import pandas as pd

from . import composition as composition_analysis
from .composition import UNIDENTIFIED
from .synapse_distance import (
    _GRAY,
    _path_to,
    _place_synapses,
    _synapse_points,
    figure_bytes,
)

#: Where along a link the cable is sampled, µm.
SAMPLE_STEP_UM = 0.25
#: The path-distance bins, µm.
DISTANCE_STEP_UM = 5.0
#: The IPL depth bins, percent of the IPL.
DEPTH_STEP_PCT = 5.0
#: The density maps' bins, µm, and the smoother's λ (Patterson 2024's).
MAP_BIN_UM = 5.0
MAP_SMOOTHING = 1.0
#: At most this many map bins along X or along Y.
MAX_MAP_BINS = 400
#: The polar histograms' bins, degrees.
ANGLE_BIN_DEG = 30.0
#: Whose soma a synapse's direction is measured from.
DIRECTION_FROM = {
    "cell": "This cell's soma",
    "partner": "Each partner's soma (the partners must be loaded)",
}
#: A soma is at least this wide, µm: a partner whose largest annotation is
#: narrower is a piece of dendrite, with no soma to measure a direction from
#: (on c10912's 41 starburst partners in Inferior Monkey, the 7 with a soma are
#: 7.8 to 9.6 µm across and the other 34 at most 2.0 µm).
MIN_SOMA_UM = 5.0
REGIONS = ("dendrite", "soma", "axon")
#: The row and the line every synapse on the side is counted in.
ALL = "All synapses"
#: A figure draws at most this many groups (besides :data:`ALL`).
FIGURE_GROUPS = 6
#: A bin with less dendritic cable than this, µm, is not drawn: one synapse
#: over a micron of cable is a spike, not a density (the tables keep it).
MIN_BIN_CABLE_UM = 5.0
#: Nearer the soma's center than this in the plane, µm, a point has no direction.
_NO_DIRECTION_UM = 1e-6

SAMPLE_COLUMNS = ["X_um", "Y_um", "Z_um", "Length_um", "PathDistance_um", "Region"]
PLACE_COLUMNS = ["SynapseID", "LocationID", "Region", "PathDistance_um", "SkeletonLocationID",
                 "OffsetFromSkeleton_um", "X_um", "Y_um", "Z_um"]
DENSITY_COLUMNS = ["Volume", "CellID", "Side", "Group", "Identified", "Count", "Dendrite", "Soma",
                   "Axon", "PerUm", "Per100um", "PerUmWholeCable"]
BIN_COLUMNS = ["Group", "From", "To", "Cable_um", "Count", "PerUm"]
DIRECTION_COLUMNS = ["Volume", "CellID", "Side", "Group", "SynapseID", "LocationID", "SynapseType",
                     "LabelDetails", "PartnerID", "PartnerLabel", "Region", "From", "FromID", "Angle_deg",
                     "Distance2D_um"]
RAYLEIGH_COLUMNS = ["Group", "N", "MeanAngle_deg", "R", "Z", "P", "AngularDeviation_deg"]


# -- the cable ----------------------------------------------------------------------
def cable_samples(tree, *, step_um: float = SAMPLE_STEP_UM) -> pd.DataFrame:
    """The cell's links (soma's left out) as points every ``step_um`` µm or less,
    each with the length it stands for, its path distance from the soma's
    center (NaN on a fragment the soma does not reach) and its region
    (``dendrite`` or ``axon``).  Columns :data:`SAMPLE_COLUMNS`."""
    if step_um <= 0:
        raise ValueError("step_um must be positive")
    links = np.asarray(tree.links, dtype=float).reshape(-1, 2, 3)
    if not len(links):
        return pd.DataFrame(columns=SAMPLE_COLUMNS)
    skeleton = tree.skeleton
    nodes = np.asarray(tree.link_nodes, dtype=np.int64).reshape(-1, 2)
    start = np.asarray(tree.link_from, dtype=float)
    p0, p1 = links[:, 0], links[:, 1]
    length = np.linalg.norm(p1 - p0, axis=1)
    full = np.array([np.linalg.norm(skeleton.xyz[int(b)] - skeleton.xyz[int(a)]) for a, b in nodes])
    d_a = np.array([skeleton.from_soma.get(int(a), np.nan) for a in nodes[:, 0]])
    d_b = np.array([skeleton.from_soma.get(int(b), np.nan) for b in nodes[:, 1]])
    count = np.maximum(1, np.ceil(length / step_um)).astype(np.int64)
    which = np.repeat(np.arange(len(links)), count)
    k = np.arange(int(count.sum())) - np.repeat(np.cumsum(count) - count, count)
    s = (k + 0.5) / count[which] * length[which]
    with np.errstate(invalid="ignore", divide="ignore"):
        frac = np.where(length[which] > 0, s / length[which], 0.0)
    points = p0[which] + frac[:, None] * (p1 - p0)[which]
    via_a = d_a[which] + start[which] * full[which] + s
    via_b = d_b[which] + (length[which] - s)
    path = np.fmin(via_a, via_b)
    axon = np.asarray(tree.link_axon, dtype=bool)[which]
    return pd.DataFrame({
        "X_um": points[:, 0], "Y_um": points[:, 1], "Z_um": points[:, 2],
        "Length_um": length[which] / count[which], "PathDistance_um": path,
        "Region": np.where(axon, "axon", "dendrite"),
    })


def cable_totals(tree, samples: pd.DataFrame) -> dict[str, float]:
    """The cable in µm: ``dendritic_um``, ``axon_um``, ``soma_um`` (the soma's
    links and a process's first link inside it), ``whole_um`` (every link) and
    ``not_reached_um`` (dendritic cable the soma does not reach)."""
    skeleton = tree.skeleton
    whole = 0.0
    for a, b in skeleton.graph.edges():
        if a in skeleton.xyz and b in skeleton.xyz and a != b:
            whole += float(np.linalg.norm(skeleton.xyz[b] - skeleton.xyz[a]))
    if samples.empty:
        return {"dendritic_um": 0.0, "axon_um": 0.0, "soma_um": whole, "whole_um": whole,
                "not_reached_um": 0.0}
    weight = samples["Length_um"].to_numpy(dtype=float)
    dendrite = (samples["Region"] == "dendrite").to_numpy()
    dendritic = float(weight[dendrite].sum())
    axon = float(weight[~dendrite].sum())
    unreached = float(weight[dendrite & samples["PathDistance_um"].isna().to_numpy()].sum())
    return {"dendritic_um": dendritic, "axon_um": axon,
            "soma_um": max(whole - dendritic - axon, 0.0), "whole_um": whole,
            "not_reached_um": unreached}


# -- where each synapse is ------------------------------------------------------------
def synapse_places(neuron, tree, *, placement: str = "annotation") -> pd.DataFrame:
    """Each synapse's place on the skeleton (as the Synapse distance card's),
    its region (:data:`REGIONS`) and path distance from the soma's center.
    Columns :data:`PLACE_COLUMNS`."""
    points = _synapse_points(neuron)
    if points.empty:
        return pd.DataFrame(columns=PLACE_COLUMNS)
    skeleton = tree.skeleton
    xyz = points[["Xum", "Yum", "Zum"]].to_numpy(dtype=float)
    places = _place_synapses(skeleton, xyz, placement)
    in_soma = set(tree.soma.location_ids)
    axon_ids = set(tree.axon_ids)
    index: dict[tuple[int, int], tuple[int, bool]] = {}
    for i, (a, b) in enumerate(np.asarray(tree.link_nodes, dtype=np.int64).reshape(-1, 2)):
        index[(int(a), int(b))] = (i, False)
        index[(int(b), int(a))] = (i, True)
    start = np.asarray(tree.link_from, dtype=float)
    on_axon = np.asarray(tree.link_axon, dtype=bool)
    rows = []
    for k, place in enumerate(places):
        if place.a == place.b:
            node = place.a
            region = "soma" if node in in_soma else "axon" if node in axon_ids else "dendrite"
        elif (place.a, place.b) in index:
            i, flipped = index[(place.a, place.b)]
            s = 1.0 - place.t if flipped else place.t
            region = "soma" if s < start[i] else "axon" if on_axon[i] else "dendrite"
        else:   # a link between two soma annotations
            region = "soma"
        rows.append({
            "SynapseID": int(points["SynapseID"].iloc[k]),
            "LocationID": int(points["LocationID"].iloc[k]),
            "Region": region,
            "PathDistance_um": _path_to(place, skeleton.from_soma),
            "SkeletonLocationID": int(place.nearest),
            "OffsetFromSkeleton_um": float(place.offset),
            "X_um": float(xyz[k, 0]), "Y_um": float(xyz[k, 1]), "Z_um": float(xyz[k, 2]),
        })
    return pd.DataFrame(rows, columns=PLACE_COLUMNS)


def _unit(group_by: str) -> str:
    return "synapse" if group_by in composition_analysis._BY_SYNAPSE else "contact"


def keyed_contacts(contacts: pd.DataFrame, places: pd.DataFrame, *, group_by: str) -> pd.DataFrame:
    """One side's contacts (:func:`sbfsem.analysis.composition.contacts`), each
    with its group (a contact in two named groups twice) and its synapse's
    place; grouped by synapse type or stratum, one row per synapse and group."""
    order = composition_analysis.composition(contacts, group_by=group_by, keep_empty_groups=True)
    keyed = composition_analysis._keyed(contacts, group_by)
    if _unit(group_by) == "synapse" and len(keyed):
        keyed = keyed.drop_duplicates(["Group", "SynapseID"])
    place = places.drop(columns=["LocationID"]).drop_duplicates("SynapseID")
    out = keyed.merge(place, on="SynapseID", how="left")
    out["Region"] = out["Region"].fillna("dendrite")
    out.attrs = {**contacts.attrs, "group_by": group_by, "unit": _unit(group_by),
                 "order": [(str(g), bool(k)) for g, k in zip(order["Group"], order["Identified"],
                                                            strict=True)]}
    return out


def _synapses(keyed: pd.DataFrame) -> pd.DataFrame:
    """Every synapse on the side once, for :data:`ALL`."""
    return keyed.drop_duplicates("SynapseID") if len(keyed) else keyed


# -- density --------------------------------------------------------------------------
def density(keyed: pd.DataFrame, cable: dict[str, float], *, volume: str = "",
            cell_id: int | None = None) -> pd.DataFrame:
    """Per group (the Input composition card's order), then :data:`ALL`: the
    count (contacts or synapses, ``attrs["unit"]``), how many are on the
    dendrites, the soma and the axon, those on the dendrites per µm and per
    100 µm of dendritic cable, and the count per µm of the whole cable.
    Columns :data:`DENSITY_COLUMNS`."""
    group_by = keyed.attrs.get("group_by", "class")
    side = keyed.attrs.get("side", "")
    order = keyed.attrs.get("order", [])
    names = [name for name, _known in order]
    identified = dict(order)
    dendritic, whole = cable["dendritic_um"], cable["whole_um"]

    def row(name: str, rows: pd.DataFrame, known: bool) -> dict:
        regions = rows["Region"].value_counts().to_dict() if len(rows) else {}
        on_dendrite = int(regions.get("dendrite", 0))
        per_um = on_dendrite / dendritic if dendritic > 0 else math.nan
        return {
            "Volume": volume, "CellID": cell_id, "Side": side, "Group": name, "Identified": known,
            "Count": int(len(rows)), "Dendrite": on_dendrite, "Soma": int(regions.get("soma", 0)),
            "Axon": int(regions.get("axon", 0)), "PerUm": per_um, "Per100um": per_um * 100.0,
            "PerUmWholeCable": len(rows) / whole if whole > 0 else math.nan,
        }

    out = [row(n, keyed[keyed["Group"] == n], identified.get(n, n not in UNIDENTIFIED)) for n in names]
    out.append(row(ALL, _synapses(keyed), True))
    frame = pd.DataFrame(out, columns=DENSITY_COLUMNS)
    frame.attrs = {"side": side, "group_by": group_by, "unit": keyed.attrs.get("unit", "contact"),
                   **{f"cable_{k}": v for k, v in cable.items()}}
    return frame


def _edges(values: np.ndarray, step: float, *, from_zero: bool) -> np.ndarray:
    finite = values[np.isfinite(values)]
    if not len(finite):
        return np.empty(0)
    lo = 0.0 if from_zero else math.floor(finite.min() / step) * step
    hi = math.floor(finite.max() / step) * step + step
    return np.arange(lo, hi + step / 2, step)


def _binned(keyed: pd.DataFrame, value: str, sample_values: np.ndarray, weights: np.ndarray,
            step: float, *, from_zero: bool, groups: list[str]) -> pd.DataFrame:
    on = keyed[keyed["Region"] == "dendrite"] if len(keyed) else keyed
    synapse_values = on[value].to_numpy(dtype=float) if len(on) else np.empty(0)
    edges = _edges(np.concatenate([sample_values, synapse_values]), step, from_zero=from_zero)
    if len(edges) < 2:
        return pd.DataFrame(columns=BIN_COLUMNS)
    have = np.isfinite(sample_values)
    cable = np.histogram(sample_values[have], bins=edges, weights=weights[have])[0]
    rows = []
    for name in [ALL, *groups]:
        rows_of = _synapses(on) if name == ALL else on[on["Group"] == name]
        vals = rows_of[value].to_numpy(dtype=float) if len(rows_of) else np.empty(0)
        counts = np.histogram(vals[np.isfinite(vals)], bins=edges)[0]
        for i in range(len(edges) - 1):
            rows.append({"Group": name, "From": float(edges[i]), "To": float(edges[i + 1]),
                         "Cable_um": float(cable[i]), "Count": int(counts[i]),
                         "PerUm": counts[i] / cable[i] if cable[i] > 0 else math.nan})
    return pd.DataFrame(rows, columns=BIN_COLUMNS)


def by_distance(keyed: pd.DataFrame, samples: pd.DataFrame, *, step_um: float = DISTANCE_STEP_UM,
                groups: list[str] | None = None) -> pd.DataFrame:
    """Each ``step_um`` bin of path distance from the soma's center: its
    dendritic cable, the synapses on it (all, and each of ``groups``) and
    their density.  ``From`` and ``To`` are µm; cable and synapses the soma
    does not reach are left out.  Columns :data:`BIN_COLUMNS`."""
    if step_um <= 0:
        raise ValueError("step_um must be positive")
    dend = samples[samples["Region"] == "dendrite"]
    out = _binned(keyed, "PathDistance_um", dend["PathDistance_um"].to_numpy(dtype=float),
                  dend["Length_um"].to_numpy(dtype=float), step_um, from_zero=True,
                  groups=list(groups or []))
    out.attrs = {"unit": "um", "step": step_um}
    return out


def by_depth(keyed: pd.DataFrame, samples: pd.DataFrame, sample_depth_pct, *,
             step_pct: float = DEPTH_STEP_PCT, groups: list[str] | None = None) -> pd.DataFrame:
    """As :func:`by_distance`, by IPL depth (percent, 0 at the INL): the cable
    at each sample's depth (``sample_depth_pct``, one per row of ``samples``)
    and the synapses at their annotation's (``IPLDepth_pct``)."""
    if step_pct <= 0:
        raise ValueError("step_pct must be positive")
    depth = np.asarray(sample_depth_pct, dtype=float)
    if len(depth) != len(samples):
        raise ValueError("sample_depth_pct needs one depth per sample")
    dend = (samples["Region"] == "dendrite").to_numpy()
    out = _binned(keyed, "IPLDepth_pct", depth[dend], samples["Length_um"].to_numpy(dtype=float)[dend],
                  step_pct, from_zero=False, groups=list(groups or []))
    out.attrs = {"unit": "pct", "step": step_pct}
    return out


# -- maps -----------------------------------------------------------------------------
def smooth1d(values: np.ndarray, smoothing: float) -> np.ndarray:
    """Eilers and Goeman's (2004) smoother down the first axis: the solution
    of ``(I + λ² D₂'D₂ + 2λ D₁'D₁) z = y``, D₁ and D₂ the first and second
    differences.  It keeps the total."""
    y = np.asarray(values, dtype=float)
    m = y.shape[0]
    if m < 3 or smoothing <= 0:
        return y.copy()
    eye = np.eye(m)
    d1 = np.diff(eye, 1, axis=0)
    d2 = np.diff(d1, 1, axis=0)
    penalty = smoothing ** 2 * d2.T @ d2 + 2.0 * smoothing * d1.T @ d1
    return np.linalg.solve(eye + penalty, y)


def smooth2d(histogram: np.ndarray, smoothing: float = MAP_SMOOTHING) -> np.ndarray:
    """:func:`smooth1d` down the rows, then across the columns."""
    return smooth1d(smooth1d(np.asarray(histogram, dtype=float), smoothing).T, smoothing).T


def density_maps(keyed: pd.DataFrame, samples: pd.DataFrame, *, bin_um: float = MAP_BIN_UM,
                 smoothing: float = MAP_SMOOTHING, group: str = ALL) -> dict:
    """Top-down maps of the dendritic cable (µm per bin) and of ``group``'s
    synapses on it (per bin), each a smoothed histogram (:func:`smooth2d`) on
    the same grid of ``bin_um`` bins.  The arrays are indexed (y, x): row 0 is
    the lowest Y.  ``x_edges`` and ``y_edges`` are µm."""
    if bin_um <= 0:
        raise ValueError("bin_um must be positive")
    if smoothing < 0:
        raise ValueError("smoothing must be 0 or more")
    dend = samples[samples["Region"] == "dendrite"]
    on = keyed[keyed["Region"] == "dendrite"] if len(keyed) else keyed
    chosen = _synapses(on) if group == ALL else on[on["Group"] == group]
    cx = dend["X_um"].to_numpy(dtype=float)
    cy = dend["Y_um"].to_numpy(dtype=float)
    sx = chosen["X_um"].to_numpy(dtype=float) if len(chosen) else np.empty(0)
    sy = chosen["Y_um"].to_numpy(dtype=float) if len(chosen) else np.empty(0)
    keep = np.isfinite(sx) & np.isfinite(sy)
    sx, sy = sx[keep], sy[keep]
    xs, ys = np.concatenate([cx, sx]), np.concatenate([cy, sy])
    if not len(xs):
        raise ValueError("No dendritic cable to map")
    x_edges = np.arange(math.floor(xs.min() / bin_um) - 1, math.floor(xs.max() / bin_um) + 3) * bin_um
    y_edges = np.arange(math.floor(ys.min() / bin_um) - 1, math.floor(ys.max() / bin_um) + 3) * bin_um
    if len(x_edges) - 1 > MAX_MAP_BINS or len(y_edges) - 1 > MAX_MAP_BINS:
        raise ValueError(f"The map would be {len(x_edges) - 1} x {len(y_edges) - 1} bins; at most "
                         f"{MAX_MAP_BINS} a side: make the bin larger")
    cable = np.histogram2d(cy, cx, bins=[y_edges, x_edges], weights=dend["Length_um"].to_numpy(dtype=float))[0]
    synapses = np.histogram2d(sy, sx, bins=[y_edges, x_edges])[0]
    return {
        "x_edges": x_edges, "y_edges": y_edges, "bin_um": float(bin_um), "smoothing": float(smoothing),
        "group": group, "n_synapses": int(len(sx)), "cable_um": float(cable.sum()),
        "cable": np.clip(smooth2d(cable, smoothing), 0.0, None),
        "synapses": np.clip(smooth2d(synapses, smoothing), 0.0, None),
    }


# -- direction ------------------------------------------------------------------------
def directions(keyed: pd.DataFrame, *, soma_xy, partner_somas: dict | None = None,
               direction_from: str = "cell", volume: str = "", cell_id: int | None = None) -> pd.DataFrame:
    """Each synapse's angle (degrees, 0 to 360: 0 along +X, 90 along +Y) and
    distance in the section plane from the cell's soma (``direction_from="cell"``:
    a synapse once per group) or from its partner's (``"partner"``: each
    contact, from ``partner_somas``, partner ID -> X, Y µm; NaN where the
    partner's soma is not given).  The axon is left out.  Columns
    :data:`DIRECTION_COLUMNS`."""
    if direction_from not in DIRECTION_FROM:
        raise ValueError(f"direction_from must be one of {sorted(DIRECTION_FROM)}")
    rows = keyed[keyed["Region"] != "axon"] if len(keyed) else keyed
    if direction_from == "cell" and len(rows):
        rows = rows.drop_duplicates(["Group", "SynapseID"])
    if not len(rows):
        return pd.DataFrame(columns=DIRECTION_COLUMNS)
    x = rows["X_um"].to_numpy(dtype=float)
    y = rows["Y_um"].to_numpy(dtype=float)
    pid = rows["PartnerID"]
    if direction_from == "cell":
        center = np.asarray(soma_xy, dtype=float).ravel()[:2]
        ox, oy = np.full(len(rows), center[0]), np.full(len(rows), center[1])
        source = ["cell"] * len(rows)
        from_id = [cell_id] * len(rows)
    else:
        somas = {int(k): np.asarray(v, dtype=float).ravel()[:2] for k, v in (partner_somas or {}).items()}
        at = [somas.get(int(p)) if not pd.isna(p) else None for p in pid]
        ox = np.array([np.nan if a is None else a[0] for a in at])
        oy = np.array([np.nan if a is None else a[1] for a in at])
        source = ["partner"] * len(rows)
        from_id = [None if pd.isna(p) else int(p) for p in pid]
    dx, dy = x - ox, y - oy
    angle = np.where(np.hypot(dx, dy) > _NO_DIRECTION_UM, np.degrees(np.arctan2(dy, dx)) % 360.0, np.nan)
    out = pd.DataFrame({
        "Volume": volume, "CellID": cell_id, "Side": rows["Side"].to_numpy(),
        "Group": rows["Group"].to_numpy(), "SynapseID": rows["SynapseID"].to_numpy(),
        "LocationID": rows["LocationID"].to_numpy(), "SynapseType": rows["SynapseType"].to_numpy(),
        "LabelDetails": (rows["LabelDetails"].to_numpy() if "LabelDetails" in rows.columns
                         else [""] * len(rows)),
        "PartnerID": pid.to_numpy(), "PartnerLabel": rows["PartnerLabel"].to_numpy(),
        "Region": rows["Region"].to_numpy(), "From": source, "FromID": from_id,
        "Angle_deg": angle, "Distance2D_um": np.hypot(dx, dy),
    }, columns=DIRECTION_COLUMNS)
    out.attrs = {"direction_from": direction_from}
    return out


def soma_width_um(neuron) -> float:
    """How wide the cell's largest annotation is, µm (twice its radius): its soma's, if it has one."""
    nodes = neuron.get_cell_nodes()
    if nodes.empty:
        return 0.0
    return 2.0 * float(nodes["Rum"].max())


def cable_direction(samples: pd.DataFrame, soma_xy) -> dict:
    """The dendritic cable's own directions from the soma, the reference for
    the synapses': the angle of every sample (degrees, as :func:`directions`)
    and the length it stands for, and their length-weighted mean angle and
    mean resultant length ``r``.  A field not centered on the soma has an ``r``
    well above 0, and its synapses' directions will lean the same way even
    when they are spread evenly along the cable."""
    dend = samples[samples["Region"] == "dendrite"] if len(samples) else samples
    if not len(dend):
        return {"angles_deg": np.empty(0), "weights": np.empty(0), "mean_deg": math.nan, "r": math.nan,
                "cable_um": 0.0}
    center = np.asarray(soma_xy, dtype=float).ravel()[:2]
    dx = dend["X_um"].to_numpy(dtype=float) - center[0]
    dy = dend["Y_um"].to_numpy(dtype=float) - center[1]
    # Cable straight above or below the soma's center has no direction.
    away = np.hypot(dx, dy) > _NO_DIRECTION_UM
    dx, dy = dx[away], dy[away]
    angles = np.degrees(np.arctan2(dy, dx)) % 360.0
    weights = dend["Length_um"].to_numpy(dtype=float)[away]
    total = float(weights.sum())
    c = float((weights * np.cos(np.radians(angles))).sum())
    s = float((weights * np.sin(np.radians(angles))).sum())
    big = math.hypot(c, s)
    return {"angles_deg": angles, "weights": weights, "cable_um": total,
            "mean_deg": math.degrees(math.atan2(s, c)) % 360.0 if big > 1e-12 else math.nan,
            "r": big / total if total > 0 else math.nan}


def rayleigh(angles_deg) -> dict:
    """The Rayleigh test of uniformity on angles in degrees (NaN left out):
    ``n``, the mean angle (0 to 360), the mean resultant length ``r``, the
    statistic ``z = R²/n`` (R = n r), ``p`` by Zar's approximation (CircStat's
    ``circ_rtest``) and the angular deviation ``√(2(1 - r))`` in degrees
    (CircStat's ``circ_std``).  Fewer than two angles: no test (NaN)."""
    a = np.radians(np.asarray(angles_deg, dtype=float))
    a = a[np.isfinite(a)]
    n = int(len(a))
    if n == 0:
        return {"n": 0, "mean_deg": math.nan, "r": math.nan, "z": math.nan, "p": math.nan,
                "angular_deviation_deg": math.nan}
    c, s = float(np.cos(a).sum()), float(np.sin(a).sum())
    big_r = math.hypot(c, s)
    r = big_r / n
    mean = math.degrees(math.atan2(s, c)) % 360.0 if big_r > 1e-12 else math.nan
    deviation = math.degrees(math.sqrt(max(2.0 * (1.0 - r), 0.0)))
    if n < 2:
        return {"n": n, "mean_deg": mean, "r": r, "z": math.nan, "p": math.nan,
                "angular_deviation_deg": deviation}
    z = big_r ** 2 / n
    p = math.exp(math.sqrt(1.0 + 4.0 * n + 4.0 * (n ** 2 - big_r ** 2)) - (1.0 + 2.0 * n))
    return {"n": n, "mean_deg": mean, "r": r, "z": z, "p": min(max(p, 0.0), 1.0),
            "angular_deviation_deg": deviation}


def direction_summary(table: pd.DataFrame, groups: list[str]) -> pd.DataFrame:
    """The Rayleigh test (:func:`rayleigh`) per group, then for every synapse
    (:data:`ALL`: from the cell's soma each synapse once, from partners' each
    contact with a soma).  Columns :data:`RAYLEIGH_COLUMNS`."""
    rows = []
    every = table.drop_duplicates("SynapseID") if (
        len(table) and table.attrs.get("direction_from", "cell") == "cell") else (
        table.drop_duplicates(["SynapseID", "PartnerID"]) if len(table) else table)
    for name, part in [*((g, table[table["Group"] == g]) for g in groups), (ALL, every)]:
        test = rayleigh(part["Angle_deg"] if len(part) else [])
        rows.append({"Group": name, "N": test["n"], "MeanAngle_deg": test["mean_deg"], "R": test["r"],
                     "Z": test["z"], "P": test["p"], "AngularDeviation_deg": test["angular_deviation_deg"]})
    return pd.DataFrame(rows, columns=RAYLEIGH_COLUMNS)


# -- figures --------------------------------------------------------------------------
def _figure_groups(table: pd.DataFrame, colors: dict[str, str], *, count: str = "Dendrite") -> list[str]:
    """The groups a figure draws: the identified ones with the most synapses."""
    known = table[(table["Group"] != ALL) & table["Identified"].astype(bool) & (table[count] > 0)]
    known = known.sort_values(count, ascending=False, kind="stable")
    return [str(g) for g in known["Group"].head(FIGURE_GROUPS)]


def _color(name: str, colors: dict[str, str]) -> str:
    return "#222222" if name == ALL else colors.get(name, _GRAY)


def _new_figure(width: float, height: float):
    from matplotlib.figure import Figure

    return Figure(figsize=(width, height), layout="constrained")


def binned_plot(bins: pd.DataFrame, groups: list[str], colors: dict[str, str], *,
                axis: str = "distance", title: str | None = None):
    """Cable per bin above (bars) and each group's synapses per µm below
    (steps); by IPL depth (``axis="depth"``) the depth runs down, as the IPL does."""
    fig = _new_figure(7.0, 5.2)
    depth = axis == "depth"
    if depth:
        top, low = fig.subplots(1, 2, sharey=True)
    else:
        top, low = fig.subplots(2, 1, sharex=True, height_ratios=[1, 2])
    if bins.empty:
        top.text(0.5, 0.5, "No dendritic cable to bin", ha="center", va="center", transform=top.transAxes)
        return fig
    every = bins[bins["Group"] == ALL]
    lo, hi = every["From"].to_numpy(), every["To"].to_numpy()
    mid, width = (lo + hi) / 2, hi - lo
    label = "IPL depth (%)" if depth else "Path distance from the soma (µm)"
    if depth:
        top.barh(mid, every["Cable_um"], height=width * 0.9, color="#bbbbbb")
        top.set_xlabel("Dendritic cable (µm)")
        top.set_ylabel(label)
        top.invert_yaxis()
    else:
        top.bar(mid, every["Cable_um"], width=width * 0.9, color="#bbbbbb")
        top.set_ylabel("Dendritic cable (µm)")
    for name in [ALL, *groups]:
        part = bins[bins["Group"] == name]
        if part.empty:
            continue
        values = np.where(part["Cable_um"].to_numpy(dtype=float) >= MIN_BIN_CABLE_UM,
                          part["PerUm"].to_numpy(dtype=float), np.nan)
        pos = ((part["From"] + part["To"]) / 2).to_numpy()
        kwargs = {"color": _color(name, colors), "lw": 2.2 if name == ALL else 1.4,
                  "label": name, "marker": "o", "ms": 2.5}
        if depth:
            low.plot(values, pos, **kwargs)
        else:
            low.plot(pos, values, **kwargs)
    if depth:
        low.set_xlabel("Synapses per µm of dendrite")
    else:
        low.set_xlabel(label)
        low.set_ylabel("Synapses per µm of dendrite")
    low.legend(fontsize=7, frameon=False, loc="best")
    if title:
        fig.suptitle(title, fontsize=10)
    fig.supxlabel(f"Bins with less than {MIN_BIN_CABLE_UM:g} µm of dendrite have no density drawn",
                  fontsize=7)
    return fig


def map_plot(maps: dict, *, soma_xy=None, title: str | None = None):
    """The cable map beside the synapse map, +Y up, the soma's center marked."""
    fig = _new_figure(9.0, 4.4)
    axes = fig.subplots(1, 2, sharex=True, sharey=True)
    extent = (maps["x_edges"][0], maps["x_edges"][-1], maps["y_edges"][0], maps["y_edges"][-1])
    panels = [("cable", "Dendritic cable (µm per bin)", "Greys"),
              ("synapses", f"{maps['group']} (per bin), n = {maps['n_synapses']}", "viridis")]
    for ax, (key, name, cmap) in zip(axes, panels, strict=True):
        image = ax.imshow(maps[key], origin="lower", extent=extent, cmap=cmap, interpolation="nearest")
        ax.set_aspect("equal")
        ax.set_title(name, fontsize=9)
        ax.set_xlabel("X (µm)")
        fig.colorbar(image, ax=ax, shrink=0.8)
        if soma_xy is not None:
            ax.plot([soma_xy[0]], [soma_xy[1]], marker="o", ms=7, mfc="none", mec="#d62728", mew=1.5)
    axes[0].set_ylabel("Y (µm)")
    fig.suptitle(title or "", fontsize=10)
    fig.supxlabel(f"Bins {maps['bin_um']:g} µm, smoothed (Eilers and Goeman 2004, "
                  f"λ = {maps['smoothing']:g}); the soma's center circled", fontsize=7)
    return fig


def polar_plot(table: pd.DataFrame, summary: pd.DataFrame, groups: list[str], colors: dict[str, str], *,
               bin_deg: float = ANGLE_BIN_DEG, title: str | None = None, cable: dict | None = None):
    """A polar histogram for every synapse and for each group: count per
    ``bin_deg`` bin, 0° along +X, counterclockwise to +Y, with the mean
    vector (its length r times the tallest bin) and the Rayleigh p.  With
    ``cable`` (:func:`cable_direction`), each panel also outlines what its
    synapses would show if they were spread evenly along the dendrites."""
    if bin_deg <= 0 or 360.0 % bin_deg > 1e-9:
        raise ValueError("bin_deg must divide 360")
    names = [ALL, *groups]
    n = len(names)
    cols = min(n, 4)
    rows = math.ceil(n / cols)
    fig = _new_figure(2.6 * cols, 2.8 * rows + 0.4)
    edges = np.radians(np.arange(0.0, 360.0 + bin_deg / 2, bin_deg))
    tests = summary.set_index("Group")
    every = table.drop_duplicates("SynapseID") if (
        len(table) and table.attrs.get("direction_from", "cell") == "cell") else table
    for k, name in enumerate(names):
        ax = fig.add_subplot(rows, cols, k + 1, projection="polar")
        part = every if name == ALL else table[table["Group"] == name]
        angles = np.radians(part["Angle_deg"].to_numpy(dtype=float)) if len(part) else np.empty(0)
        angles = angles[np.isfinite(angles)]
        counts = np.histogram(angles, bins=edges)[0]
        color = _color(name, colors)
        ax.bar(edges[:-1], counts, width=np.radians(bin_deg), align="edge", color=color,
               alpha=0.75, edgecolor="white", linewidth=0.5)
        if cable is not None and cable["cable_um"] > 0 and len(angles):
            share = np.histogram(np.radians(cable["angles_deg"]), bins=edges, weights=cable["weights"])[0]
            expected = share / cable["cable_um"] * len(angles)
            theta = np.repeat(edges, 2)[1:-1]
            ax.plot(np.append(theta, theta[0]), np.append(np.repeat(expected, 2), expected[0]),
                    color="#222222", lw=0.9, ls="--")
        test = tests.loc[name] if name in tests.index else None
        if test is not None and np.isfinite(test["MeanAngle_deg"]) and counts.max() > 0:
            ax.annotate("", xy=(math.radians(test["MeanAngle_deg"]), test["R"] * counts.max()),
                        xytext=(0, 0), arrowprops={"arrowstyle": "->", "color": "#d62728", "lw": 1.6})
        p = "" if test is None or not np.isfinite(test["P"]) else (
            ", p < 0.0001" if test["P"] < 1e-4 else f", p = {test['P']:.3g}")
        ax.set_title(f"{name}\nn = {len(angles)}{p}", fontsize=8)
        ax.tick_params(labelsize=6)
    if title:
        fig.suptitle(title, fontsize=10)
    if cable is not None:
        fig.supxlabel("Dashed: the synapses spread evenly along the dendrites, by the cable's own "
                      f"directions (its r = {cable['r']:.2f})", fontsize=7)
    return fig


# -- files ----------------------------------------------------------------------------
_ABOUT = [
    ("Count", "Contacts (one synapse with one partner) when grouped by partner class, label, "
     "partner or your groups; synapses when grouped by synapse type or IPL stratum. "
     "'All synapses' counts every synapse on the side once."),
    ("Dendrite, Soma, Axon", "Where each synapse is placed on the skeleton (the Synapse distance "
     "card's placement): on a soma annotation or the part of a link inside the soma, on an axon "
     "link, or elsewhere."),
    ("PerUm", "The synapses (contacts) on the dendrites per µm of dendritic cable: every link but "
     "the soma's own, the part of a process's first link inside the soma, and the axon where you "
     "set where it starts. Per100um is the same per 100 µm."),
    ("PerUmWholeCable", "The count per µm of every link of the cell, the soma's and the axon's "
     "included."),
    ("By distance", "Each bin of path distance from the soma's center along links: the dendritic "
     "cable in it, the synapses on it and their density. A fragment the soma does not reach along "
     "links has no path distance and is left out here only."),
    ("By depth", "The same by IPL depth: the cable at its centerline's depth, a synapse at its "
     "annotation's (0 % at the INL, 100 % at the GCL)."),
    ("Maps", "Smoothed two-dimensional histograms (Eilers and Goeman 2004) of the dendritic cable "
     "(µm per bin) and of the synapses on it (per bin), top-down, +Y up."),
    ("Angle_deg", "The angle in the section plane from the soma to the synapse: 0 along +X, 90 "
     "along +Y (up in the figures; Viking draws +Y down). From the cell's soma, or from each "
     "partner's (its largest annotation). Synapses on the axon are left out."),
    ("Rayleigh", "The Rayleigh test of uniformity (CircStat's circ_rtest, Zar's approximation of "
     "p): N angles, the mean angle, R the mean resultant length (0 spread evenly, 1 all one way), "
     "Z = N R², and the angular deviation √(2(1 − R)) in degrees. From the cell's own soma, the "
     "'Dendritic cable' row is the dendrites' own directions, weighted by length: a field not "
     "centered on the soma leans one way, and its synapses will too even when they are spread "
     "evenly along it, so compare the two."),
]


def _rounded(frame: pd.DataFrame, digits: int = 4) -> pd.DataFrame:
    out = frame.copy()
    for column in out.columns:
        if pd.api.types.is_float_dtype(out[column]):
            out[column] = out[column].round(digits)
    return out


def density_to_csv(table: pd.DataFrame) -> bytes:
    """The density per group as CSV."""
    return _rounded(table).to_csv(index=False).encode("utf-8")


def synapses_to_csv(frame: pd.DataFrame) -> bytes:
    """Every synapse (contact) with its group, place and angle, as CSV."""
    return _rounded(frame).to_csv(index=False).encode("utf-8")


def density_to_xlsx(tables: dict[str, pd.DataFrame], *, about: dict | None = None) -> bytes:
    """``tables`` (sheet name -> table) as a workbook, then the definitions."""
    buffer = io.BytesIO()
    with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
        for name, frame in tables.items():
            _rounded(frame).to_excel(writer, sheet_name=name[:31], index=False)
        rows = [{"Item": k, "Meaning": v} for k, v in (about or {}).items()]
        rows += [{"Item": k, "Meaning": v} for k, v in _ABOUT]
        pd.DataFrame(rows, columns=["Item", "Meaning"]).to_excel(writer, sheet_name="About", index=False)
    return buffer.getvalue()


__all__ = [
    "ALL", "DIRECTION_FROM", "REGIONS", "by_depth", "by_distance", "cable_samples", "cable_totals",
    "cable_direction", "density", "density_maps", "density_to_csv", "density_to_xlsx",
    "direction_summary",
    "directions", "figure_bytes", "keyed_contacts", "map_plot", "polar_plot", "binned_plot",
    "rayleigh", "smooth1d", "smooth2d", "soma_width_um", "synapse_places", "synapses_to_csv",
]

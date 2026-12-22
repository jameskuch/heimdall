"""A segmentation's likely whole cells, from one pass over its coarsest resolution (Advanced Find's
*Mostly complete cells* on a webKnossos volume, 2.212.0).

James's request of 2026-12-21: "I want to know cells numbers to render that might be complete",
"especially well across input sources (i.e. Webknossos)".  A webKnossos dataset lists no cells
(about 16 M agglomerates, mostly fragments, and asking each one's box or volume would take a day or
months: ``docs/context/rejected-ideas.md``).  So the whole segmentation is read once, at a coarse
resolution, and every agglomerate's voxels are counted there; the large ones are the candidate
cells, measured from the same voxels:

* **Volume** (µm³): its voxels times one voxel's volume.
* **Soma**: its widest point, twice the largest distance from inside it to its own surface
  (:func:`scipy.ndimage.distance_transform_edt`, each axis its own voxel size), at least
  :data:`~sbfsem.analysis.soma.MIN_SOMA_UM` across, the rule a Viking cell's soma is held to.
* **Cut off**: its voxels next to the dataset's box or to a large hole with no data (missing
  sections), as a share of its voxels.  A cell the volume cuts is as whole as the volume allows,
  but less likely to be a whole cell.
* **Extent**: its box across the sections (Z) and across the retina (X/Y).

**Why the supervoxels are mapped here.**  At 32-32-4 and coarser webKnossos does not apply the
agglomerate mapping (measured 2026-12-18 and again 2026-12-21: the voxels read with the mapping
asked for are the raw supervoxel IDs), so the coarse volume is read as supervoxels and each
distinct one is mapped by the agglomerate file (``agglomeratesForSegments``, a million in 20 s).

**The ranking** (:func:`whole_score`) mirrors Viking's quick completeness score: five parts of
20 points, :data:`WHOLE_TEXT` in words.  The peers are the volume's candidates that have a soma.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from typing import Any

import numpy as np
import pandas as pd
from scipy import ndimage

from .soma import MIN_SOMA_UM

__all__ = ["BLOCK", "SURVEY_MAX_VOXELS", "SURVEY_MIN_UM3", "SURVEY_VERSION", "WHOLE_PART", "WHOLE_TEXT",
           "count_ids", "read_volume", "survey", "survey_mag", "survey_peak_mb", "whole_score"]

#: The side of a block of the segmentation, voxels (webKnossos's bucket).
BLOCK = 32
#: The survey reads the finest resolution whose whole box is at most this many voxels: 64-64-8 on the
#: primate retina datasets (61 M voxels of 320 × 320 × 400 nm; 32-32-4 would be 490 M).
SURVEY_MAX_VOXELS = 100_000_000
#: An agglomerate with less than this volume (µm³) at the survey's resolution is not listed: a soma
#: 5 µm across alone is 65 µm³.
SURVEY_MIN_UM3 = 50.0
#: Bumped when what a survey measures changes: a kept survey of another version is made again.
SURVEY_VERSION = 1
#: Z slabs the volume is relabeled and measured in, voxels (the distance transform's own arrays
#: are the peak; a slab's margin above and below holds a soma's radius).
SLAB_Z = 32
#: Z slabs the widest points are measured in (with their margin, 48 × 512 × 512 voxels on the
#: primate retina: the distance transform's arrays are the survey's peak).
EDT_SLAB_Z = 16
#: A voxel at least this deep inside its segment (µm) is its *core*: a soma's middle, a vessel's
#: whole length, two cells' somata when they are merged.
CORE_DEPTH_UM = 2.0
#: A segment whose core spans more than this (µm) is not one cell's body: on WkPrimateRetina a blood vessel's
#: spanned 84 µm, and no other segment with a soma more than 20 (2026-12-21).
CORE_SPAN_MAX_UM = 25.0
#: Voxels above and below a slab read for its distances: a radius up to this many voxels is exact.
SLAB_MARGIN = 16

#: The parts of :func:`whole_score`, each worth this many points (five parts: 100 in all).
WHOLE_PART = 20.0
#: Where among its peers a candidate's size earns the full part: their 90th percentile (the upper quartile left 274 of WkPrimateRetina's 7,232 at 90 or more).
PEER_QUANTILE = 0.9
#: A candidate with this share of its voxels at the volume's edge or a hole loses the Not cut part.
CUT_FULL_SHARE = 0.05

WHOLE_TEXT = (
    f"Whole-cell score, 0 to 100, from the segmentation read at one coarse resolution: five parts of "
    f"{WHOLE_PART:g} points. Soma: {WHOLE_PART:g} if its widest point is at least {MIN_SOMA_UM:g} µm across and "
    f"its thick core (at least {CORE_DEPTH_UM:g} µm deep) spans at most {CORE_SPAN_MAX_UM:g} µm: one body, not a "
    "blood vessel, glia or cells merged. "
    f"Not cut: {WHOLE_PART:g} less its share of voxels at the volume's edge or a hole with no data, "
    f"none left at {CUT_FULL_SHARE:.0%}. Volume, Depth and Width: {WHOLE_PART:g} × its own ÷ its peers' 90th "
    "percentile, at most the full part. Peers: the volume's segments with one soma. A segmentation can merge two "
    "cells into one segment or split one: look before trusting a high score."
)


def survey_mag(mags: Sequence[Sequence[int]], box: dict[str, float] | None,
               max_voxels: int = SURVEY_MAX_VOXELS) -> tuple[int, int, int]:
    """The finest resolution whose whole box is at most ``max_voxels`` voxels, else the coarsest."""
    ordered = sorted({tuple(int(v) for v in m) for m in mags}, key=lambda m: (m[0] * m[1] * m[2], m))
    if not ordered:
        raise ValueError("the segmentation layer lists no resolutions")
    if box is None:
        return ordered[-1]   # type: ignore[return-value]
    size = np.array([box["x1"] - box["x0"], box["y1"] - box["y0"], box["z1"] - box["z0"]], dtype=float)
    for m in ordered:
        if float(np.prod(np.ceil(size / np.asarray(m, dtype=float)))) <= max_voxels:
            return m   # type: ignore[return-value]
    return ordered[-1]   # type: ignore[return-value]


def _grid(box: dict[str, float], mag: Sequence[int]) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """``(first block, block count, box in mag voxels lo/hi)``, x, y, z."""
    m = np.asarray(mag, dtype=np.int64)
    lo = np.floor(np.array([box["x0"], box["y0"], box["z0"]]) / m).astype(np.int64)
    hi = np.ceil(np.array([box["x1"], box["y1"], box["z1"]]) / m).astype(np.int64)
    b0 = lo // BLOCK
    b1 = -(-hi // BLOCK)
    return b0, b1 - b0, np.stack([lo, hi])


def survey_peak_mb(box: dict[str, float] | None, mag: Sequence[int], itemsize: int = 4) -> float:
    """A survey's peak memory, MB, for the build gate: the volume as read, its candidates' labels
    and the holes' mask, plus the distance transform of one slab and the process itself.  Fitted to
    the peaks measured (see :data:`SURVEY_BASE_MB`)."""
    if box is None:
        return SURVEY_CAP_MB
    _, count, _ = _grid(box, mag)
    voxels = float(np.prod(count)) * BLOCK ** 3
    return min(SURVEY_CAP_MB, SURVEY_BASE_MB + voxels * (itemsize + 4 + 1) / 1e6 * SURVEY_FACTOR)


#: The price's parts (MB): the process with its libraries and one slab's distance transform, and a
#: factor over the arrays held.  Measured on WkPrimateRetina from the Mac, 2026-12-21: 75.5 M voxels in
#: whole blocks (2,304 read), the survey's own process peaking at 2,617 MB (priced here at 2,767).
SURVEY_BASE_MB = 1000.0
SURVEY_FACTOR = 2.6
SURVEY_CAP_MB = 4000.0


def read_volume(read: Callable[[np.ndarray], list[np.ndarray | None]], box: dict[str, float],
                mag: Sequence[int], dtype, *, report: Callable[..., Any] | None = None,
                wave: int = 256) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """The whole box at ``mag`` as one ``[z, y, x]`` array of supervoxel IDs (0: no data), read
    ``wave`` blocks at a time by ``read(corners)`` (corners in ``mag``'s voxels, x, y, z); with the
    array's origin (mag voxels, x, y, z) and the box in those voxels relative to it, ``[[lo], [hi]]``."""
    b0, count, lohi = _grid(box, mag)
    volume = np.zeros((int(count[2]) * BLOCK, int(count[1]) * BLOCK, int(count[0]) * BLOCK), dtype=dtype)
    zz, yy, xx = np.meshgrid(np.arange(count[2]), np.arange(count[1]), np.arange(count[0]), indexing="ij")
    blocks = np.stack([xx.ravel(), yy.ravel(), zz.ravel()], axis=1)   # x, y, z block offsets
    total = len(blocks)
    for start in range(0, total, wave):
        chunk = blocks[start:start + wave]
        for (bx, by, bz), labels in zip(chunk, read((chunk + b0) * BLOCK), strict=True):
            if labels is not None:
                volume[bz * BLOCK:(bz + 1) * BLOCK, by * BLOCK:(by + 1) * BLOCK, bx * BLOCK:(bx + 1) * BLOCK] = labels
        if report is not None:
            report("reading the segmentation", min(start + wave, total), total)
    origin = b0 * BLOCK
    return volume, origin, lohi - origin


def count_ids(volume: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Each distinct nonzero ID in ``volume`` and its voxels, counted a slab at a time (a whole
    ``np.unique`` with its inverse peaked at 3.4 GB on 75 M voxels)."""
    ids: list[np.ndarray] = []
    counts: list[np.ndarray] = []
    for z in range(0, volume.shape[0], SLAB_Z):
        u, c = np.unique(volume[z:z + SLAB_Z], return_counts=True)
        ids.append(u)
        counts.append(c)
    allu = np.concatenate(ids)
    allc = np.concatenate(counts).astype(np.int64)
    u, inv = np.unique(allu, return_inverse=True)
    c = np.bincount(inv, weights=allc).astype(np.int64)
    keep = u != 0
    return u[keep], c[keep]


def survey(volume: np.ndarray, box_vox: np.ndarray, ids: np.ndarray, counts: np.ndarray,
           agglomerate_of: np.ndarray, voxel_um: Sequence[float], *, origin: Sequence[int] | np.ndarray = (0, 0, 0),
           section_step: int = 1, min_um3: float = SURVEY_MIN_UM3, report: Callable[..., Any] | None = None) -> pd.DataFrame:
    """One row per agglomerate of at least ``min_um3``: ``ID``, ``Voxels``, ``CellVolume_um3``,
    ``SomaDiameter_um``, ``HasSoma``, ``Core_um3``, ``CoreSpan_um``, ``OneBody``, ``EdgeVoxels``,
    ``Cut_pct``, the box (``X0_um`` … ``Z1_um``), ``ZFirst``/``ZLast``, ``Width_um``, ``Depth_um``,
    ``SectionsSpanned``, ``Supervoxels``.

    ``volume`` is ``[z, y, x]`` supervoxel IDs (0: no data), ``box_vox`` the dataset's box in its
    voxels ``[[x0, y0, z0], [x1, y1, z1]]``; ``ids``/``counts`` from :func:`count_ids`, and
    ``agglomerate_of`` each ID's agglomerate (0: none).  ``voxel_um`` is x, y, z, and
    ``section_step`` the dataset's sections in one voxel along Z (the resolution's Z mag); ``origin``
    the array's first voxel (x, y, z, in the resolution's voxels), so the boxes come out in the dataset's
    own frame: µm from its voxel 0, and ``ZFirst``/``ZLast`` in its sections.

    **The volume is relabeled in place** (a uint32 or int32 volume's buffer holds each voxel's
    candidate number afterwards): it is the survey's largest array.  Its sides must be whole blocks."""
    vx, vy, vz = (float(v) for v in voxel_um)
    voxel_um3 = vx * vy * vz
    ids = np.asarray(ids)
    agg = np.asarray(agglomerate_of, dtype=np.int64)
    # Each agglomerate's voxels: its supervoxels' counts summed.
    aggs, inv = np.unique(agg, return_inverse=True)
    totals = np.bincount(inv, weights=np.asarray(counts, dtype=np.float64)).astype(np.int64)
    big = (aggs != 0) & (totals * voxel_um3 >= float(min_um3))
    cand = aggs[big]
    cols = ["ID", "Voxels", "CellVolume_um3", "SomaDiameter_um", "HasSoma", "EdgeVoxels", "Cut_pct",
            "X0_um", "X1_um", "Y0_um", "Y1_um", "Z0_um", "Z1_um", "Width_um", "Depth_um", "SectionsSpanned",
            "Supervoxels"]
    if not len(cand):
        return pd.DataFrame({c: pd.Series(dtype=float) for c in cols})
    # Supervoxel -> candidate number (1..K), 0 for every other.
    number = np.zeros(len(aggs), dtype=np.int32)
    number[big] = np.arange(1, len(cand) + 1, dtype=np.int32)
    sv_number = number[inv]
    supervoxels = np.bincount(sv_number, minlength=len(cand) + 1)[1:]
    sorted_ids = ids  # np.unique gave them sorted

    def relabel(block: np.ndarray) -> np.ndarray:
        at = np.searchsorted(sorted_ids, block)
        at = np.clip(at, 0, len(sorted_ids) - 1)
        out = sv_number[at]
        out[(block == 0) | (sorted_ids[at] != block)] = 0
        return out

    Z = volume.shape[0]
    # The voxels outside the dataset's box, and holes with no data in it (a block of 32³ with no
    # segment), cut the cells: judged per block before the volume is relabeled in place.
    lo = np.asarray(box_vox[0], dtype=np.int64)
    hi = np.asarray(box_vox[1], dtype=np.int64)
    shape_b = tuple(int(n) // BLOCK for n in volume.shape)
    empty_block = np.zeros(shape_b, dtype=bool)
    for bz in range(shape_b[0]):
        slab = volume[bz * BLOCK:(bz + 1) * BLOCK].reshape(BLOCK, shape_b[1], BLOCK, shape_b[2], BLOCK)
        empty_block[bz] = ~(slab != 0).any(axis=(0, 2, 4))
    # Relabeled in place: the volume's own buffer holds each voxel's candidate number from here on.
    labels = volume.view(np.int32) if volume.dtype.itemsize == 4 else np.zeros(volume.shape, dtype=np.int32)
    for z in range(0, Z, SLAB_Z):
        labels[z:z + SLAB_Z] = relabel(volume[z:z + SLAB_Z])
        if report is not None:
            report("relabeling", min(z + SLAB_Z, Z), Z)
    edge = np.zeros(len(cand) + 1, dtype=np.int64)
    face = ndimage.generate_binary_structure(3, 1)
    for z in range(0, Z, SLAB_Z):
        a, b = max(0, z - 1), min(Z, z + SLAB_Z + 1)
        zz = np.arange(a, b)
        outside = np.ones((b - a, *volume.shape[1:]), dtype=bool)
        inside_z = (zz >= lo[2]) & (zz < hi[2])
        outside[inside_z, lo[1]:hi[1], lo[0]:hi[0]] = False
        holes = empty_block[zz // BLOCK].repeat(BLOCK, axis=1).repeat(BLOCK, axis=2)
        outside |= holes
        near = ndimage.binary_dilation(outside, structure=face)
        near[:, 0] = near[:, -1] = True
        near[:, :, 0] = near[:, :, -1] = True
        if z == 0:
            near[0] = True
        if b == Z:
            near[-1] = True
        core = slice(z - a, z - a + min(SLAB_Z, Z - z))
        part = labels[z:z + SLAB_Z]
        edge += np.bincount(part[near[core] & (part > 0)], minlength=len(cand) + 1)
        del outside, holes, near
    # Boxes.
    found = ndimage.find_objects(labels)
    box = np.full((len(cand), 6), np.nan)
    for k, sl in enumerate(found):
        if sl is None:
            continue
        box[k] = (sl[2].start, sl[2].stop, sl[1].start, sl[1].stop, sl[0].start, sl[0].stop)
    # Widest point: the distance from inside a candidate to its own surface, a slab at a time.
    widest = np.zeros(len(cand) + 1, dtype=np.float64)
    thick = np.zeros(len(cand) + 1, dtype=np.int64)
    core_box = np.full((len(cand), 6), np.nan)
    index = np.arange(1, len(cand) + 1)
    for z in range(0, Z, EDT_SLAB_Z):
        a, b = max(0, z - SLAB_MARGIN), min(Z, z + EDT_SLAB_Z + SLAB_MARGIN)
        part = labels[a:b]
        surface = part == 0
        for axis in range(3):
            fwd = [slice(None)] * 3
            bwd = [slice(None)] * 3
            fwd[axis] = slice(1, None)
            bwd[axis] = slice(None, -1)
            differ = part[tuple(fwd)] != part[tuple(bwd)]
            surface[tuple(fwd)] |= differ
            surface[tuple(bwd)] |= differ
        dist = ndimage.distance_transform_edt(~surface, sampling=(vz, vy, vx))
        core = slice(z - a, z - a + min(EDT_SLAB_Z, Z - z))
        got = ndimage.maximum(dist[core], labels=part[core], index=index)
        widest[1:] = np.maximum(widest[1:], np.nan_to_num(np.asarray(got, dtype=float)))
        deep = dist[core] >= CORE_DEPTH_UM
        inner = np.where(deep, part[core], 0)
        thick += np.bincount(inner.ravel(), minlength=len(cand) + 1)
        for k, sl in enumerate(ndimage.find_objects(inner, max_label=len(cand))):
            if sl is not None:
                here = (sl[2].start, sl[2].stop, sl[1].start, sl[1].stop, z + sl[0].start, z + sl[0].stop)
                cb = core_box[k]
                core_box[k] = here if np.isnan(cb[0]) else (min(cb[0], here[0]), max(cb[1], here[1]),
                                                             min(cb[2], here[2]), max(cb[3], here[3]),
                                                             min(cb[4], here[4]), max(cb[5], here[5]))
        del dist, surface
        if report is not None:
            report("measuring each cell's widest point", min(z + EDT_SLAB_Z, Z), Z)
    # The surface voxel itself is in the cell: the diameter is twice the distance plus one voxel.
    diameter = np.where(widest[1:] > 0, 2.0 * widest[1:] + min(vx, vy), 0.0)
    voxels = totals[big]
    ox, oy, oz = (float(v) for v in origin)
    x0 = (box[:, 0] + ox) * vx
    x1 = (box[:, 1] + ox) * vx
    y0 = (box[:, 2] + oy) * vy
    y1 = (box[:, 3] + oy) * vy
    z0 = (box[:, 4] + oz) * vz
    z1 = (box[:, 5] + oz) * vz
    table = pd.DataFrame({
        "ID": cand.astype(np.int64), "Voxels": voxels, "CellVolume_um3": np.round(voxels * voxel_um3, 1),
        "SomaDiameter_um": np.round(diameter, 2), "HasSoma": diameter >= MIN_SOMA_UM,
        "Core_um3": np.round(thick[1:] * voxel_um3, 1),
        "CoreSpan_um": np.round(np.nan_to_num(np.maximum.reduce([(core_box[:, 1] - core_box[:, 0]) * vx,
                                                                 (core_box[:, 3] - core_box[:, 2]) * vy,
                                                                 (core_box[:, 5] - core_box[:, 4]) * vz])), 2),
        "EdgeVoxels": edge[1:], "Cut_pct": np.round(100.0 * edge[1:] / np.maximum(voxels, 1), 2),
        "X0_um": x0, "X1_um": x1, "Y0_um": y0, "Y1_um": y1, "Z0_um": z0, "Z1_um": z1,
        "Width_um": np.round(np.maximum(x1 - x0, y1 - y0), 2), "Depth_um": np.round(z1 - z0, 2),
        "SectionsSpanned": ((box[:, 5] - box[:, 4]) * int(section_step)).astype(np.int64),
        "ZFirst": ((box[:, 4] + oz) * int(section_step)).astype(np.int64),
        "ZLast": ((box[:, 5] + oz) * int(section_step) - 1).astype(np.int64), "Supervoxels": supervoxels,
    })
    table["OneBody"] = table["CoreSpan_um"] <= CORE_SPAN_MAX_UM
    return table.sort_values("Voxels", ascending=False, ignore_index=True)


def whole_score(table: pd.DataFrame) -> pd.Series:
    """Each candidate's whole-cell score, 0 to 100 (:data:`WHOLE_TEXT`)."""
    if not len(table):
        return pd.Series(dtype=float)
    body = table["HasSoma"].astype(bool) & table["OneBody"].astype(bool)
    peers = table[body]
    if not len(peers):
        peers = table

    def part(values: pd.Series, key: str) -> np.ndarray:
        ref = float(peers[key].quantile(PEER_QUANTILE))
        if not np.isfinite(ref) or ref <= 0:
            return np.where(values > 0, WHOLE_PART, 0.0)
        return WHOLE_PART * np.clip(values.to_numpy(dtype=float) / ref, 0.0, 1.0)

    soma = np.where(body, WHOLE_PART, 0.0)
    cut = WHOLE_PART * np.clip(1.0 - table["Cut_pct"].to_numpy(dtype=float) / (100.0 * CUT_FULL_SHARE), 0.0, 1.0)
    total = (soma + cut + part(table["CellVolume_um3"], "CellVolume_um3") + part(table["Depth_um"], "Depth_um")
             + part(table["Width_um"], "Width_um"))
    return pd.Series(np.round(total, 1), index=table.index)

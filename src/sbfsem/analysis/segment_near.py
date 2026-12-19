"""Near a cell in a segmentation (Advanced Find on a webKnossos volume, stage 2, 2.207.0).

James's choice of 2026-12-18 ("B, but only for me"): the agglomerates that come within N µm of a
reference cell, read from the segmentation around it.  A segmentation has no list of its cells,
so nothing can be placed by its soma; what it can answer is which segments lie near the
reference cell's voxels, and how near.

The segmentation is read in blocks of 32³ voxels at one resolution (``mag``): every block within
``reach_um`` of a block the reference cell touches.  The blocks are taken in tiles of
:data:`TILE_BLOCKS`³; each tile with its margin (the blocks within reach of it) is made one
array, the Euclidean distance from every voxel to the nearest voxel of the reference cell is
computed over it (:func:`scipy.ndimage.distance_transform_edt`, the voxel's own size along each
axis), and each other segment's nearest voxel in the tile's core and its voxels within reach are
kept.  A tile's margin holds every reference voxel within reach of its core, so the distances
are exact to the voxel; memory is one tile at a time, and blocks are kept in a bounded cache so
neighboring tiles do not read them again.

Measured on WkPrimateRetina (5 × 5 × 50 nm, agglomerate_view_70) at mag 16-16-2 (80 × 80 × 100 nm,
the coarsest at which the mapping applies there; at 32-32-4 the reference cell read as empty):
c1311001 (98 blocks) within 2 µm read 377 blocks in 6.0 s, and found 8,083 segments, 286 of them
with at least 1 µm³ in the region.  The same at mag 8-8-1 read 2,364 blocks and peaked at 7.3 GB
as one array, which is why it is tiled.
"""

from __future__ import annotations

import time
from collections import OrderedDict
from collections.abc import Callable, Sequence
from typing import Any

import numpy as np
import pandas as pd
from scipy import ndimage

__all__ = ["BLOCK", "TILE_BLOCKS", "NEAR_MAX_UM", "NEAR_MAX_BLOCKS", "NEAR_MIN_UM3", "NEAR_ROWS_MAX",
           "grow_blocks", "reach_blocks", "near_blocks", "near_peak_mb", "segment_near", "keep_near"]

#: The side of a block of the segmentation, voxels (webKnossos's bucket).
BLOCK = 32
#: The side of a tile with its margin, blocks: one array of 192³ voxels (7.1 M), which with the
#: distance transform's own arrays peaked at 1.1 GB (c1311001; 8 blocks a side peaked at 2.2 GB).
#: The core is what the margin leaves of it, one block at the least.
TILE_BLOCKS = 6
#: The farthest a segmentation's Near a cell searches, µm: past it a tile's margin grows the array
#: past what one search should hold (at 80 nm, 5 µm is two blocks each side: 8³ blocks, 16.8 M voxels).
NEAR_MAX_UM = 5.0
#: The most blocks one search reads (each 128 kB at uint32): about three minutes from the Mac.
NEAR_MAX_BLOCKS = 12_000
#: A segment counts as near when at least this much of it (µm³) lies within the distance searched:
#: below it are the fragments a segmentation is mostly made of.
NEAR_MIN_UM3 = 0.5
#: The most segments one search lists, the most within reach first.
NEAR_ROWS_MAX = 500
#: A search's peak memory, MB, from the blocks it reads, for the build gate it waits on (the server's
#: ``SBFSEM_MESH_MEMORY_MB``): fitted to the peaks measured on a Mac, the process's own included
#: (c1311001 within 2 µm, 377 blocks, 1.1 GB; within 5 µm, 875, 1.3 GB; c5163688 within 2 µm, 5,643,
#: 2.2 GB), capped where the cache and one tile stop growing.
NEAR_BASE_MB = 1050.0
NEAR_MB_PER_BLOCK = 0.21
NEAR_PEAK_CAP_MB = 3000.0
#: The blocks kept between tiles (256 MB at uint32): c5163688 within 2 µm read its 5,643 blocks
#: 15,525 times with 1,024 kept (372 s) and 10,223 times with 2,048 (289 s, 2.2 GB peak).
CACHE_BLOCKS = 2048


def grow_blocks(reach_um: float, voxel_um: Sequence[float] | np.ndarray) -> np.ndarray:
    """How many blocks along x, y, z cover ``reach_um`` at voxels of ``voxel_um`` (x, y, z)."""
    side = np.asarray(voxel_um, dtype=float) * BLOCK
    return np.ceil(float(reach_um) / side - 1e-9).astype(np.int64)


def reach_blocks(ref_blocks: np.ndarray, grow: np.ndarray) -> np.ndarray:
    """Every block (x, y, z block indices) within ``grow`` blocks of one of ``ref_blocks``, sorted."""
    ref = np.unique(np.asarray(ref_blocks, dtype=np.int64).reshape(-1, 3), axis=0)
    if not len(ref):
        return ref
    gx, gy, gz = (int(g) for g in grow)
    steps = np.stack(np.meshgrid(np.arange(-gx, gx + 1), np.arange(-gy, gy + 1), np.arange(-gz, gz + 1),
                                 indexing="ij"), axis=-1).reshape(-1, 3)
    out = (ref[:, None, :] + steps[None, :, :]).reshape(-1, 3)
    return np.unique(out, axis=0)


def near_blocks(ref_blocks: np.ndarray, voxel_um: Sequence[float], reach_um: float) -> int:
    """How many blocks a search within ``reach_um`` of a cell with ``ref_blocks`` reads (each once)."""
    return int(len(reach_blocks(ref_blocks, grow_blocks(reach_um, voxel_um))))


def near_peak_mb(blocks: int | None) -> float:
    """The peak memory to reserve for a search reading ``blocks`` (None, unknown: the cap)."""
    if blocks is None:
        return NEAR_PEAK_CAP_MB
    return float(min(NEAR_PEAK_CAP_MB, NEAR_BASE_MB + NEAR_MB_PER_BLOCK * max(0, int(blocks))))


def segment_near(ref_id: int, ref_blocks: np.ndarray, read: Callable[[np.ndarray], Sequence[np.ndarray | None]],
                 voxel_um: Sequence[float], reach_um: float, *, tile: int | None = None,
                 cache_blocks: int = CACHE_BLOCKS, max_blocks: int = NEAR_MAX_BLOCKS,
                 report: Callable[[str], Any] | None = None,
                 check_stop: Callable[[], Any] | None = None) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Every segment within ``reach_um`` of segment ``ref_id``, how near and how much of it.

    ``ref_blocks``: the reference cell's blocks, ``(x, y, z)`` block indices at the resolution read;
    ``read(blocks)``: each block's labels, ``[z, y, x]`` arrays of ``BLOCK``³, or None for one the
    store has no data for; ``voxel_um``: a voxel's size (x, y, z) at that resolution.

    Returns a table with ``ID``, ``Closest_um`` (the distance between the centers of its nearest
    voxel and the reference cell's, less one voxel's side in x/y, so 0 where they touch) and
    ``NearVolume_um3`` (its voxels within ``reach_um``, as volume), nearest first; and what was read:
    ``ref_blocks``, ``blocks``, ``read_blocks`` (reads, cache misses), ``ref_voxels``, ``segments``,
    ``voxel_nm``, ``seconds``.  Raises ValueError when the reference has no voxel in its blocks, or
    the search would read more than ``max_blocks``."""
    start = time.time()
    voxel = np.asarray(voxel_um, dtype=float)
    reach = float(reach_um)
    grow = grow_blocks(reach, voxel)
    if tile is None:
        tile = max(1, TILE_BLOCKS - 2 * int(grow.max()))
    want = reach_blocks(ref_blocks, grow)
    if len(want) > max_blocks:
        raise ValueError(f"within {reach:g} µm it would read {len(want):,} blocks of the segmentation (at most "
                         f"{max_blocks:,} a search): search a shorter distance")
    wanted = {(int(b[0]), int(b[1]), int(b[2])) for b in want.tolist()}
    ref_set = {(int(b[0]), int(b[1]), int(b[2])) for b in np.asarray(ref_blocks, dtype=np.int64).reshape(-1, 3).tolist()}
    cache: OrderedDict[tuple[int, int, int], np.ndarray | None] = OrderedDict()
    reads = [0]

    ahead: list[tuple[int, int, int]] = []   # every block in the order the tiles want them
    at = [0]

    def blocks(keys: list[tuple[int, int, int]]) -> list[np.ndarray | None]:
        missing = [k for k in keys if k not in cache]
        if missing:
            # Read ahead: a tile's own new blocks are few and a request carries 64, so the next
            # tiles' blocks go with them, up to half the cache (c1311001 within 2 µm: 26 s one
            # tile at a time).
            room = max(cache_blocks // 2, len(missing))
            extra: list[tuple[int, int, int]] = []
            seen = set(missing)
            while at[0] < len(ahead) and len(missing) + len(extra) < room:
                k = ahead[at[0]]
                at[0] += 1
                if k not in cache and k not in seen:
                    seen.add(k)
                    extra.append(k)
            batch = missing + extra
            got = read(np.asarray(batch, dtype=np.int64))
            reads[0] += len(batch)
            for k, labels in zip(batch, got, strict=True):
                cache[k] = labels
        out = [cache[k] for k in keys]      # taken before anything leaves the cache
        for k in keys:
            cache.move_to_end(k)
        while len(cache) > max(cache_blocks, len(keys)):
            cache.popitem(last=False)
        return out

    cores: dict[tuple[int, int, int], list[tuple[int, int, int]]] = {}
    for b in sorted(wanted, key=lambda k: (k[2], k[1], k[0])):
        cores.setdefault((b[0] // tile, b[1] // tile, b[2] // tile), []).append(b)
    found_ids: list[np.ndarray] = []
    found_d: list[np.ndarray] = []
    found_n: list[np.ndarray] = []
    ref_voxels = 0
    order = sorted(cores, key=lambda k: (k[2], k[1], k[0]))
    # Each tile's blocks: its core and the margin within reach of it, read where they were wanted.
    span = [range(-int(grow[a]), tile + int(grow[a])) for a in range(3)]
    regions: dict[tuple[int, int, int], list[tuple[int, int, int]]] = {}
    for key in order:
        x0, y0, z0 = (int(v) * tile for v in key)
        region = [(x0 + i, y0 + j, z0 + k) for k in span[2] for j in span[1] for i in span[0]
                  if (x0 + i, y0 + j, z0 + k) in wanted]
        if any(b in ref_set for b in region):   # else no reference voxel is within reach of its core
            regions[key] = region
            ahead.extend(region)
    order = [k for k in order if k in regions]
    for done, key in enumerate(order):
        if check_stop is not None:
            check_stop()
        if report is not None and done % 8 == 0:
            report(f"reading the segmentation around it: tile {done + 1} of {len(order)}")
        core_lo = np.array(key, dtype=np.int64) * tile
        lo = core_lo - grow
        hi = core_lo + tile + grow                       # exclusive, blocks
        region = regions[key]
        shape = tuple(int(v) * BLOCK for v in (hi - lo)[::-1])   # z, y, x
        got_blocks = blocks(region)
        kind = next((g.dtype for g in got_blocks if g is not None), np.dtype(np.uint64))
        labels = np.zeros(shape, dtype=kind)              # the layer's own type: uint32 is half of uint64
        for b, got in zip(region, got_blocks, strict=True):
            if got is None:
                continue
            o = (np.array(b) - lo) * BLOCK
            labels[o[2]:o[2] + BLOCK, o[1]:o[1] + BLOCK, o[0]:o[0] + BLOCK] = got
        mine = labels == kind.type(ref_id)
        if not mine.any():
            continue
        dist = ndimage.distance_transform_edt(~mine, sampling=tuple(voxel[::-1])).astype(np.float32)
        c0 = (core_lo - lo) * BLOCK
        c1 = c0 + tile * BLOCK
        core = (slice(int(c0[2]), int(c1[2])), slice(int(c0[1]), int(c1[1])), slice(int(c0[0]), int(c1[0])))
        ref_voxels += int(mine[core].sum())
        lab, d = labels[core], dist[core]
        near = (d <= reach) & (lab != 0) & (lab != kind.type(ref_id))
        if not near.any():
            continue
        ids, inverse = np.unique(lab[near], return_inverse=True)
        dmin = np.full(len(ids), np.inf)
        np.minimum.at(dmin, inverse, d[near])
        found_ids.append(ids)
        found_d.append(dmin)
        found_n.append(np.bincount(inverse, minlength=len(ids)))
        del labels, mine, dist
    if not ref_voxels:
        raise ValueError(f"segment {ref_id}: no voxel of it in its {len(ref_set)} blocks at this resolution "
                         "(is the mapping applied at it?)")
    if found_ids:
        t = pd.DataFrame({"ID": np.concatenate(found_ids).astype(np.int64), "d": np.concatenate(found_d),
                          "n": np.concatenate(found_n)}).groupby("ID", as_index=False).agg(d=("d", "min"), n=("n", "sum"))
    else:
        t = pd.DataFrame({"ID": np.zeros(0, dtype=np.int64), "d": np.zeros(0), "n": np.zeros(0, dtype=np.int64)})
    step = float(min(voxel[0], voxel[1]))
    out = pd.DataFrame({"ID": t["ID"].astype(np.int64),
                        "Closest_um": np.round(np.maximum(0.0, t["d"].to_numpy(dtype=float) - step), 3),
                        "NearVolume_um3": np.round(t["n"].to_numpy(dtype=float) * float(np.prod(voxel)), 4)})
    out = out.sort_values(["Closest_um", "NearVolume_um3", "ID"], ascending=[True, False, True]).reset_index(drop=True)
    about = {"ref_blocks": len(ref_set), "blocks": len(wanted), "read_blocks": int(reads[0]), "ref_voxels": ref_voxels,
             "segments": int(len(out)), "voxel_nm": [round(float(v) * 1000.0, 3) for v in voxel],
             "seconds": round(time.time() - start, 1)}
    return out, about


def keep_near(near: pd.DataFrame, *, min_um3: float = NEAR_MIN_UM3,
              max_rows: int = NEAR_ROWS_MAX) -> tuple[pd.DataFrame, dict[str, int]]:
    """``near`` (:func:`segment_near`'s) cut to the segments with at least ``min_um3`` within reach,
    at most ``max_rows`` of them, those with the most within reach kept; nearest first.  Returns the
    rows and ``within`` (every segment found), ``small`` (below ``min_um3``) and ``cut`` (past ``max_rows``)."""
    within = len(near)
    t = near[near["NearVolume_um3"] >= float(min_um3)]
    small = within - len(t)
    cut = max(0, len(t) - int(max_rows))
    if cut:
        t = t.nlargest(int(max_rows), "NearVolume_um3")
    t = t.sort_values(["Closest_um", "NearVolume_um3", "ID"], ascending=[True, False, True]).reset_index(drop=True)
    return t, {"within": int(within), "small": int(small), "cut": int(cut)}

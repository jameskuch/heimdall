"""Section outlines traced from a segmentation: a cell as a person traces one in Viking.

A segmentation labels each voxel with the cell it belongs to.  On each section the
cell's voxels make one or more regions, and each region's boundary is a closed
polygon, holes kept: what a traced outline is in Viking (a polygon annotation,
``TypeCode`` 4, drawn with straight edges).  Regions that overlap on neighboring
sections are linked, as a tracer links annotations.  The result is an ordinary
:class:`~sbfsem.core.structure.Neuron` with outline annotations, so every render
technique and analysis that reads traced outlines reads these, and the surface is
built here rather than taken from the source.  A segmentation whose cell is split
into pieces (supervoxels under an agglomerate mapping) is traced after the mapping
joined them, so the pieces' inner walls never reach the outlines.

Frames and units.  A voxel ``i`` (at the traced resolution, ``mag``) spans
``[i, i + 1)`` of that resolution's voxels; the outlines are in microns in the
dataset's own frame (full-resolution voxel times voxel size), the frame the
source's meshes use.  A section is Viking's ``Z``: the full-resolution z index,
``Zum = Z * voxel_nm[2] / 1000``.  At a resolution coarser than one section in z
(``mag[2] > 1``) a slice is the section it starts on.
"""

from __future__ import annotations

import os
import tempfile
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd
import shapely
from skimage.measure import find_contours

from ..core.frames import TYPECODE_POLYGON

__all__ = ["BLOCK", "TRACE_VERSION", "OutlineSet", "trace", "trace_slab"]

#: The edge of the cubes a segmentation is read in (webKnossos's buckets).
BLOCK = 32

#: Bumped when the same voxels would trace to different outlines (the contour
#: level, the simplification, the links), so outlines kept on disk are traced again.
#: 2 (2.102.0): a section's rings joined by their winding, not an overlay; the same
#: regions, simplified from other starting vertices.
TRACE_VERSION = 2

#: Outline vertices may move this many voxels when the polygon is simplified:
#: a staircase of voxel steps becomes its slope, a voxel's own corners stay.
SIMPLIFY_PX = 0.5

#: Regions smaller than this many voxels are left out: a voxel or two cut off on
#: one section, not a process.
MIN_AREA_PX = 2.0

#: Outlines on sections this many slices apart (one slice: neighbors) are linked
#: when they overlap; a cell missing from more slices than that is two runs.
MAX_LINK_GAP = 2


@dataclass
class OutlineSet:
    """A cell's traced outlines: per outline its section, its rings, and the links.

    ``points_um`` holds every ring's points one after another: outline ``k`` has
    ``ring_counts[k]`` rings (its outer boundary first, then its holes), ring ``r``
    has ``ring_lengths[r]`` points, no point repeated to close it.  ``links`` are
    pairs of outline indices.  ``mag`` and ``voxel_nm`` are the resolution and
    voxel size it was traced from.
    """

    z: np.ndarray
    center_um: np.ndarray
    area_um2: np.ndarray
    ring_counts: np.ndarray
    ring_lengths: np.ndarray
    points_um: np.ndarray
    links: np.ndarray
    mag: tuple[int, int, int]
    voxel_nm: tuple[float, float, float]

    def __len__(self) -> int:
        return int(len(self.z))

    @classmethod
    def from_sections(cls, sections: dict[int, list], mag, voxel_nm) -> OutlineSet:
        """From ``{section: [shapely Polygon in um, ...]}``, linking overlaps."""
        z: list[int] = []
        center: list[tuple[float, float]] = []
        area: list[float] = []
        counts: list[int] = []
        lengths: list[int] = []
        points: list[np.ndarray] = []
        by_section: dict[int, list[tuple[int, object]]] = {}
        for section in sorted(sections):
            for poly in sections[section]:
                index = len(z)
                rings = [np.asarray(poly.exterior.coords)[:-1]]
                rings += [np.asarray(h.coords)[:-1] for h in poly.interiors]
                z.append(int(section))
                center.append((poly.centroid.x, poly.centroid.y))
                area.append(float(poly.area))
                counts.append(len(rings))
                lengths.extend(len(r) for r in rings)
                points.extend(rings)
                by_section.setdefault(int(section), []).append((index, poly))
        links = []
        ordered = sorted(by_section)
        step = max(int(mag[2]), 1)
        for za, zb in zip(ordered, ordered[1:], strict=False):
            if zb - za > MAX_LINK_GAP * step:
                continue
            upper = by_section[zb]
            tree = shapely.STRtree([poly for _, poly in upper])
            for ia, pa in by_section[za]:
                for j in tree.query(pa, predicate="intersects"):
                    links.append((ia, upper[int(j)][0]))
        return cls(
            z=np.asarray(z, dtype=np.int64),
            center_um=np.asarray(center, dtype=np.float64).reshape(-1, 2),
            area_um2=np.asarray(area, dtype=np.float64),
            ring_counts=np.asarray(counts, dtype=np.int32),
            ring_lengths=np.asarray(lengths, dtype=np.int32),
            points_um=(np.concatenate(points).astype(np.float64) if points
                       else np.zeros((0, 2), dtype=np.float64)),
            links=np.asarray(links, dtype=np.int64).reshape(-1, 2),
            mag=(int(mag[0]), int(mag[1]), int(mag[2])),
            voxel_nm=(float(voxel_nm[0]), float(voxel_nm[1]), float(voxel_nm[2])),
        )

    def rings(self) -> list[list[np.ndarray]]:
        """Each outline's rings, outer first."""
        out, ring, start = [], 0, 0
        for count in self.ring_counts:
            mine = []
            for _ in range(int(count)):
                n = int(self.ring_lengths[ring])
                mine.append(self.points_um[start:start + n])
                start += n
                ring += 1
            out.append(mine)
        return out

    def volume_um3(self) -> float:
        """The outlines' area times the depth each stands for: the cell's volume
        as the traced voxels have it (within the simplification)."""
        return float(self.area_um2.sum() * self.mag[2] * self.voxel_nm[2] / 1e3)

    def to_neuron(self, structure_id: int, source, *, label: str, notes: str = ""):
        """A :class:`~sbfsem.core.structure.Neuron` with one polygon annotation per
        outline (IDs from 1, in section order), its links, and the rings in its
        ``geometries`` table as Viking's registered outlines are kept."""
        from ..core.structure import Neuron

        scale = np.asarray(self.voxel_nm, dtype=float)
        ids = np.arange(1, len(self) + 1, dtype=np.int64)
        px = self.center_um * 1e3 / scale[:2]
        radius_px = np.sqrt(self.area_um2 / np.pi) * 1e3 / scale[0]  # the library's own
        nodes = pd.DataFrame({
            "ID": ids, "ParentID": np.full(len(self), int(structure_id), dtype=np.int64),
            "VolumeX": px[:, 0], "VolumeY": px[:, 1], "Z": self.z, "Radius": radius_px,
            "X": px[:, 0], "Y": px[:, 1],
            "OffEdge": np.zeros(len(self), dtype=bool), "Terminal": np.zeros(len(self), dtype=bool),
            "TypeCode": np.full(len(self), TYPECODE_POLYGON, dtype=np.int64),
        })
        edges = pd.DataFrame({
            "ID": np.full(len(self.links), int(structure_id), dtype=np.int64),
            "A": ids[self.links[:, 0]] if len(self.links) else np.zeros(0, dtype=np.int64),
            "B": ids[self.links[:, 1]] if len(self.links) else np.zeros(0, dtype=np.int64),
        })
        geometries = None
        if len(self):
            geometries = pd.DataFrame({
                "ID": ids, "ParentID": int(structure_id), "Z": self.z,
                "Zum": self.z * scale[2] / 1e3, "Curve": self.rings(),
                "Registered": True, "TypeCode": TYPECODE_POLYGON,
            }).sort_values("Z", ascending=False).reset_index(drop=True)
        viking = {"ID": int(structure_id), "TypeID": 1, "Label": label, "Notes": notes}
        return Neuron(int(structure_id), source, viking=viking, nodes=nodes, edges=edges,
                      volume_scale=tuple(scale), geometries=geometries)

    # -- on disk -------------------------------------------------------------
    def save(self, path: str | os.PathLike[str]) -> None:
        """Write it as a compressed ``.npz``, replacing the file in one step."""
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=path.stem + ".", suffix=".tmp")
        try:
            with os.fdopen(fd, "wb") as handle:
                np.savez_compressed(
                    handle, version=np.int64(TRACE_VERSION), z=self.z, center_um=self.center_um,
                    area_um2=self.area_um2, ring_counts=self.ring_counts,
                    ring_lengths=self.ring_lengths, points_um=self.points_um, links=self.links,
                    mag=np.asarray(self.mag, dtype=np.int64),
                    voxel_nm=np.asarray(self.voxel_nm, dtype=np.float64))
            os.replace(tmp, path)
        except BaseException:
            Path(tmp).unlink(missing_ok=True)
            raise

    @classmethod
    def load(cls, path: str | os.PathLike[str]) -> OutlineSet | None:
        """The set saved at ``path``; ``None`` when it is missing, unreadable or of
        another :data:`TRACE_VERSION`."""
        try:
            with np.load(path, allow_pickle=False) as data:
                if int(data["version"]) != TRACE_VERSION:
                    return None
                mag = tuple(int(v) for v in data["mag"])
                voxel = tuple(float(v) for v in data["voxel_nm"])
                return cls(z=data["z"], center_um=data["center_um"], area_um2=data["area_um2"],
                           ring_counts=data["ring_counts"], ring_lengths=data["ring_lengths"],
                           points_um=data["points_um"], links=data["links"],
                           mag=(mag[0], mag[1], mag[2]), voxel_nm=(voxel[0], voxel[1], voxel[2]))
        except (OSError, KeyError, ValueError):
            return None


def _signed_area(ring: np.ndarray) -> float:
    """A closed ring's area, positive when it winds counterclockwise (x right, y up)."""
    x, y = ring[:, 0], ring[:, 1]
    return 0.5 * float(np.dot(x, np.roll(y, -1)) - np.dot(np.roll(x, -1), y))


def _assemble(rings: list[np.ndarray]) -> list:
    """The polygons a section's boundary rings enclose, holes in them.

    ``find_contours`` (its default ``positive_orientation='low'``) winds every ring
    with the cell's voxels on the same side: an outer boundary counterclockwise in
    (x, y), a hole's boundary clockwise, an island in the hole counterclockwise
    again.  So each counterclockwise ring is a polygon's shell, and each clockwise
    ring is a hole of the smallest shell around it.  The rings of a contour at 0.5
    through a binary image never cross or touch, so this is the even-odd region
    the rings enclose.  An overlay of the rings (``symmetric_difference_all``, until
    ``TRACE_VERSION`` 2) found the same region in time that grew much faster than
    the rings: 47 s of a 50 s row of the largest cell, against 0.5 s here.
    """
    areas = np.array([_signed_area(r) for r in rings])
    shell_of = np.flatnonzero(areas > 0)
    hole_of = np.flatnonzero(areas < 0)
    if not len(shell_of):
        return []
    shells = [shapely.Polygon(rings[i]) for i in shell_of]
    holes: list[list[np.ndarray]] = [[] for _ in shells]
    if len(hole_of):
        tree = shapely.STRtree(shells)
        # Any vertex of a hole lies inside every shell around it and in no other.
        points = shapely.points(np.array([rings[i][0] for i in hole_of]))
        which, around = tree.query(points, predicate="within")
        if len(which):
            # The innermost shell around each hole: the smallest of them.
            order = np.lexsort((areas[shell_of][around], which))
            which, around = which[order], around[order]
            first = np.ones(len(which), dtype=bool)
            first[1:] = which[1:] != which[:-1]
            for w, a in zip(which[first], around[first], strict=True):
                holes[a].append(rings[hole_of[w]])
    polygons: list[shapely.Polygon] = []
    for i, shell in enumerate(shells):
        polygon = shapely.Polygon(shell.exterior.coords, holes[i]) if holes[i] else shell
        if not polygon.is_valid:
            polygon = shapely.make_valid(polygon)
        polygons.extend(g for g in getattr(polygon, "geoms", [polygon])
                        if g.geom_type == "Polygon" and not g.is_empty)
    return polygons


def trace_slab(positions: np.ndarray, masks: np.ndarray, mag, voxel_nm, *,
               simplify_px: float = SIMPLIFY_PX,
               min_area_px: float = MIN_AREA_PX) -> dict[int, list]:
    """One row of blocks (all at the same block z) traced: ``{section: [Polygon]}``.

    ``positions`` are the blocks' corners in voxels of the traced resolution
    (x, y, z), ``masks`` the cell's voxels in each, indexed ``[z, y, x]``.
    """
    mag = np.asarray(mag, dtype=np.int64)
    px_um = mag[:2] * np.asarray(voxel_nm[:2], dtype=float) / 1e3
    tolerance = simplify_px * float(px_um.min())
    smallest = min_area_px * float(px_um[0] * px_um[1])
    out: dict[int, list] = {}
    if len(positions) == 0:
        return out
    z0 = int(positions[0, 2])
    for dz in range(BLOCK):
        here = [i for i in range(len(positions)) if masks[i, dz].any()]
        if not here:
            continue
        x0, y0 = positions[here, 0].min(), positions[here, 1].min()
        x1, y1 = positions[here, 0].max() + BLOCK, positions[here, 1].max() + BLOCK
        # One voxel of margin all round, so every contour closes.
        image = np.zeros((y1 - y0 + 2, x1 - x0 + 2), dtype=np.uint8)  # rows y, columns x
        for i in here:
            xa, ya = positions[i, 0] - x0 + 1, positions[i, 1] - y0 + 1
            image[ya:ya + BLOCK, xa:xa + BLOCK] |= masks[i, dz]
        rings = []
        for contour in find_contours(image, 0.5):
            if len(contour) < 4:
                continue
            # (row, column) in the padded image -> the resolution's voxel index (the
            # margin taken off) -> microns; +0.5 from a voxel's center to the frame
            # in which voxel i spans [i, i + 1).
            xs = (contour[:, 1] - 1 + x0 + 0.5) * px_um[0]
            ys = (contour[:, 0] - 1 + y0 + 0.5) * px_um[1]
            rings.append(np.column_stack([xs, ys]))
        assembled = _assemble(rings)
        if not assembled:
            continue
        # Simplified together, so no two of a section's polygons cross where
        # they come within a voxel of each other.
        region = shapely.MultiPolygon(assembled).simplify(tolerance, preserve_topology=True)
        polygons = [g for g in getattr(region, "geoms", [region])
                    if g.geom_type == "Polygon" and g.area >= smallest]
        if polygons:
            out[int((z0 + dz) * mag[2])] = polygons
    return out


#: What :func:`trace` reports while it runs.
TRACE_STAGE = "reading and tracing blocks"


def trace(slabs: Iterable[tuple[np.ndarray, np.ndarray]], mag, voxel_nm, *,
          total: int | None = None, report: Callable[..., None] | None = None,
          simplify_px: float = SIMPLIFY_PX, min_area_px: float = MIN_AREA_PX) -> OutlineSet:
    """Trace a cell from its rows of blocks (``(positions, masks)`` per row, as
    :func:`trace_slab` takes them), one row in memory at a time.

    ``report``, when given, is called before the first row and after each as
    ``report(stage, blocks_done, total)``, the form of :func:`sbfsem.progress.report`;
    ``total`` is the cell's blocks when known.  The rows of a large cell differ
    tenfold in blocks (c5163688: 33 rows, up to 932 of its 11,348), so blocks say
    how far it is where rows would not."""
    sections: dict[int, list] = {}
    done = 0
    if report is not None:
        report(TRACE_STAGE, done, total)
    for positions, masks in slabs:
        sections.update(trace_slab(positions, masks, mag, voxel_nm,
                                   simplify_px=simplify_px, min_area_px=min_area_px))
        done += len(positions)
        if report is not None:
            report(TRACE_STAGE, done, total)
    return OutlineSet.from_sections(sections, mag, voxel_nm)

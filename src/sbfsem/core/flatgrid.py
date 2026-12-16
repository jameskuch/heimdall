"""A grid of control points on a flattened IPL's two sheets (the volume-alignment plan's stage 3).

Flatten IPL lays a volume's IPL flat by its Viking markers (tilt or warp,
:mod:`sbfsem.analysis.boundary`).  Where the markers are sparse or wrong, the flat
sheets are not where the cells say the IPL is.  A site admin finishes the flattening
by hand with a **grid**: an ``nx × ny`` lattice of control points over the markers'
X/Y extent in the flattened frame, each with two offsets in µm, one on the INL sheet
(``inl_um``) and one on the GCL sheet (``gcl_um``).

A flattened point ``(x, y, z)`` moves only along Z::

    d_inl, d_gcl = the offsets at (x, y), bilinear between the lattice points
                   (clamped to the lattice's edge outside it)
    f  = clamp((z − h_inl) / (h_gcl − h_inl), 0, 1)
    z' = z + d_inl + (d_gcl − d_inl) · f

``h_inl`` is 0 and ``h_gcl`` the GCL sheet's height in the flattened frame: the
volume's median IPL thickness under warp, where the GCL plane lies under tilt
(below 0 where the GCL is under the INL).  Within one column the move is affine in
``z`` between the sheets and a shift outside them, so cells stretch between the
sheets and keep their shape beyond them.  The gap between the moved sheets,
``(h_gcl + d_gcl) − (h_inl + d_inl)``, must keep its sign and at least
:data:`MIN_GAP_FRACTION` of its size at every lattice point (:meth:`FlatGrid.check_gap`);
being bilinear, it then holds everywhere, so nothing folds.

The grid changes the drawing only (the user's decision of 2026-12-16): IPL depth,
stratification and every statistic stay measured on Viking's markers.  A volume keeps
one grid per way of flattening (``{"tilt": grid, "warp": grid}``, the volume setting
``flatten_grid``), and a grid is drawn only while its volume is flattened the way the
site admin chose for it.  The JavaScript twin is ``static/js/flatgrid.js``, held to
this module by ``tests/fixtures/flatgrid_cases.json``.
"""

from __future__ import annotations

import math
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

import numpy as np

__all__ = [
    "GRID_MAX",
    "GRID_MIN",
    "GRID_WAYS",
    "MIN_GAP_FRACTION",
    "OFFSET_MAX_UM",
    "FlatGrid",
    "FlatGridError",
    "clean_grids",
    "grid_for",
]

#: The fewest and the most control points along X or Y.
GRID_MIN = 2
GRID_MAX = 20

#: The largest offset a control point takes, µm (an IPL is 20 to 45 µm thick).
OFFSET_MAX_UM = 100.0

#: The smallest gap left between the moved sheets, as a fraction of the flat gap.
MIN_GAP_FRACTION = 0.1

#: The ways of flattening a grid is kept for (:data:`sbfsem.analysis.boundary.FLATTEN_BY`).
GRID_WAYS = ("tilt", "warp")

#: How far from 0 an extent may lie, µm: a volume is millimetres across, never metres.
_EXTENT_MAX_UM = 1.0e6

#: Offsets and extents are kept to 0.01 µm.
_DIGITS = 2


class FlatGridError(ValueError):
    """A grid that cannot be kept: the wrong size, an offset out of range, a gap closed."""


def _number(value: Any, what: str) -> float:
    if isinstance(value, bool) or not isinstance(value, int | float):
        raise FlatGridError(f"{what} takes a number, not {value!r}")
    out = float(value)
    if not math.isfinite(out):
        raise FlatGridError(f"{what} takes a finite number, not {value!r}")
    return out


def _span(value: Any, what: str) -> tuple[float, float]:
    if not isinstance(value, list | tuple) or len(value) != 2:
        raise FlatGridError(f"{what} takes [low, high] in µm, not {value!r}")
    lo, hi = (_number(v, what) for v in value)
    if not lo < hi:
        raise FlatGridError(f"{what} must run from low to high, not {lo:g} to {hi:g}")
    if max(abs(lo), abs(hi)) > _EXTENT_MAX_UM:
        raise FlatGridError(f"{what} lies too far from 0: {lo:g} to {hi:g} µm")
    return round(lo, _DIGITS), round(hi, _DIGITS)


def _count(value: Any, what: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int | float) or not float(value).is_integer():
        raise FlatGridError(f"{what} takes a whole number, not {value!r}")
    n = int(value)
    if not GRID_MIN <= n <= GRID_MAX:
        raise FlatGridError(f"{what} takes {GRID_MIN} to {GRID_MAX} points, not {n}")
    return n


def _offsets(value: Any, nx: int, ny: int, what: str) -> np.ndarray:
    if not isinstance(value, list | tuple) or len(value) != ny:
        raise FlatGridError(f"{what} takes {ny} rows of {nx} offsets (µm)")
    rows = []
    for row in value:
        if not isinstance(row, list | tuple) or len(row) != nx:
            raise FlatGridError(f"{what} takes {ny} rows of {nx} offsets (µm)")
        rows.append([_number(v, what) for v in row])
    out = np.round(np.asarray(rows, dtype=float), _DIGITS)
    worst = float(np.max(np.abs(out))) if out.size else 0.0
    if worst > OFFSET_MAX_UM:
        raise FlatGridError(f"{what}: an offset of {worst:g} µm; at most {OFFSET_MAX_UM:g} µm")
    # -0.0 kept as 0.0, so the JSON reads as typed.
    return out + 0.0


@dataclass(frozen=True, eq=False)
class FlatGrid:
    """One way's grid: ``nx × ny`` control points spread evenly over ``x_um`` and ``y_um``
    (the flattened frame's µm), each with an offset on the INL sheet and one on the GCL
    sheet (``inl_um`` and ``gcl_um``, ``ny`` rows of ``nx``, µm, + along the flattened Z)."""

    nx: int
    ny: int
    x_um: tuple[float, float]
    y_um: tuple[float, float]
    inl_um: np.ndarray
    gcl_um: np.ndarray

    @classmethod
    def from_dict(cls, raw: Any) -> FlatGrid:
        """A grid as it is kept (:meth:`as_dict`), checked; :class:`FlatGridError` says what
        is wrong."""
        if not isinstance(raw, Mapping):
            raise FlatGridError(f"A grid is an object with nx, ny, x_um, y_um, inl_um and gcl_um, not {raw!r}")
        unknown = sorted(set(raw) - {"nx", "ny", "x_um", "y_um", "inl_um", "gcl_um"})
        if unknown:
            raise FlatGridError(f"A grid has no {', '.join(unknown)}")
        nx = _count(raw.get("nx"), "nx")
        ny = _count(raw.get("ny"), "ny")
        return cls(nx=nx, ny=ny, x_um=_span(raw.get("x_um"), "x_um"), y_um=_span(raw.get("y_um"), "y_um"),
                   inl_um=_offsets(raw.get("inl_um"), nx, ny, "inl_um"),
                   gcl_um=_offsets(raw.get("gcl_um"), nx, ny, "gcl_um"))

    @classmethod
    def blank(cls, nx: int, ny: int, x_um, y_um) -> FlatGrid:
        """A grid of ``nx × ny`` points over ``x_um`` and ``y_um`` with every offset 0."""
        nx, ny = _count(nx, "nx"), _count(ny, "ny")
        zeros = np.zeros((ny, nx))
        return cls(nx=nx, ny=ny, x_um=_span(list(x_um), "x_um"), y_um=_span(list(y_um), "y_um"),
                   inl_um=zeros, gcl_um=zeros.copy())

    def as_dict(self) -> dict[str, Any]:
        """The grid as the volume setting keeps it."""
        return {
            "nx": self.nx, "ny": self.ny, "x_um": list(self.x_um), "y_um": list(self.y_um),
            "inl_um": [[float(v) for v in row] for row in self.inl_um],
            "gcl_um": [[float(v) for v in row] for row in self.gcl_um],
        }

    @property
    def is_zero(self) -> bool:
        """Whether every offset is 0: such a grid moves nothing."""
        return not (np.any(self.inl_um) or np.any(self.gcl_um))

    def _cells(self, x, y) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        """Each point's lattice cell (column ``i``, row ``j``) and where it lies in it
        (``tx``, ``ty`` in 0..1), clamped to the lattice's edge."""
        x = np.asarray(x, dtype=float)
        y = np.asarray(y, dtype=float)
        u = np.clip((x - self.x_um[0]) / (self.x_um[1] - self.x_um[0]) * (self.nx - 1), 0.0, self.nx - 1)
        v = np.clip((y - self.y_um[0]) / (self.y_um[1] - self.y_um[0]) * (self.ny - 1), 0.0, self.ny - 1)
        # A NaN X or Y reads as the lattice's first cell; its Z stays what it was (NaN or not).
        u = np.where(np.isfinite(u), u, 0.0)
        v = np.where(np.isfinite(v), v, 0.0)
        i = np.minimum(np.floor(u).astype(int), self.nx - 2)
        j = np.minimum(np.floor(v).astype(int), self.ny - 2)
        return i, j, u - i, v - j

    @staticmethod
    def _bilinear(grid: np.ndarray, i, j, tx, ty) -> np.ndarray:
        return ((1.0 - tx) * (1.0 - ty) * grid[j, i] + tx * (1.0 - ty) * grid[j, i + 1]
                + (1.0 - tx) * ty * grid[j + 1, i] + tx * ty * grid[j + 1, i + 1])

    def offsets(self, x, y) -> tuple[np.ndarray, np.ndarray]:
        """The INL and GCL offsets (µm) at each ``(x, y)``: bilinear between the lattice
        points, the lattice's edge outside it."""
        i, j, tx, ty = self._cells(x, y)
        return self._bilinear(self.inl_um, i, j, tx, ty), self._bilinear(self.gcl_um, i, j, tx, ty)

    def apply(self, xyz, gcl_z_um: float, inl_z_um: float = 0.0) -> np.ndarray:
        """``xyz`` (µm, N × 3, flattened) with each Z moved by the grid: the INL sheet at
        ``inl_z_um`` moved by its offset, the GCL sheet at ``gcl_z_um`` by its, Z between
        them stretched, beyond them shifted.  X and Y are kept; a NaN Z stays NaN."""
        pts = np.asarray(xyz, dtype=float).reshape(-1, 3)
        out = pts.copy()
        if not len(pts):
            return out
        gap = float(gcl_z_um) - float(inl_z_um)
        if not (math.isfinite(gap) and gap != 0.0):
            raise FlatGridError(f"The flat sheets must be apart to stretch between them, not {gap!r} µm")
        d_inl, d_gcl = self.offsets(pts[:, 0], pts[:, 1])
        f = np.clip((pts[:, 2] - float(inl_z_um)) / gap, 0.0, 1.0)
        out[:, 2] = pts[:, 2] + d_inl + (d_gcl - d_inl) * f
        return out

    def check_gap(self, gcl_z_um: float, inl_z_um: float = 0.0) -> None:
        """Raise :class:`FlatGridError` where the moved sheets come closer than
        :data:`MIN_GAP_FRACTION` of the flat gap, or cross, at any control point."""
        gap = float(gcl_z_um) - float(inl_z_um)
        if not (math.isfinite(gap) and gap != 0.0):
            raise FlatGridError(f"The flat sheets must be apart to stretch between them, not {gap!r} µm")
        moved = (gap + self.gcl_um - self.inl_um) / gap
        worst = float(np.min(moved))
        if worst < MIN_GAP_FRACTION:
            j, i = np.unravel_index(int(np.argmin(moved)), moved.shape)
            raise FlatGridError(
                f"At point {int(i) + 1}, {int(j) + 1} the sheets are {worst * 100:.0f}% as far apart as "
                f"flat; keep them at least {MIN_GAP_FRACTION * 100:.0f}% apart, on the side they are")


def clean_grids(value: Any) -> dict[str, dict[str, Any]] | None:
    """The volume setting ``flatten_grid`` as it is kept: ``{way: grid}`` for the ways in
    :data:`GRID_WAYS` that have one, each checked (:meth:`FlatGrid.from_dict`); ``None``
    when there is none.  A grid whose offsets are all 0 is kept: its lattice is the
    site admin's to start from."""
    if value is None:
        return None
    if not isinstance(value, Mapping):
        raise FlatGridError(f"flatten_grid takes {{way: grid}} for {' and '.join(GRID_WAYS)}, not {value!r}")
    unknown = sorted(str(k) for k in value if k not in GRID_WAYS)
    if unknown:
        raise FlatGridError(f"flatten_grid has a grid for {' or '.join(GRID_WAYS)} only, not {', '.join(unknown)}")
    out: dict[str, dict[str, Any]] = {}
    for way in GRID_WAYS:
        raw = value.get(way)
        if raw is None:
            continue
        try:
            out[way] = FlatGrid.from_dict(raw).as_dict()
        except FlatGridError as exc:
            raise FlatGridError(f"{way} grid: {exc}") from exc
    return out or None


def grid_for(value: Any, way: str) -> FlatGrid | None:
    """``way``'s grid from a kept ``flatten_grid``, or ``None`` when it has none (or what is
    kept does not read as one)."""
    if not isinstance(value, Mapping) or value.get(way) is None:
        return None
    try:
        return FlatGrid.from_dict(value[way])
    except FlatGridError:
        return None

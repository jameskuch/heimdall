"""Where a volume sits in the world frame: translation, rotation and scale (track T1, 2026-12-15).

Every geometry build and every statistic runs in a volume's own frame, in µm (the
source's pixels and sections times its scale, with Flip Z where it is on).  A
**placement** puts that frame into one world frame where volumes meet, so cells
from RC1 and from the Inferior Monkey can be drawn beside or over one another::

    x_world = R · (S · (x − a)) + a + t

* ``a``, the anchor: the point the rotation and scale are about, in the volume's
  frame, µm (the origin by default);
* ``S = diag(sx, sy, sz)``, 1, 1, 1 by default.  A negative value mirrors that axis,
  and a scale other than 1 is for comparing homologous cells across species;
* ``R`` from rotations about x, then y, then z, in degrees, about the fixed axes
  (extrinsic): ``R = Rz · Ry · Rx``.  Scale comes before rotation, so a scale along
  a volume's own depth axis stays along that axis after it is turned;
* ``t``, the translation, µm.

The 4 × 4 matrix is kept with the numbers it is made from, so the order is never
guessed.  The identity is the default, and a volume with no placement is drawn
exactly as before.  A placement is for display: it never changes a mesh, a mesh
key or a measurement (lengths, areas, volumes, IPL depth and facet angles are
measured in the volume's own µm, always).

The web app keeps a placement per volume for everyone (the volume settings,
:mod:`sbfsem.service.volume_settings`) and per person (in the browser); its
JavaScript twin is ``static/js/placement.js``, held to this module by
``tests/fixtures/placement_cases.json``.
"""

from __future__ import annotations

import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

import numpy as np

__all__ = [
    "IDENTITY",
    "METHODS",
    "Placement",
    "PlacementError",
    "clean_placement",
]

#: How a placement was made.  T1 types it; landmark fits, the retina's standard
#: frame and cross-species presets come later (T2 to T4).
METHODS = ("typed",)

#: The largest translation or anchor coordinate taken, µm (a metre: far past any volume).
MAX_UM = 1.0e6
#: The largest turn about one axis, degrees.
MAX_DEG = 360.0
#: The scales taken, by magnitude: a thousandth to a thousand times.
MIN_SCALE = 1.0e-3
MAX_SCALE = 1.0e3
#: The longest note a placement may carry, in characters.
NOTE_MAX = 500


class PlacementError(ValueError):
    """A placement that cannot be used: a value missing, not a number, or out of range."""


def _triple(raw: Any, name: str, *, default: tuple[float, float, float]) -> tuple[float, float, float]:
    if raw is None:
        return default
    if isinstance(raw, (str, bytes)) or not isinstance(raw, Sequence) or len(raw) != 3:
        raise PlacementError(f"{name} takes three numbers, not {raw!r}")
    out = []
    for value in raw:
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise PlacementError(f"{name} takes three numbers, not {raw!r}")
        number = float(value)
        if not math.isfinite(number):
            raise PlacementError(f"{name} takes finite numbers, not {raw!r}")
        out.append(number + 0.0)  # -0.0 becomes 0.0, so an equal placement compares equal
    return out[0], out[1], out[2]


def _rotation(r_deg: tuple[float, float, float]) -> np.ndarray:
    """``Rz · Ry · Rx`` for turns of ``r_deg`` about x, then y, then z (fixed axes)."""
    ax, ay, az = (math.radians(v) for v in r_deg)
    cx, sx = math.cos(ax), math.sin(ax)
    cy, sy = math.cos(ay), math.sin(ay)
    cz, sz = math.cos(az), math.sin(az)
    rx = np.array([[1.0, 0.0, 0.0], [0.0, cx, -sx], [0.0, sx, cx]])
    ry = np.array([[cy, 0.0, sy], [0.0, 1.0, 0.0], [-sy, 0.0, cy]])
    rz = np.array([[cz, -sz, 0.0], [sz, cz, 0.0], [0.0, 0.0, 1.0]])
    return rz @ ry @ rx


@dataclass(frozen=True)
class Placement:
    """One volume's placement in the world frame (see the module's docstring)."""

    t: tuple[float, float, float] = (0.0, 0.0, 0.0)
    r: tuple[float, float, float] = (0.0, 0.0, 0.0)
    s: tuple[float, float, float] = (1.0, 1.0, 1.0)
    anchor: tuple[float, float, float] = (0.0, 0.0, 0.0)
    method: str = "typed"
    note: str = ""

    def __post_init__(self) -> None:
        t = _triple(self.t, "t (µm)", default=(0.0, 0.0, 0.0))
        r = _triple(self.r, "r (degrees)", default=(0.0, 0.0, 0.0))
        s = _triple(self.s, "s", default=(1.0, 1.0, 1.0))
        a = _triple(self.anchor, "anchor (µm)", default=(0.0, 0.0, 0.0))
        for name, values in (("t", t), ("anchor", a)):
            if any(abs(v) > MAX_UM for v in values):
                raise PlacementError(f"{name} must be within ±{MAX_UM:g} µm, not {values}")
        if any(abs(v) > MAX_DEG for v in r):
            raise PlacementError(f"r must be within ±{MAX_DEG:g} degrees, not {r}")
        if any(not MIN_SCALE <= abs(v) <= MAX_SCALE for v in s):
            raise PlacementError(
                f"each scale must be between {MIN_SCALE:g} and {MAX_SCALE:g} in size (a negative one "
                f"mirrors its axis), not {s}")
        if self.method not in METHODS:
            raise PlacementError(f"method takes {' or '.join(METHODS)}, not {self.method!r}")
        if not isinstance(self.note, str):
            raise PlacementError(f"note takes text, not {self.note!r}")
        note = " ".join("".join(ch if ch.isprintable() else " " for ch in self.note).split())
        if len(note) > NOTE_MAX:
            raise PlacementError(f"A placement's note may be {NOTE_MAX} characters at most; this one is {len(note)}")
        object.__setattr__(self, "t", t)
        object.__setattr__(self, "r", r)
        object.__setattr__(self, "s", s)
        object.__setattr__(self, "anchor", a)
        object.__setattr__(self, "note", note)

    # -- the matrix ----------------------------------------------------------
    def rotation(self) -> np.ndarray:
        """R, 3 × 3, float64."""
        return _rotation(self.r)

    def linear(self) -> np.ndarray:
        """R · S, 3 × 3, float64: what a direction in the volume's frame becomes."""
        return self.rotation() @ np.diag(self.s)

    def matrix(self) -> np.ndarray:
        """The 4 × 4 homogeneous matrix, float64, row-major, for column vectors:
        ``T(a + t) · R · S · T(−a)``."""
        linear = self.linear()
        a = np.asarray(self.anchor, dtype=np.float64)
        out = np.eye(4)
        out[:3, :3] = linear
        # t + (a − R S a): exactly t for a translation alone, whatever the anchor.
        out[:3, 3] = np.asarray(self.t, dtype=np.float64) + (a - linear @ a)
        return out

    @property
    def determinant(self) -> float:
        """det(R · S) = sx · sy · sz: negative when the placement mirrors (an odd number of
        negative scales), which turns a surface's faces inside out unless its normals and
        the side drawn follow."""
        return float(self.s[0] * self.s[1] * self.s[2])

    @property
    def mirrors(self) -> bool:
        return self.determinant < 0

    @property
    def scaled(self) -> bool:
        """Whether any scale is other than 1: a view that shows it must say so."""
        return any(v != 1.0 for v in self.s)

    @property
    def is_identity(self) -> bool:
        """No translation, no turn, no scale: drawn exactly where the volume's frame is.
        The anchor and the note do not move anything by themselves."""
        return (all(v == 0.0 for v in self.t) and all(v == 0.0 for v in self.r)
                and all(v == 1.0 for v in self.s))

    def apply(self, points: Any) -> np.ndarray:
        """Points (``(3,)`` or ``(n, 3)``, µm, the volume's frame) in the world frame, float64."""
        p = np.asarray(points, dtype=np.float64)
        a = np.asarray(self.anchor, dtype=np.float64)
        out = (p - a) @ self.linear().T + a + np.asarray(self.t, dtype=np.float64)
        return out

    def invert(self, points: Any) -> np.ndarray:
        """World points back in the volume's frame: :meth:`apply` undone."""
        p = np.asarray(points, dtype=np.float64)
        a = np.asarray(self.anchor, dtype=np.float64)
        back = np.linalg.solve(self.linear(), (p - a - np.asarray(self.t, dtype=np.float64)).T).T
        return back + a

    # -- as kept ---------------------------------------------------------------
    def as_dict(self) -> dict[str, Any]:
        """What the volume settings keep and ``/api/volumes`` serves: the numbers, how the
        placement was made, its note, and the matrix they make (row-major, column vectors)."""
        return {
            "t": list(self.t), "r": list(self.r), "s": list(self.s), "anchor": list(self.anchor),
            "method": self.method, "note": self.note,
            "matrix": [[float(v) for v in row] for row in self.matrix()],
        }

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> Placement:
        """A placement from its kept form; a ``matrix`` in it is not read (it is made again)."""
        if not isinstance(raw, Mapping):
            raise PlacementError(f"a placement is an object with t, r, s and anchor, not {raw!r}")
        known = {"t", "r", "s", "anchor", "method", "note", "matrix"}
        extra = sorted(set(raw) - known)
        if extra:
            raise PlacementError(f"a placement takes {', '.join(sorted(known - {'matrix'}))}; "
                                 f"not {', '.join(extra)}")
        return cls(t=raw.get("t"), r=raw.get("r"), s=raw.get("s"),  # type: ignore[arg-type]
                   anchor=raw.get("anchor"), method=raw.get("method", "typed"),  # type: ignore[arg-type]
                   note=raw.get("note", "") if raw.get("note") is not None else "")


#: The default: every volume where its own frame is.
IDENTITY = Placement()


def clean_placement(raw: Any) -> dict[str, Any] | None:
    """A placement as the volume settings keep it: its :meth:`Placement.as_dict`, or ``None``
    for the identity (the default, so a placement put back to it is no change)."""
    if raw is None:
        return None
    placement = Placement.from_dict(raw)
    return None if placement.is_identity else placement.as_dict()

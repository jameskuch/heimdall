"""The parts of a cell: its soma, its thick processes and its thin ones.

The render audit of 2026-12-11, §1f, option 1: before any setting can differ by part
of a cell (decision 4, the user's), show which annotations each part holds.  No
technique reads this; it changes no surface.  There is no MATLAB counterpart.

* **The soma** is :func:`sbfsem.analysis.branches.soma_of`'s stack (the annotations
  linked to the largest whose centers lie within its radius in XY and that are at
  least a third as wide), counted only when the largest annotation is at least
  :data:`SOMA_MIN_RADIUS_UM` across in radius: Voxel remesh's soma scale
  (``REMESH_MIN_RADIUS_UM``).  A cell whose soma lies outside the volume (Inferior
  c943: its widest annotation is 0.85 µm) has none.
* **Thick** is every other annotation at least ``thick_um`` in radius; **thin** the
  rest.  Left out, ``thick_um`` is :data:`THICK_FACTOR` times the median radius of the
  annotations outside the soma, rounded to :data:`THICK_STEP_UM`: on six cells of
  2026-12-16 from 0.50 µm (c943) to 1.10 µm (Inferior c1178), a sixth to a third of
  their processes.
"""

from __future__ import annotations

from dataclasses import dataclass

import networkx as nx
import numpy as np

from ..geometry.remesh import REMESH_MIN_RADIUS_UM

#: The radius under which a cell's largest annotation is not a soma (µm).
SOMA_MIN_RADIUS_UM = REMESH_MIN_RADIUS_UM

#: The automatic thick threshold: this many times the median radius outside the soma.
THICK_FACTOR = 2.0

#: The automatic thick threshold is rounded to this (µm).
THICK_STEP_UM = 0.05

#: The parts, in the order they are listed.
PART_NAMES = ("soma", "thick", "thin")


@dataclass
class CellParts:
    """Which annotations of a cell are its soma, thick and thin (Location IDs)."""

    soma: list[int]
    thick: list[int]
    thin: list[int]
    thick_um: float
    auto_thick_um: float
    soma_radius_um: float | None

    def to_dict(self) -> dict:
        return {
            "soma": self.soma, "thick": self.thick, "thin": self.thin,
            "thick_um": self.thick_um, "auto_thick_um": self.auto_thick_um,
            "soma_radius_um": self.soma_radius_um,
            "counts": {name: len(getattr(self, name)) for name in PART_NAMES},
        }


def auto_thick_um(radii_um) -> float:
    """:data:`THICK_FACTOR` times the median of ``radii_um``, to :data:`THICK_STEP_UM`;
    the step when there are none."""
    radii = np.asarray(radii_um, dtype=float)
    radii = radii[np.isfinite(radii)]
    if not len(radii):
        return THICK_STEP_UM
    value = THICK_FACTOR * float(np.median(radii))
    return max(THICK_STEP_UM, round(round(value / THICK_STEP_UM) * THICK_STEP_UM, 2))


def cell_parts(neuron, *, thick_um: float | None = None,
               soma_min_um: float = SOMA_MIN_RADIUS_UM) -> CellParts:
    """The soma, thick and thin annotations of ``neuron`` (see the module)."""
    from .branches import soma_of

    nodes = neuron.get_cell_nodes()
    ids = nodes["ID"].to_numpy(dtype=np.int64)
    radius = nodes["Rum"].to_numpy(dtype=float)
    soma_ids: set[int] = set()
    soma_radius = None
    if len(ids):
        try:
            soma = soma_of(neuron)
        except (ValueError, KeyError, nx.NetworkXException):
            soma = None
        if soma is not None and soma.radius_um >= soma_min_um:
            soma_ids = {int(i) for i in soma.location_ids}
            soma_radius = float(soma.radius_um)
    in_soma = np.isin(ids, list(soma_ids)) if soma_ids else np.zeros(len(ids), dtype=bool)
    auto = auto_thick_um(radius[~in_soma])
    cut = auto if thick_um is None else float(thick_um)
    thick = ~in_soma & (radius >= cut)
    thin = ~in_soma & ~thick
    return CellParts(
        soma=sorted(int(i) for i in ids[in_soma]),
        thick=sorted(int(i) for i in ids[thick]),
        thin=sorted(int(i) for i in ids[thin]),
        thick_um=cut, auto_thick_um=auto, soma_radius_um=soma_radius,
    )

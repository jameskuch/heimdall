"""Where a volume sits in the retina (2.117.0; the analysis plan's C3).

A volume is a block cut from one place in one retina, and a cell's numbers
(its dendritic field, its density, its partners) depend on where: a midget
ganglion cell's field grows with eccentricity.  Each volume can carry its
**eccentricity** (mm from the fovea in a primate, or from whatever the source
measures from), its **quadrant** (superior, inferior, nasal, temporal, the four
between them, the fovea, or the visual streak of a rabbit), the **eye**, and the
**source** of those numbers (a paper, a lab notebook, a person).

The numbers are the lab's to give (the analysis plan's decision A7): the volume
table (:mod:`sbfsem.core.volumes`) carries none until they are given, and a
Reviewer on a volume, or a site admin, sets them for everyone from Settings →
Volumes (:mod:`sbfsem.service.volume_settings`).  Once set, every export names
them: the SWC and mesh headers, the cell JSON and the analyses' workbooks.

:func:`clean_retina` checks a value as the Settings tab sends it; :func:`retina_text`
writes one in a line.
"""

from __future__ import annotations

import math
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

__all__ = [
    "EYES",
    "MAX_ECCENTRICITY_MM",
    "QUADRANTS",
    "SOURCE_MAX",
    "RetinaError",
    "RetinaPosition",
    "clean_retina",
    "retina_text",
]

#: Where in the retina, in the words the Settings tab offers.
QUADRANTS: tuple[str, ...] = (
    "superior", "inferior", "nasal", "temporal",
    "superior nasal", "superior temporal", "inferior nasal", "inferior temporal",
    "fovea", "visual streak",
)
EYES: tuple[str, ...] = ("left", "right")
#: The largest eccentricity taken, mm: a human retina is about 22 mm from the fovea to its edge.
MAX_ECCENTRICITY_MM = 30.0
#: The longest source text, in characters.
SOURCE_MAX = 300


class RetinaError(ValueError):
    """A retina position that cannot be kept: a value out of range or not offered."""


@dataclass(frozen=True)
class RetinaPosition:
    """One volume's place in the retina; any part may be unknown."""

    eccentricity_mm: float | None = None
    quadrant: str = ""
    eye: str = ""
    #: Where the numbers come from: a paper, a notebook, a person.
    source: str = ""

    def as_dict(self) -> dict[str, Any]:
        return {"eccentricity_mm": self.eccentricity_mm, "quadrant": self.quadrant, "eye": self.eye,
                "source": self.source}


def _one_line(value: Any, what: str, limit: int) -> str:
    if value is None:
        return ""
    if not isinstance(value, str):
        raise RetinaError(f"{what} takes text, not {value!r}")
    text = " ".join("".join(ch if ch.isprintable() else " " for ch in value).split())
    if len(text) > limit:
        raise RetinaError(f"{what} may be {limit} characters at most; this one is {len(text)}")
    return text


def clean_retina(value: Any) -> dict[str, Any] | None:
    """``value`` as a volume keeps it: a mapping with ``eccentricity_mm`` (0 to
    :data:`MAX_ECCENTRICITY_MM`, or null), ``quadrant`` (one of :data:`QUADRANTS`,
    or empty), ``eye`` (``left``, ``right`` or empty) and ``source`` (text); or
    ``None`` when every part is empty.  A :class:`RetinaError` says why not."""
    if isinstance(value, RetinaPosition):
        value = value.as_dict()
    if not isinstance(value, Mapping):
        raise RetinaError(f"retina takes an object with eccentricity_mm, quadrant, eye and source, not {value!r}")
    unknown = set(value) - {"eccentricity_mm", "quadrant", "eye", "source"}
    if unknown:
        raise RetinaError(f"retina has no {', '.join(sorted(unknown))}; it takes eccentricity_mm, quadrant, "
                          "eye and source")
    ecc = value.get("eccentricity_mm")
    if ecc is not None:
        if isinstance(ecc, bool) or not isinstance(ecc, (int, float)):
            raise RetinaError(f"eccentricity_mm takes a number of millimeters, not {ecc!r}")
        ecc = float(ecc)
        if not math.isfinite(ecc) or not 0.0 <= ecc <= MAX_ECCENTRICITY_MM:
            raise RetinaError(f"eccentricity_mm is 0 to {MAX_ECCENTRICITY_MM:g} mm, not {ecc:g}")
        ecc = round(ecc, 4)
    quadrant = _one_line(value.get("quadrant"), "quadrant", 40).lower()
    if quadrant and quadrant not in QUADRANTS:
        raise RetinaError(f"quadrant takes one of {', '.join(QUADRANTS)}, not {quadrant!r}")
    eye = _one_line(value.get("eye"), "eye", 10).lower()
    if eye and eye not in EYES:
        raise RetinaError(f"eye takes left or right, not {eye!r}")
    source = _one_line(value.get("source"), "source", SOURCE_MAX)
    if ecc is None and not quadrant and not eye and not source:
        return None
    return {"eccentricity_mm": ecc, "quadrant": quadrant, "eye": eye, "source": source}


def retina_text(value: Mapping[str, Any] | RetinaPosition | None) -> str:
    """A retina position in a line: "1.2 mm eccentricity, inferior, right eye (from: …)",
    or "" when none (``None`` or an empty mapping: the service's way of saying none
    to a writer whose ``None`` means the volume table's)."""
    if not value:
        return ""
    if isinstance(value, RetinaPosition):
        value = value.as_dict()
    parts = []
    ecc = value.get("eccentricity_mm")
    if ecc is not None:
        parts.append(f"{float(ecc):g} mm eccentricity")
    if value.get("quadrant"):
        parts.append(str(value["quadrant"]))
    if value.get("eye"):
        parts.append(f"{value['eye']} eye")
    text = ", ".join(parts) or "place not given"
    if value.get("source"):
        text += f" (from: {value['source']})"
    return text

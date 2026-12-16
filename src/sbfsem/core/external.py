"""Volumes from outside Viking: the ones a server's sources file names.

The volumes Viking serves are a fixed table (:class:`~sbfsem.core.volumes.Volumes`).
A volume from another source -- a webKnossos dataset, for now -- is named in a
file the server is given (``SBFSEM_SOURCES_FILE``) and registered here when the
service starts.  The library registers none on its own, so a script or a test
that never reads such a file sees the Viking volumes alone.

An :class:`ExternalVolume` answers the same questions a ``Volumes`` member does
(its ``source``, ``display_name``, ``cached_scale`` ...), so code that only reads
a volume's facts takes either.  What it cannot answer the way Viking does --
an OData service, section transforms, a section correction -- it refuses with
:class:`NotFromViking`, a ``ValueError``, so a route that reaches it answers that
the volume has no such thing rather than failing.

Who may open one is decided by the web layer (the ``readers`` named with it,
nobody else); the library knows nothing of people.
"""

from __future__ import annotations

import json
import os
import re
import threading
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

__all__ = [
    "KINDS",
    "ExternalVolume",
    "NotFromViking",
    "clear",
    "external_volumes",
    "is_external",
    "load_sources_file",
    "lookup",
    "register",
]

#: The sources a volume can come from besides Viking.
KINDS = ("webknossos",)

#: A volume's name is a wire identifier: API paths and cache file names carry it.
_NAME = re.compile(r"^[A-Za-z][A-Za-z0-9_-]{1,63}$")

#: Length units a webKnossos dataset gives its voxel size in, in nanometers.
UNIT_NM = {
    "nanometer": 1.0, "nm": 1.0,
    "micrometer": 1e3, "µm": 1e3, "um": 1e3,
    "millimeter": 1e6, "mm": 1e6,
    "angstrom": 0.1, "ångström": 0.1,
    "picometer": 1e-3, "pm": 1e-3,
}


class NotFromViking(ValueError):
    """Asked of a volume what only a Viking volume has (OData, section transforms)."""


@dataclass(eq=False)
class ExternalVolume:
    """One volume from outside Viking, as the sources file names it.

    ``scale_nm`` is the voxel size in nanometers.  When the file leaves it out
    it is read from the source the first time a cell is loaded
    (:meth:`set_scale`); until then it is ``(1, 1, 1)``.
    """

    name: str
    kind: str
    display_name: str
    #: The source's server (``https://webknossos.org``).
    url: str
    #: The dataset's ID on that server.
    dataset: str
    #: The segmentation layer whose segments are the cells.
    layer: str = "segmentation"
    #: The agglomerate mapping that joins supervoxels into cells; ``None`` reads
    #: the segmentation as it is.
    mapping: str | None = None
    #: The precomputed mesh file :meth:`WebKnossosClient.mesh` reads a cell's
    #: surface from (the app draws cells from their traced outlines instead).
    mesh_file: str | None = None
    #: The resolution (a magnification of the layer, ``(x, y, z)``) a cell's
    #: section outlines are traced at; ``None``: the finest whose voxel is at
    #: least 30 nm across (:func:`sbfsem.sources.webknossos.choose_trace_mag`).
    trace_mag: tuple[int, int, int] | None = None
    animal: str = "unknown"
    lab: str | None = None
    scale_nm: tuple[float, float, float] = (1.0, 1.0, 1.0)
    #: The accounts that may open it.  Nobody else sees it listed.
    readers: tuple[str, ...] = ()
    aliases: tuple[str, ...] = ()
    #: The source's API version the routes are asked under.
    api_version: int = 16
    #: The read-only token the source shares this dataset with (webKnossos:
    #: the dataset's sharing token).  Never sent to a browser.
    token: str = field(default="", repr=False)
    #: Whether ``scale_nm`` came from the file or from the source.
    scale_from: str = "unset"

    # -- what a Volumes member answers ------------------------------------
    is_odata = False
    viking_name: str | None = None
    abbrev: str | None = None
    has_cones = False
    has_boundary = False
    has_custom_transform = False
    vikingxml_url: str | None = None
    flip_z = False
    #: Where in the retina: not kept for a volume from outside Viking (2.117.0).
    retina = None
    n_sections: int | None = None
    custom_transform_columns: tuple[str, str] = ("", "")

    @property
    def source(self) -> str:
        return self.name

    @property
    def value(self) -> str:
        return self.name

    @property
    def cached_scale(self) -> tuple[float, float, float]:
        return self.scale_nm

    @property
    def service_root(self) -> str:
        raise NotFromViking(f"{self.display_name} is a {self.kind} volume: it has no OData service")

    def set_scale(self, scale_nm, *, source: str) -> None:
        """Take the voxel size the source reports, in nanometers."""
        values = tuple(float(v) for v in scale_nm)
        if len(values) != 3 or not all(v > 0 for v in values):
            raise ValueError(f"{self.name}: a voxel size needs three positive numbers, not {scale_nm!r}")
        self.scale_nm = (values[0], values[1], values[2])
        self.scale_from = source

    def __str__(self) -> str:  # pragma: no cover - trivial
        return self.name

    def __repr__(self) -> str:
        return f"ExternalVolume({self.name!r}, {self.kind}, dataset={self.dataset!r})"


_lock = threading.Lock()
_volumes: dict[str, ExternalVolume] = {}
_aliases: dict[str, str] = {}


def register(volume: ExternalVolume) -> ExternalVolume:
    """Add ``volume`` to the registry; a name or alias a Viking volume or another
    external volume already answers to is refused."""
    from .volumes import _ALIAS_LOOKUP  # the module that imports this one

    if volume.kind not in KINDS:
        raise ValueError(f"{volume.name}: unknown source kind {volume.kind!r} (one of {KINDS})")
    if not _NAME.match(volume.name):
        raise ValueError(f"{volume.name!r} is not a usable volume name: a letter, then letters, digits, - or _")
    names = {volume.name.lower(), *(a.strip().lower() for a in volume.aliases if a.strip())}
    with _lock:
        for name in names:
            if name in _ALIAS_LOOKUP:
                raise ValueError(f"{volume.name}: {name!r} is already a Viking volume's name")
            held = _aliases.get(name)
            if held is not None and held != volume.name:
                raise ValueError(f"{volume.name}: {name!r} is already {held}'s name")
        _volumes[volume.name] = volume
        for name in names:
            _aliases[name] = volume.name
    return volume


def clear() -> None:
    """Forget every external volume (a test, or the service reading its file again)."""
    with _lock:
        _volumes.clear()
        _aliases.clear()


def lookup(name: Any) -> ExternalVolume | None:
    """The external volume ``name`` (a name, an alias or the volume) names, else ``None``."""
    if isinstance(name, ExternalVolume):
        return name
    if not isinstance(name, str):
        return None
    with _lock:
        canonical = _aliases.get(name.strip().lower())
        return _volumes.get(canonical) if canonical else None


def is_external(source: Any) -> bool:
    return lookup(source) is not None


def external_volumes() -> list[ExternalVolume]:
    with _lock:
        return list(_volumes.values())


def load_sources_file(path: str | os.PathLike[str], *,
                      env: Mapping[str, str] | None = None) -> list[ExternalVolume]:
    """Read a sources file and return its volumes, not yet registered.

    The file is JSON::

        {"webknossos": {"url": "https://webknossos.org",
                        "volumes": [{"name": "...", "display_name": "...",
                                     "dataset": "<dataset id>", "mapping": "...",
                                     "trace_mag": [8, 8, 1], "readers": ["..."],
                                     "token": "<the dataset's sharing token>"}]}}

    A volume's ``token`` may instead be ``"env:NAME"``, read from the
    environment variable ``NAME`` (a server's secrets file).  The file holds
    tokens, so it should be readable by the service alone.
    """
    if env is None:
        env = os.environ
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError(f"{path}: expected a JSON object keyed by source kind")
    out: list[ExternalVolume] = []
    for kind, block in data.items():
        if kind.startswith("_"):
            continue  # a comment
        if kind not in KINDS:
            raise ValueError(f"{path}: unknown source kind {kind!r} (one of {KINDS})")
        if not isinstance(block, dict):
            raise ValueError(f"{path}: {kind} must be an object")
        url = str(block.get("url") or "").rstrip("/")
        for entry in block.get("volumes") or ():
            out.append(_volume_from(kind, url, entry, env, path))
    return out


def _volume_from(kind: str, url: str, entry: dict, env, path) -> ExternalVolume:
    if not isinstance(entry, dict):
        raise ValueError(f"{path}: each volume must be an object")
    name = str(entry.get("name") or "")
    where = f"{path}: {name or 'a volume'}"
    dataset = str(entry.get("dataset") or "")
    if not dataset:
        raise ValueError(f"{where} names no dataset")
    base = str(entry.get("url") or url).rstrip("/")
    if not base.startswith(("https://", "http://")):
        raise ValueError(f"{where} names no server url")
    token = str(entry.get("token") or entry.get("sharing_token") or "")
    if token.startswith("env:"):
        token = env.get(token[4:], "")
    readers = entry.get("readers") or ()
    if isinstance(readers, str) or not all(isinstance(r, str) for r in readers):
        raise ValueError(f"{where}: readers must be a list of account names")
    volume = ExternalVolume(
        name=name,
        kind=kind,
        display_name=str(entry.get("display_name") or name),
        url=base,
        dataset=dataset,
        layer=str(entry.get("layer") or "segmentation"),
        mapping=entry.get("mapping") or None,
        mesh_file=entry.get("mesh_file") or None,
        trace_mag=_trace_mag(entry.get("trace_mag"), where),
        animal=str(entry.get("animal") or "unknown"),
        lab=entry.get("lab") or None,
        readers=tuple(r.strip() for r in readers if r.strip()),
        aliases=tuple(str(a) for a in entry.get("aliases") or ()),
        api_version=int(entry.get("api_version") or 16),
        token=token,
    )
    if entry.get("scale_nm") is not None:
        volume.set_scale(entry["scale_nm"], source="file")
    return volume


def _trace_mag(value, where: str) -> tuple[int, int, int] | None:
    """A sources entry's ``trace_mag``: three positive integers, or none given."""
    if value is None:
        return None
    try:
        mag = tuple(int(v) for v in value)
    except (TypeError, ValueError):
        raise ValueError(f"{where}: trace_mag must be three integers, not {value!r}") from None
    if len(mag) != 3 or min(mag) < 1:
        raise ValueError(f"{where}: trace_mag must be three positive integers, not {value!r}")
    return mag[0], mag[1], mag[2]

"""Read cells from a webKnossos dataset (webknossos.org or a server of its own).

A webKnossos cell is a segment of the dataset's segmentation layer, or an
agglomerate of segments under a mapping (the dataset's ``agglomerate_view_*``).
It is loaded as section outlines traced from the segmentation
(:mod:`sbfsem.sources.outlines`): the blocks it touches are found in the
dataset's segment index (or, for a dataset without one, grown from a point
in each supervoxel, :meth:`WebKnossosClient.grow_blocks`), read with the mapping
applied, and each section's
regions become polygon annotations, linked where they overlap.  Its surface is
then built like any traced cell's.  The dataset's precomputed mesh is still
readable (:meth:`WebKnossosClient.mesh`), but an agglomerate's mesh is its
supervoxels' surfaces side by side, the walls between them inside the cell.

Raw HTTP to routes pinned by API version, not webKnossos's Python client: the
client is AGPL-3.0, and this project is MIT.  The routes and what they answer
are in ``docs/context/data-sources-plan-2026-12-15.md`` §1.2.

The dataset's sharing token is the credential: read-only, one dataset, and
revocable from the dataset's settings.  It travels in the query string
(``sharingToken`` to webKnossos, ``token`` to its datastore), so this module
never lets a URL that carries it reach a log or an error message.
"""

from __future__ import annotations

import hashlib
import json
import logging
import re
import struct
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx
import numpy as np

from .. import progress
from ..core.external import UNIT_NM, ExternalVolume
from ..geometry.mesh import Mesh
from .outlines import BLOCK, TRACE_VERSION, OutlineSet, trace

__all__ = [
    "WebKnossosClient",
    "WebKnossosError",
    "choose_trace_mag",
    "client_for",
    "load_cell",
    "parse_stl",
    "scale_from_dataset",
]

log = logging.getLogger(__name__)

#: Seconds a request may take; a whole cell's mesh can be tens of megabytes.
TIMEOUT_S = 120.0

#: A segment's box is asked at the finest resolution whose voxel is at least this wide (nm): 80 nm
#: at 16-16-2 here, 0.27 s for 10 segments and 0.72 s for 100 (2026-12-18).
BOX_MIN_NM = 80.0

#: Segments whose boxes are asked in one request.
BOXES_PER_REQUEST = 100

#: Blocks asked for in one data request: 64 of 32^3 uint32 voxels are 8 MB.
BLOCKS_PER_REQUEST = 64

#: A cell grown from its seeds (a dataset with no segment index) reads at most this many blocks
#: (c5163688, the largest traced so far, touches 11,348 at 8-8-1).
GROW_MAX_BLOCKS = 60_000

#: Blocks read at a time while growing (64 MB of uint32 labels).
GROW_WAVE_BLOCKS = 512

#: The load's stage while a cell's blocks are grown, reported as blocks found so far.
GROW_STAGE = "finding the cell's blocks (no segment index)"

#: Seeds from the agglomerate graph taken at most (one point per supervoxel; the rest are found by
#: growing, since a supervoxel's neighbors share its blocks).
GROW_MAX_SEEDS = 20_000

#: How a cell's blocks were found: from the dataset's segment index, or grown from seed points.
FOUND_BY_INDEX = "segment index"

#: The finest resolution traced by default has voxels at least this wide (nm):
#: a traced outline's own precision, finer than Viking's sections are thick.
TRACE_MIN_NM = 30.0

_ELEMENT_DTYPES = {"uint8": "<u1", "uint16": "<u2", "uint32": "<u4", "uint64": "<u8",
                   "int8": "<i1", "int16": "<i2", "int32": "<i4", "int64": "<i8"}


#: Supervoxels mapped to their agglomerates in one request (a million in 19.5 s, 3.9 MB asked).
AGGLOMERATES_PER_REQUEST = 1_000_000


class WebKnossosError(ValueError):
    """webKnossos refused or failed a request.  The message never holds a token."""

    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.status = status


_TOKEN_IN_URL = re.compile(r"((?:sharingToken|token)=)[^&\s\"']+", re.IGNORECASE)


def redact(text: str) -> str:
    """``text`` with any token in a query string replaced by ``…``."""
    return _TOKEN_IN_URL.sub(r"\1…", text)


class _RedactTokens(logging.Filter):
    """httpx logs each request's URL at INFO; the token in it never reaches a log."""

    def filter(self, record: logging.LogRecord) -> bool:
        if record.args:
            args = record.args if isinstance(record.args, tuple) else (record.args,)
            record.args = tuple(redact(str(a)) if "oken=" in str(a) else a for a in args)
        if isinstance(record.msg, str) and "oken=" in record.msg:
            record.msg = redact(record.msg)
        return True


for _name in ("httpx", "httpcore"):
    _logger = logging.getLogger(_name)
    if not any(isinstance(f, _RedactTokens) for f in _logger.filters):
        _logger.addFilter(_RedactTokens())


def scale_from_dataset(dataset: dict) -> tuple[float, float, float]:
    """The voxel size in nanometers a dataset document gives (``dataSource.scale``:
    ``{"factor": [x, y, z], "unit": "nanometer"}``, or a bare ``[x, y, z]`` in
    nanometers from servers before units)."""
    scale = (dataset.get("dataSource") or {}).get("scale")
    if scale is None:
        raise WebKnossosError("the dataset gives no voxel size (dataSource.scale)")
    if isinstance(scale, dict):
        factor = scale.get("factor")
        unit = str(scale.get("unit") or "nanometer").strip().lower()
    else:
        factor, unit = scale, "nanometer"
    if unit not in UNIT_NM:
        raise WebKnossosError(f"the dataset's voxel size is in {unit!r}, a unit not read here")
    try:
        values = [float(v) * UNIT_NM[unit] for v in (factor or ())]
    except (TypeError, ValueError) as exc:
        raise WebKnossosError(f"unreadable voxel size {factor!r}") from exc
    if len(values) != 3 or not all(v > 0 for v in values):
        raise WebKnossosError(f"unreadable voxel size {factor!r}")
    return values[0], values[1], values[2]


def parse_stl(data: bytes) -> tuple[np.ndarray, np.ndarray]:
    """A binary STL's triangles as ``(vertices, faces)``, its corners welded.

    STL repeats each corner in every triangle that has it; corners with the
    same three float32 values become one vertex, and a triangle left with two
    corners the same is dropped.  Coordinates stay as the file has them
    (float64 of the float32 values).
    """
    if len(data) < 84:
        raise WebKnossosError(f"not an STL file ({len(data)} bytes)")
    (count,) = struct.unpack_from("<I", data, 80)
    if 84 + 50 * count != len(data):
        raise WebKnossosError(
            f"not a binary STL: {count:,} triangles need {84 + 50 * count:,} bytes, the reply has {len(data):,}")
    if count == 0:
        return np.zeros((0, 3)), np.zeros((0, 3), dtype=np.int64)
    record = np.dtype([("normal", "<f4", 3), ("corners", "<f4", (3, 3)), ("attr", "<u2")])
    triangles = np.frombuffer(data, dtype=record, count=count, offset=84)["corners"]
    corners = np.ascontiguousarray(triangles.reshape(-1, 3))
    # Weld on the exact bits: the corners of one vertex are written from one value.
    keys = corners.view(np.dtype((np.void, corners.dtype.itemsize * 3))).ravel()
    _, first, inverse = np.unique(keys, return_index=True, return_inverse=True)
    vertices = corners[first].astype(np.float64)
    faces = inverse.reshape(-1, 3).astype(np.int64)
    keep = (faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])
    return vertices, faces[keep]


def _varint(data: bytes, at: int) -> tuple[int, int]:
    value = shift = 0
    while True:
        if at >= len(data):
            raise WebKnossosError("a protobuf reply ended inside a number")
        byte = data[at]
        at += 1
        value |= (byte & 0x7F) << shift
        if not byte & 0x80:
            return value, at
        shift += 7
        if shift > 63:
            raise WebKnossosError("a protobuf number is longer than 64 bits")


def _proto_fields(data: bytes) -> list[tuple[int, int | bytes]]:
    """A protobuf message's fields in order, ``(number, value)``: a varint as an int, a
    length-delimited field as its bytes (fixed-width fields are skipped).  Only what the
    datastore's ``AgglomerateGraph`` needs; webKnossos's own client is AGPL (see the module)."""
    out: list[tuple[int, int | bytes]] = []
    at = 0
    while at < len(data):
        key, at = _varint(data, at)
        number, wire = key >> 3, key & 7
        if wire == 0:
            value, at = _varint(data, at)
            out.append((number, value))
        elif wire == 2:
            size, at = _varint(data, at)
            if at + size > len(data):
                raise WebKnossosError("a protobuf reply ended inside a field")
            out.append((number, data[at:at + size]))
            at += size
        elif wire in (1, 5):
            at += 8 if wire == 1 else 4
            if at > len(data):
                raise WebKnossosError("a protobuf reply ended inside a field")
        else:
            raise WebKnossosError(f"unreadable protobuf (wire type {wire})")
    return out


def encode_longs(values) -> bytes:
    """A protobuf ``ListOfLong`` (``repeated int64 items = 1``, packed) of non-negative integers."""
    payload = bytearray()
    for v in np.asarray(values, dtype=np.uint64).tolist():
        while v >= 0x80:
            payload.append((v & 0x7F) | 0x80)
            v >>= 7
        payload.append(v)
    head = bytearray([0x0A])
    n = len(payload)
    while n >= 0x80:
        head.append((n & 0x7F) | 0x80)
        n >>= 7
    head.append(n)
    return bytes(head) + bytes(payload)


def decode_longs(data: bytes) -> np.ndarray:
    """The integers of a protobuf ``ListOfLong``, packed or not (the datastore sends them unpacked)."""
    out: list[int] = []
    for number, value in _proto_fields(data):
        if number != 1:
            continue
        if isinstance(value, int):
            out.append(value)
            continue
        at = 0
        while at < len(value):
            item, at = _varint(value, at)
            out.append(item)
    return np.asarray(out, dtype=np.int64)


def _int32(value: int) -> int:
    """A protobuf ``int32`` read as a varint (a negative one is sent in 64 bits)."""
    value &= (1 << 64) - 1
    return value - (1 << 64) if value >= 1 << 63 else value


def graph_positions(data: bytes) -> np.ndarray:
    """The supervoxels' positions of an ``AgglomerateGraph`` (``positions = 3``, each a
    ``Vec3IntProto`` of ``x = 1``, ``y = 2``, ``z = 3``), ``(n, 3)`` int64: the agglomerate
    file's own numbers, which webKnossos places in its finest voxels (mag 1)."""
    rows = []
    for number, value in _proto_fields(data):
        if number != 3 or not isinstance(value, bytes):
            continue
        xyz = {n: _int32(v) for n, v in _proto_fields(value) if isinstance(v, int)}
        if not {1, 2, 3} <= set(xyz):
            raise WebKnossosError("an agglomerate graph position lacks x, y or z")
        rows.append((xyz[1], xyz[2], xyz[3]))
    return np.asarray(rows, dtype=np.int64).reshape(-1, 3)


@dataclass
class _Grown:
    """A cell's blocks found by growing (:meth:`WebKnossosClient.grow_blocks`): their corners in
    the resolution's voxels (x, y, z), sorted by z then y then x, each block's mask packed
    (:func:`numpy.packbits` of the ``[z, y, x]`` booleans), and what the growth did."""
    corners: np.ndarray
    packed: list[np.ndarray]
    about: dict[str, Any]

    def masks(self, rows: np.ndarray) -> np.ndarray:
        """The masks of the blocks ``rows`` (indices into :attr:`corners`), unpacked."""
        out = np.zeros((len(rows), BLOCK, BLOCK, BLOCK), dtype=bool)
        for i, r in enumerate(rows):
            out[i] = np.unpackbits(self.packed[int(r)], count=BLOCK ** 3).reshape(BLOCK, BLOCK, BLOCK).astype(bool)
        return out


#: The 26 neighbors of a block, and for each the slice of a block's mask that touches it.
_NEIGHBORS = [(dx, dy, dz) for dz in (-1, 0, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if (dx, dy, dz) != (0, 0, 0)]


def _face(step: int) -> slice:
    return slice(0, 1) if step < 0 else slice(BLOCK - 1, BLOCK) if step > 0 else slice(None)


def touched_neighbors(mask: np.ndarray) -> list[tuple[int, int, int]]:
    """The neighbors ``(dx, dy, dz)`` of a block whose shared face, edge or corner holds a voxel
    of the cell (``mask`` indexed ``[z, y, x]``): where the cell may go on."""
    return [n for n in _NEIGHBORS if mask[_face(n[2]), _face(n[1]), _face(n[0])].any()]


@dataclass
class _Dataset:
    document: dict
    datastore: str
    scale_nm: tuple[float, float, float]


class WebKnossosClient:
    """One dataset's routes, as the volume's sources entry names them."""

    def __init__(self, volume: ExternalVolume, *, client: httpx.Client | None = None,
                 timeout: float = TIMEOUT_S):
        if volume.kind != "webknossos":
            raise ValueError(f"{volume.name} is a {volume.kind} volume, not webKnossos")
        self.volume = volume
        self._http = client or httpx.Client(timeout=timeout, follow_redirects=False)
        self._owns_http = client is None
        self._lock = threading.Lock()
        self._dataset: _Dataset | None = None
        #: ``hasSegmentIndex`` as the datastore answered it (None: not asked, or no clear answer).
        self._has_index: bool | None = None
        self._index_asked = False
        #: The blocks last grown per (segment, mag), with their masks packed: a search and a trace
        #: of one cell grow it once.
        self._grown: dict[tuple[int, tuple[int, int, int]], _Grown] = {}
        #: How the last cell's blocks were found (:data:`FOUND_BY_INDEX` or the seeds' source).
        self.found_by: dict[int, str] = {}

    def close(self) -> None:
        if self._owns_http:
            self._http.close()

    # -- requests ----------------------------------------------------------
    def _request(self, method: str, url: str, *, token_param: str,
                 json_body: Any = None, accept: str | None = None) -> httpx.Response:
        params = {token_param: self.volume.token} if self.volume.token else {}
        headers = {"Accept": accept} if accept else {}
        try:
            reply = self._http.request(method, url, params=params, json=json_body, headers=headers)
        except httpx.HTTPError as exc:
            # The exception's text can hold the request's URL, token and all.
            raise WebKnossosError(f"{method} {url}: {type(exc).__name__}") from None
        if reply.status_code >= 400:
            detail = redact(reply.text[:300].strip()) if reply.text else ""
            hint = ""
            if reply.status_code in (401, 403, 404) and not self.volume.token:
                hint = " (no sharing token is set for this volume)"
            raise WebKnossosError(f"{method} {url}: {reply.status_code} {detail}{hint}".rstrip(),
                                  status=reply.status_code)
        return reply

    def _api(self, path: str) -> str:
        return f"{self.volume.url}/api/v{self.volume.api_version}/{path.lstrip('/')}"

    def _layer(self, path: str) -> str:
        ds = self.dataset().datastore
        v = self.volume
        return (f"{ds}/data/v{v.api_version}/datasets/{v.dataset}/layers/{v.layer}/"
                f"{path.lstrip('/')}")

    # -- the dataset -------------------------------------------------------
    def dataset(self, *, fresh: bool = False) -> _Dataset:
        """The dataset's document, its datastore and its voxel size, read once."""
        with self._lock:
            if self._dataset is not None and not fresh:
                return self._dataset
        reply = self._request("GET", self._api(f"datasets/{self.volume.dataset}"), token_param="sharingToken")
        try:
            document = reply.json()
        except ValueError as exc:
            raise WebKnossosError("the dataset document is not JSON") from exc
        if not isinstance(document, dict):
            raise WebKnossosError("the dataset document is not a JSON object")
        datastore = str((document.get("dataStore") or {}).get("url") or "").rstrip("/")
        if not datastore.startswith(("https://", "http://")):
            raise WebKnossosError("the dataset names no datastore")
        scale = scale_from_dataset(document)
        layers = [layer.get("name") for layer in (document.get("dataSource") or {}).get("dataLayers") or ()]
        if layers and self.volume.layer not in layers:
            raise WebKnossosError(f"the dataset has no layer {self.volume.layer!r} (it has {', '.join(map(str, layers))})")
        found = _Dataset(document=document, datastore=datastore, scale_nm=scale)
        with self._lock:
            self._dataset = found
        if self.volume.scale_from != "file":
            self.volume.set_scale(scale, source="webknossos")
        return found

    def scale_nm(self) -> tuple[float, float, float]:
        if self.volume.scale_from == "file":
            return self.volume.scale_nm
        return self.dataset().scale_nm

    def _layer_document(self) -> dict:
        for layer in (self.dataset().document.get("dataSource") or {}).get("dataLayers") or ():
            if layer.get("name") == self.volume.layer:
                return layer
        return {}

    def layer_mags(self) -> list[tuple[int, int, int]]:
        """The resolutions the segmentation layer is stored at, finest first."""
        out = []
        for entry in self._layer_document().get("mags") or self._layer_document().get("resolutions") or ():
            mag = entry.get("mag") if isinstance(entry, dict) else entry
            try:
                x, y, z = (int(v) for v in mag or ())
            except (TypeError, ValueError):
                continue
            out.append((x, y, z))
        return sorted(set(out), key=lambda m: (m[0] * m[1] * m[2], m))

    def element_dtype(self) -> np.dtype:
        """The voxel type of the segmentation layer (``elementClass``)."""
        name = str(self._layer_document().get("elementClass") or "uint32")
        if name not in _ELEMENT_DTYPES:
            raise WebKnossosError(f"the layer's voxels are {name!r}, a type not read here")
        return np.dtype(_ELEMENT_DTYPES[name])

    def trace_mag(self) -> tuple[int, int, int]:
        """The resolution a cell's outlines are traced at (:func:`choose_trace_mag`)."""
        return choose_trace_mag(self.layer_mags(), self.scale_nm(), wanted=self.volume.trace_mag)

    def has_segment_index(self) -> bool | None:
        """Whether the datastore keeps a segment index for the layer (``GET hasSegmentIndex``),
        asked once per client (so once per volume while the server runs).  None when the route
        gave no clear answer (an older datastore, a failed request): the index is then tried as
        before, and its own error says what went wrong."""
        with self._lock:
            if self._index_asked:
                return self._has_index
        try:
            answer = self._request("GET", self._layer("hasSegmentIndex"), token_param="token").json()
            found = answer if isinstance(answer, bool) else None
        except (WebKnossosError, ValueError) as exc:
            log.info("%s: hasSegmentIndex gave no answer (%s); the segment index is tried",
                     self.volume.name, redact(str(exc)))
            found = None
        with self._lock:
            self._has_index, self._index_asked = found, True
        return found

    def _not_found(self) -> str:
        """Where a cell with no blocks was looked for, in words."""
        if self.has_segment_index() is False:
            return "not where its seeds point (the dataset has no segment index)"
        return "not in the dataset's segment index"

    def segment_blocks(self, segment_id: int, mag, *, report=None) -> np.ndarray:
        """The corners of the 32^3 blocks the cell touches at ``mag``, in that
        resolution's voxels (x, y, z), from the dataset's segment index; under an
        agglomerate mapping, every block any of its supervoxels touches.  A dataset
        without a segment index has them grown from points inside the cell
        (:meth:`grow_blocks`), each block read once to know."""
        if self.has_segment_index() is False:
            return self.grow_blocks(segment_id, mag, report=report).corners
        self.found_by[int(segment_id)] = FOUND_BY_INDEX
        return self._indexed_blocks(segment_id, mag)

    def _indexed_blocks(self, segment_id: int, mag) -> np.ndarray:
        """The segment index's answer (``POST segmentIndex/{id}``)."""
        body: dict[str, Any] = {"mag": [int(m) for m in mag], "cubeSize": [BLOCK] * 3}
        if self.volume.mapping:
            body["mappingName"] = self.volume.mapping
        reply = self._request("POST", self._layer(f"segmentIndex/{int(segment_id)}"),
                              token_param="token", json_body=body)
        try:
            corners = np.asarray(reply.json(), dtype=np.int64).reshape(-1, 3)
        except (ValueError, TypeError) as exc:
            raise WebKnossosError("the segment index answer is not a list of positions") from exc
        return np.unique(corners, axis=0) if len(corners) else corners

    # -- a dataset without a segment index ---------------------------------
    def _mag1_box(self) -> np.ndarray | None:
        box = self.layer_box()
        if box is None:
            return None
        return np.array([[box["x0"], box["y0"], box["z0"]], [box["x1"], box["y1"], box["z1"]]])

    def graph_seeds(self, segment_id: int) -> np.ndarray:
        """Points inside the cell, in the finest voxels (mag 1, x, y, z): one per supervoxel of
        the agglomerate, from the agglomerate file (``GET agglomerates/{mapping}/agglomerateGraph/
        {id}``, protobuf).  Needs a mapping."""
        if not self.volume.mapping:
            raise WebKnossosError("no mapping: a segment has no agglomerate graph")
        reply = self._request("GET", self._layer(f"agglomerates/{self.volume.mapping}/agglomerateGraph/"
                                                 f"{int(segment_id)}"),
                              token_param="token", accept="application/x-protobuf")
        return graph_positions(reply.content)

    def _as_mag1(self, points: np.ndarray, what: str) -> np.ndarray:
        """``points`` in the finest voxels, by which unit puts them in the layer's box (the agglomerate
        file's positions are voxels on both primate retina datasets)."""
        box = self._mag1_box()
        if not len(points) or box is None:
            return np.floor(points).astype(np.int64)
        scale = np.asarray(self.scale_nm(), dtype=float)
        for unit, mag1 in (("voxels", points), ("nm", points / scale)):
            if ((mag1 >= box[0] - 1) & (mag1 <= box[1] + 1)).all():
                log.info("%s: %s read as %s", self.volume.name, what, unit)
                return np.floor(mag1).astype(np.int64)
        raise WebKnossosError(f"the {what} lie outside the layer's box in voxels and in nanometers: "
                              "their unit is not known")

    def seeds(self, segment_id: int) -> tuple[np.ndarray, str]:
        """Points inside a cell, mag-1 voxels, and where they came from: a point in each of its
        supervoxels, from the agglomerate graph.  The mesh file is no help here: on the SOFIMA dataset
        a chunk is 1024 mesh voxels across (20 x 20 x 51 um at 4-4-1), its corner given in those
        voxels, and a whole small cell has a single corner (measured 2026-12-21)."""
        if not self.volume.mapping:
            raise WebKnossosError(
                f"segment {segment_id}: the dataset has no segment index, and without a mapping there is no "
                "agglomerate graph to say where the cell lies", status=404)
        try:
            points = self.graph_seeds(segment_id)
        except WebKnossosError as exc:
            raise WebKnossosError(
                f"segment {segment_id}: the dataset has no segment index, and its agglomerate graph did not "
                f"answer ({exc})", status=exc.status if exc.status in (404, 400) else 502) from None
        if not len(points):
            raise WebKnossosError(f"segment {segment_id}: the dataset has no segment index, and the agglomerate "
                                  "graph has no supervoxel of it", status=404)
        return self._as_mag1(points.astype(float), "agglomerate graph positions"), "agglomerate graph"

    def grow_blocks(self, segment_id: int, mag, *, report=None, max_blocks: int = GROW_MAX_BLOCKS) -> _Grown:
        """The blocks a cell touches at ``mag``, for a dataset with no segment index: the blocks
        holding its seed points (:meth:`seeds`) are read, and from each that holds a voxel of the
        cell, every neighbor whose shared face, edge or corner it touches, until none is left.
        Every block the cell's voxels reach from a seed is found, and a block is read once; a piece
        of the cell with no seed in it would be missed, so seeds are a point in every supervoxel.
        Kept per (cell, resolution) for the next asker (a trace after a search)."""
        segment_id = int(segment_id)
        mag = (int(mag[0]), int(mag[1]), int(mag[2]))
        key = (segment_id, mag)
        with self._lock:
            held = self._grown.get(key)
        if held is not None:
            return held
        start = time.time()
        points, source = self.seeds(segment_id)
        if len(points) > GROW_MAX_SEEDS:
            points = points[np.linspace(0, len(points) - 1, GROW_MAX_SEEDS).astype(np.int64)]
        size = np.asarray(mag, dtype=np.int64) * BLOCK
        seeds = np.unique(points // size, axis=0)
        limit = None
        box = self._mag1_box()
        if box is not None:
            limit = (np.floor(box[0] / size).astype(np.int64), np.ceil(box[1] / size).astype(np.int64) - 1)
        seen: set[tuple[int, int, int]] = set()
        kept: dict[tuple[int, int, int], np.ndarray] = {}
        frontier: list[tuple[int, int, int]] = [(int(b[0]), int(b[1]), int(b[2])) for b in seeds]
        seen.update(frontier)
        reads = 0
        while frontier:
            progress.check_stop()
            if len(seen) > max_blocks:
                raise WebKnossosError(
                    f"segment {segment_id}: growing it from its seeds would read more than {max_blocks:,} blocks "
                    f"at {'-'.join(map(str, mag))}", status=413)
            following: list[tuple[int, int, int]] = []
            # A wave read GROW_WAVE_BLOCKS at a time, so its labels (128 kB a block) never all
            # sit in memory at once.
            for at in range(0, len(frontier), GROW_WAVE_BLOCKS):
                progress.check_stop()
                wave = frontier[at:at + GROW_WAVE_BLOCKS]
                labels = self.read_labels(np.asarray(wave, dtype=np.int64) * BLOCK, mag)
                reads += len(wave)
                for block, lab in zip(wave, labels, strict=True):
                    if lab is None:
                        continue
                    mask = lab == segment_id
                    if not mask.any():
                        continue
                    kept[block] = np.packbits(mask.ravel())
                    for dx, dy, dz in touched_neighbors(mask):
                        n = (block[0] + dx, block[1] + dy, block[2] + dz)
                        if n in seen:
                            continue
                        if limit is not None and not all(limit[0][i] <= n[i] <= limit[1][i] for i in range(3)):
                            continue
                        seen.add(n)
                        following.append(n)
                if report is not None:
                    report(GROW_STAGE, len(kept), None)
            frontier = following
        order = sorted(kept, key=lambda b: (b[2], b[1], b[0]))
        corners = np.asarray(order, dtype=np.int64).reshape(-1, 3) * BLOCK
        about = {"found_by": source, "seeds": int(len(points)), "seed_blocks": int(len(seeds)),
                 "blocks": len(order), "read": reads, "seconds": round(time.time() - start, 2)}
        log.info("%s: segment %d grown at %s from %d %s seeds: %d blocks of %d read, %.1f s", self.volume.name,
                 segment_id, "-".join(map(str, mag)), len(points), source, len(order), reads, about["seconds"])
        grown = _Grown(corners=corners, packed=[kept[b] for b in order], about=about)
        with self._lock:
            # One cell at a time is enough: a trace follows the search or load that grew it.
            self._grown = {key: grown}
            self.found_by[segment_id] = source
        return grown

    def read_labels(self, positions: np.ndarray, mag, *, mapped: bool = True) -> list[np.ndarray | None]:
        """Each block's labels (corners in ``mag``'s voxels), ``[z, y, x]`` arrays of the layer's
        type, read with the mapping applied (``mapped``; else the raw supervoxels); None for a
        block the store has no data for."""
        dtype = self.element_dtype()
        mag = [int(m) for m in mag]
        out: list[np.ndarray | None] = [None] * len(positions)
        size = BLOCK ** 3 * dtype.itemsize
        for start in range(0, len(positions), BLOCKS_PER_REQUEST):
            chunk = positions[start:start + BLOCKS_PER_REQUEST]
            body = [{"position": [int(c) * m for c, m in zip(corner, mag, strict=True)], "mag": mag,
                     "cubeSize": BLOCK, "fourBit": False,
                     **({"applyAgglomerate": self.volume.mapping} if self.volume.mapping and mapped else {})}
                    for corner in chunk]
            reply = self._request("POST", self._layer("data"), token_param="token",
                                  json_body=body, accept="application/octet-stream")
            # Blocks the store has no data for are named in MISSING-BUCKETS and,
            # depending on the server's version, left out of the reply or sent as zeros.
            present = list(range(len(chunk)))
            if len(reply.content) != len(chunk) * size:
                missing = set(_index_list(reply.headers.get("MISSING-BUCKETS")))
                present = [i for i in present if i not in missing]
            if len(reply.content) != len(present) * size:
                raise WebKnossosError(
                    f"{len(present)} blocks need {len(present) * size:,} bytes, the reply has {len(reply.content):,}")
            voxels = np.frombuffer(reply.content, dtype=dtype).reshape(-1, BLOCK, BLOCK, BLOCK)
            for slot, i in enumerate(present):
                # A copy: a view would hold the whole reply (64 blocks) for as long as one block is kept.
                out[start + i] = voxels[slot].copy()
        return out

    def read_blocks(self, positions: np.ndarray, mag, segment_id: int) -> np.ndarray:
        """Whether each voxel of each block (corners in ``mag``'s voxels) is the
        cell, ``[block, z, y, x]``, read with the mapping applied."""
        out = np.zeros((len(positions), BLOCK, BLOCK, BLOCK), dtype=bool)
        for i, labels in enumerate(self.read_labels(positions, mag)):
            if labels is not None:
                out[i] = labels == segment_id
        return out

    def near_blocks(self, segment_id: int, reach_um: float) -> int:
        """How many blocks :meth:`segment_near` would read (one segment-index request, under a second)."""
        from sbfsem.analysis.segment_near import near_blocks

        mag = self.box_mag()
        if self.has_segment_index() is False:
            with self._lock:
                held = self._grown.get((int(segment_id), mag))
            if held is None:
                # Counting would mean growing the cell (reading every block of it): not for a price.
                raise WebKnossosError("the dataset has no segment index: its blocks are counted only by reading them")
            corners = held.corners
        else:
            corners = self.segment_blocks(segment_id, mag)
        voxel_um = [float(s) * float(m) / 1000.0 for s, m in zip(self.scale_nm(), mag, strict=True)]
        return near_blocks(corners // BLOCK, voxel_um, float(reach_um))

    def segment_near(self, segment_id: int, reach_um: float, *, report=None):
        """Every segment within ``reach_um`` of ``segment_id`` in 3-D, read from the segmentation
        around it at :meth:`box_mag` (:func:`sbfsem.analysis.segment_near.segment_near`)."""
        from sbfsem.analysis.segment_near import segment_near

        mag = self.box_mag()
        corners = self.segment_blocks(segment_id, mag, report=report)
        if not len(corners):
            raise WebKnossosError(f"segment {segment_id} is {self._not_found()}", status=404)
        voxel_um = [float(s) * float(m) / 1000.0 for s, m in zip(self.scale_nm(), mag, strict=True)]
        try:
            table, about = segment_near(
                int(segment_id), corners // BLOCK, lambda blocks: self.read_labels(blocks * BLOCK, mag), voxel_um,
                float(reach_um), report=report, check_stop=progress.check_stop)
        except ValueError as exc:
            raise WebKnossosError(str(exc)) from None
        return table, {**about, "mag": list(mag), "found_by": self.found_by.get(int(segment_id), FOUND_BY_INDEX)}

    def trace(self, segment_id: int, *, mag=None, report=None) -> OutlineSet:
        """The cell's section outlines (:func:`sbfsem.sources.outlines.trace`), its
        blocks read one row (32 slices) at a time."""
        mag = tuple(int(m) for m in (mag or self.trace_mag()))
        grown = None
        if self.has_segment_index() is False:
            grown = self.grow_blocks(segment_id, mag, report=report)
            corners = grown.corners
        else:
            corners = self.segment_blocks(segment_id, mag)
        if not len(corners):
            raise WebKnossosError(f"segment {segment_id} is {self._not_found()}", status=404)
        rows = sorted({int(z) for z in corners[:, 2]})
        found = [0]

        def slabs():
            for z in rows:
                # A load the page stopped ends here, between rows (a load job, 2.102.0).
                progress.check_stop()
                here = np.flatnonzero(corners[:, 2] == z)
                positions = corners[here]
                # Grown blocks were read while growing: their masks are kept, not read again.
                masks = grown.masks(here) if grown is not None else self.read_blocks(positions, mag, segment_id)
                found[0] += int(masks.sum())
                yield positions, masks

        outlines = trace(slabs(), mag, self.scale_nm(), total=len(corners), report=report)
        if not found[0]:
            raise WebKnossosError(
                f"segment {segment_id}: no voxel of it in its {len(corners)} blocks at "
                f"{'-'.join(map(str, mag))} (is the mapping applied at that resolution? "
                "set a finer trace_mag)")
        return outlines

    # -- a cell ------------------------------------------------------------
    # -- the whole segmentation (Advanced Find's Mostly complete cells) ------
    def agglomerates_for(self, segment_ids: np.ndarray, *, report=None) -> np.ndarray:
        """Each supervoxel's agglomerate under the volume's mapping (``POST agglomerates/{mapping}/
        agglomeratesForSegments``, protobuf ``ListOfLong`` both ways), :data:`AGGLOMERATES_PER_REQUEST`
        at a time (a million answered in 19.5 s, 2026-12-21); the IDs themselves with no mapping."""
        ids = np.asarray(segment_ids, dtype=np.uint64).ravel()
        if not self.volume.mapping:
            return ids.astype(np.int64)
        out = np.zeros(len(ids), dtype=np.int64)
        url = self._layer(f"agglomerates/{self.volume.mapping}/agglomeratesForSegments")
        for start in range(0, len(ids), AGGLOMERATES_PER_REQUEST):
            progress.check_stop()
            chunk = ids[start:start + AGGLOMERATES_PER_REQUEST]
            params = {"token": self.volume.token} if self.volume.token else {}
            try:
                reply = self._http.post(url, params=params, content=encode_longs(chunk),
                                        headers={"Content-Type": "application/x-protobuf",
                                                 "Accept": "application/x-protobuf"},
                                        timeout=max(TIMEOUT_S, 600.0))
            except httpx.HTTPError as exc:
                raise WebKnossosError(f"POST {url}: {type(exc).__name__}") from None
            if reply.status_code >= 400:
                raise WebKnossosError(f"POST {url}: {reply.status_code} {redact(reply.text[:300].strip())}".rstrip(),
                                      status=reply.status_code)
            got = decode_longs(reply.content)
            if len(got) != len(chunk):
                raise WebKnossosError(f"the mapping answered {len(got):,} agglomerates for {len(chunk):,} segments")
            out[start:start + len(chunk)] = got
            if report is not None:
                report("mapping the segments to cells", min(start + len(chunk), len(ids)), len(ids))
        return out

    def survey(self, *, report=None) -> tuple[Any, dict[str, Any]]:
        """Every large agglomerate of the dataset measured from one read of its coarsest affordable
        resolution (:mod:`sbfsem.analysis.segment_survey`): ``(table, about)``, the table with its
        whole-cell score (``Whole``)."""
        from ..analysis import segment_survey as ss

        started = time.time()
        box = self.layer_box()
        if box is None:
            raise WebKnossosError("the segmentation layer has no bounding box to survey")
        mag = ss.survey_mag(self.layer_mags(), box)
        # Raw supervoxels: at 32-32-4 and coarser webKnossos leaves the mapping unapplied whatever is asked.
        def read(corners: np.ndarray) -> list[np.ndarray | None]:
            progress.check_stop()
            return self.read_labels(corners, mag, mapped=False)

        volume, origin, box_vox = ss.read_volume(read, box, mag, self.element_dtype(), report=report)
        read_s = time.time() - started
        ids, counts = ss.count_ids(volume)
        agg = self.agglomerates_for(ids, report=report)
        map_s = time.time() - started - read_s
        voxel_um = [float(v) * float(m) / 1000.0 for v, m in zip(self.scale_nm(), mag, strict=True)]
        table = ss.survey(volume, box_vox, ids, counts, agg, voxel_um, origin=origin, section_step=int(mag[2]),
                          report=report)
        del volume
        table["Whole"] = ss.whole_score(table)
        about = {"mag": list(mag), "voxel_nm": [round(v * 1000.0, 3) for v in voxel_um], "mapping": self.volume.mapping,
                 "voxels": int(np.prod(box_vox[1] - box_vox[0])), "segments": int(len(ids)),
                 "rows": int(len(table)), "soma": int((table["HasSoma"] & table["OneBody"]).sum()),
                 "read_s": round(read_s, 1), "map_s": round(map_s, 1), "seconds": round(time.time() - started, 1),
                 "version": ss.SURVEY_VERSION}
        log.info("%s: surveyed at %s, %s segments, %d listed, %.0f s", self.volume.name, "-".join(map(str, mag)),
                 f"{len(ids):,}", len(table), about["seconds"])
        return table, about

    def full_mesh_stl(self, segment_id: int, *, lod: int = 0) -> bytes:
        """The cell's whole surface from the mesh file, as webKnossos writes it (binary STL)."""
        v = self.volume
        body: dict[str, Any] = {"segmentId": int(segment_id), "lod": int(lod)}
        if v.mesh_file:
            body["meshFileName"] = v.mesh_file
        if v.mapping:
            body["mappingName"] = v.mapping
            body["mappingType"] = "HDF5"  # an agglomerate file, not a JSON mapping
        reply = self._request("POST", self._layer("meshes/fullMesh.stl"), token_param="token",
                              json_body=body, accept="application/octet-stream")
        return reply.content

    def mesh(self, segment_id: int, *, lod: int = 0) -> Mesh:
        """The cell's surface in microns, in the dataset's frame (voxel times voxel size).

        webKnossos writes the STL in the dataset's unit (nanometers here); the
        vertices are divided by 1,000 once, at this boundary.
        """
        data = self.full_mesh_stl(segment_id, lod=lod)
        vertices_nm, faces = parse_stl(data)
        mesh = Mesh(vertices_nm / 1e3, faces)
        mesh.meta.update({
            "technique": "source",
            "source": "webknossos",
            "dataset": self.volume.dataset,
            "mapping": self.volume.mapping,
            "mesh_file": self.volume.mesh_file,
            "lod": int(lod),
        })
        return mesh

    def layer_box(self) -> dict[str, float] | None:
        """The segmentation layer's box in its finest voxels, ``x0`` … ``z1`` (ends exclusive), or None."""
        box = self._layer_document().get("boundingBox") or {}
        try:
            x, y, z = (float(v) for v in box["topLeft"])
            return {"x0": x, "y0": y, "z0": z, "x1": x + float(box["width"]), "y1": y + float(box["height"]),
                    "z1": z + float(box["depth"])}
        except (KeyError, TypeError, ValueError):
            return None

    def box_mag(self) -> tuple[int, int, int]:
        """The resolution segment boxes are asked at: the finest whose voxel is at least
        :data:`BOX_MIN_NM` across (a box good to that), else the coarsest."""
        return choose_trace_mag(self.layer_mags(), self.scale_nm(), min_nm=BOX_MIN_NM)

    def segment_boxes(self, segment_ids: list[int]) -> dict[int, tuple[float, ...] | None]:
        """Each segment's bounding box under the mapping, ``(x0, y0, z0, x1, y1, z1)`` in the finest
        voxels (ends exclusive), None for one the segmentation does not have (an empty box);
        asked :data:`BOXES_PER_REQUEST` at a time (1,000 in one request timed out at 120 s)."""
        if self.has_segment_index() is False:
            # webKnossos computes a box from the segment index (segmentStatistics/boundingBox).
            raise WebKnossosError("the dataset has no segment index, so webKnossos cannot say where a cell lies "
                                  "until it is loaded here", status=409)
        mag = self.box_mag()
        out: dict[int, tuple[float, ...] | None] = {}
        ids = [int(i) for i in segment_ids]
        for start in range(0, len(ids), BOXES_PER_REQUEST):
            chunk = ids[start:start + BOXES_PER_REQUEST]
            progress.check_stop()
            answer = self.segment_statistic("boundingBox", chunk, mag=mag)
            if not isinstance(answer, list) or len(answer) != len(chunk):
                raise WebKnossosError("the bounding box answer is not one box per segment")
            for sid, box in zip(chunk, answer, strict=True):
                try:
                    x, y, z = (float(v) for v in box["topLeft"])
                    w, h, d = float(box["width"]), float(box["height"]), float(box["depth"])
                except (KeyError, TypeError, ValueError):
                    out[sid] = None
                    continue
                out[sid] = None if min(w, h, d) <= 0 else (
                    x * mag[0], y * mag[1], z * mag[2], (x + w) * mag[0], (y + h) * mag[1], (z + d) * mag[2])
        return out

    def segment_statistic(self, kind: str, segment_ids: list[int], *, mag=(1, 1, 1)) -> Any:
        """``segmentStatistics/<kind>`` (``volume``, ``boundingBox``, ``surfaceArea``,
        ``centerOfMass``) of the segments under the volume's mapping."""
        body: dict[str, Any] = {"mag": [int(m) for m in mag], "segmentIds": [int(s) for s in segment_ids]}
        if self.volume.mapping:
            body["mappingName"] = self.volume.mapping
        reply = self._request("POST", self._layer(f"segmentStatistics/{kind}"), token_param="token",
                              json_body=body)
        return reply.json()


_clients: dict[str, WebKnossosClient] = {}
_clients_lock = threading.Lock()


def client_for(volume: ExternalVolume) -> WebKnossosClient:
    """The one client a volume's requests share (its dataset is read once)."""
    with _clients_lock:
        held = _clients.get(volume.name)
        if held is None or held.volume is not volume:
            held = _clients[volume.name] = WebKnossosClient(volume)
        return held


def close_clients() -> None:
    with _clients_lock:
        for client in _clients.values():
            client.close()
        _clients.clear()


def choose_trace_mag(mags, voxel_nm, *, wanted=None, min_nm: float = TRACE_MIN_NM) -> tuple[int, int, int]:
    """The resolution to trace at: ``wanted`` when the layer has it, else the
    finest whose voxel is at least ``min_nm`` across in x and y, else the coarsest."""
    mags = [tuple(int(v) for v in m) for m in mags]
    if wanted is not None:
        wanted = tuple(int(v) for v in wanted)
        if mags and wanted not in mags:
            raise WebKnossosError(
                f"trace_mag {'-'.join(map(str, wanted))} is not one of the layer's resolutions "
                f"({', '.join('-'.join(map(str, m)) for m in mags)})")
        return wanted[0], wanted[1], wanted[2]
    if not mags:
        raise WebKnossosError("the segmentation layer lists no resolutions")
    ordered = sorted(mags, key=lambda m: (m[0] * m[1] * m[2], m))
    for m in ordered:
        if min(m[0] * voxel_nm[0], m[1] * voxel_nm[1]) >= min_nm:
            return m[0], m[1], m[2]
    last = ordered[-1]
    return last[0], last[1], last[2]


def _index_list(header: str | None) -> list[int]:
    """A ``MISSING-BUCKETS`` header (``[0, 3]``) as a list of indices."""
    if not header:
        return []
    try:
        return [int(v) for v in json.loads(header)]
    except (ValueError, TypeError):
        return []


def outlines_path(cache_dir, volume: ExternalVolume, segment_id: int, mag) -> Path:
    """Where a cell's traced outlines are kept: under what they were traced from."""
    what = "|".join(str(v) for v in (volume.kind, volume.url, volume.dataset, volume.layer,
                                     volume.mapping or "", "-".join(map(str, mag)), TRACE_VERSION))
    folder = f"{volume.kind}-{hashlib.sha1(what.encode('utf-8')).hexdigest()[:16]}"
    return Path(cache_dir) / folder / f"{int(segment_id)}.npz"


def is_traced(volume: ExternalVolume, segment_id: int, *, cache_dir,
              client: WebKnossosClient | None = None) -> bool:
    """Whether the cell's outlines are kept under ``cache_dir``, so that
    :func:`load_cell` reads nothing of the cell from the source.  The traced
    resolution is asked of the source once per client (its dataset document)."""
    client = client or client_for(volume)
    return outlines_path(cache_dir, volume, int(segment_id), client.trace_mag()).is_file()


def load_cell(volume: ExternalVolume, segment_id: int, *, client: WebKnossosClient | None = None,
              cache_dir=None, refresh: bool = False, report=None):
    """A :class:`~sbfsem.core.structure.Neuron` for one segment (or agglomerate):
    its section outlines, traced once and kept under ``cache_dir`` (when given)
    until ``refresh``."""
    segment_id = int(segment_id)
    if segment_id <= 0:
        raise ValueError(f"{segment_id} is not a segment ID")
    client = client or client_for(volume)
    mag = client.trace_mag()
    path = outlines_path(cache_dir, volume, segment_id, mag) if cache_dir else None
    outlines = None if (path is None or refresh) else OutlineSet.load(path)
    if outlines is None:
        outlines = client.trace(segment_id, mag=mag, report=report)
        if path is not None:
            try:
                outlines.save(path)
            except OSError as exc:
                log.warning("could not keep the outlines of %s %s: %s", volume.name, segment_id, exc)
    label = f"Agglomerate {segment_id}" if volume.mapping else f"Segment {segment_id}"
    notes = (f"Traced from {volume.kind} dataset {volume.dataset}, layer {volume.layer}"
             f"{', mapping ' + volume.mapping if volume.mapping else ''}, at "
             f"{'-'.join(map(str, outlines.mag))}")
    neuron = outlines.to_neuron(segment_id, volume, label=label, notes=notes)
    neuron.analysis["traced_from"] = {"kind": volume.kind, "mag": list(outlines.mag),
                                      "found_by": client.found_by.get(segment_id, "kept outlines"),
                                      "outlines": len(outlines), "links": int(len(outlines.links)),
                                      "volume_um3": outlines.volume_um3()}
    return neuron

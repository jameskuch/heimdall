"""Read cells from a webKnossos dataset (webknossos.org or a server of its own).

A webKnossos cell is a segment of the dataset's segmentation layer, or an
agglomerate of segments under a mapping (the dataset's ``agglomerate_view_*``).
Its surface is read from the dataset's precomputed mesh file through the
datastore's ``meshes/fullMesh.stl``; a segment has no annotations in Viking's
sense (discs, outlines, links), so a cell loaded from here has a surface and
no annotation table.

Raw HTTP to routes pinned by API version, not webKnossos's Python client: the
client is AGPL-3.0, and this project is MIT.  The routes and what they answer
are in ``docs/context/data-sources-plan-2026-12-15.md`` §1.2.

The dataset's sharing token is the credential: read-only, one dataset, and
revocable from the dataset's settings.  It travels in the query string
(``sharingToken`` to webKnossos, ``token`` to its datastore), so this module
never lets a URL that carries it reach a log or an error message.
"""

from __future__ import annotations

import logging
import re
import struct
import threading
from dataclasses import dataclass
from typing import Any

import httpx
import numpy as np

from ..core.external import UNIT_NM, ExternalVolume
from ..geometry.mesh import Mesh

__all__ = [
    "WebKnossosClient",
    "WebKnossosError",
    "client_for",
    "parse_stl",
    "scale_from_dataset",
]

log = logging.getLogger(__name__)

#: Seconds a request may take; a whole cell's mesh can be tens of megabytes.
TIMEOUT_S = 120.0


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

    # -- a cell ------------------------------------------------------------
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


def load_cell(volume: ExternalVolume, segment_id: int, *, client: WebKnossosClient | None = None):
    """A :class:`~sbfsem.core.structure.Neuron` for one segment (or agglomerate):
    its ID, the volume and its voxel size, and no annotations.

    The dataset is read first (its voxel size, and whether the sharing token
    opens it), so a load that cannot be drawn fails here rather than at the
    surface.  Whether the segment exists is learned when its surface is asked for.
    """
    from ..core.structure import Neuron

    segment_id = int(segment_id)
    if segment_id <= 0:
        raise ValueError(f"{segment_id} is not a segment ID")
    client = client or client_for(volume)
    scale = client.scale_nm()
    label = f"Agglomerate {segment_id}" if volume.mapping else f"Segment {segment_id}"
    return Neuron(
        segment_id,
        volume,
        viking={"ID": segment_id, "TypeID": 1, "Label": label, "Notes": ""},
        volume_scale=scale,
    )

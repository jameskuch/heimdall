"""HTTP surface over :class:`sbfsem.service.facade.SbfsemService`.

Every route is a thin adapter: it parses parameters, calls one service method and
returns the DTO.  No analysis or geometry logic lives here, which is what keeps
the backend usable without the web layer (and would let a different frontend
attach to the same facade).
"""

from __future__ import annotations

import base64
import binascii
import email.message
import hashlib
import json
import logging
import math
import re
import tempfile
import uuid
from collections.abc import Callable
from datetime import UTC, datetime
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Any, Literal, cast

from fastapi import Body, Depends, HTTPException, Query, Request, UploadFile
from fastapi import Path as PathParam
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, BeforeValidator, Field, TypeAdapter
from pydantic_core import PydanticSerializationError
from starlette.concurrency import run_in_threadpool

from sbfsem.analysis.correction_checks import DEFAULT_RATIO as PULL_DEFAULT_RATIO
from sbfsem.analysis.correction_checks import MAX_RATIO as PULL_MAX_RATIO
from sbfsem.analysis.correction_checks import MIN_RATIO as PULL_MIN_RATIO
from sbfsem.core.external import external_volumes
from sbfsem.core.volumes import validate_source
from sbfsem.io.corrections import correction_mode
from sbfsem.io.odata import ODataError
from sbfsem.service.dto import (
    AnalysisResultDTO,
    AnnotationWireDTO,
    AnnotatorsDTO,
    BranchesDTO,
    CellPartsDTO,
    ClosedCurveDTO,
    CompositionCompareDTO,
    CompositionDTO,
    ConnectivityDTO,
    CorrectionLogDTO,
    CorrectionPullsDTO,
    CouplingDTO,
    DamagedSectionsDTO,
    DendriteDiameterDTO,
    DensityDTO,
    DeviationMapDTO,
    EdgeDTO,
    FreshnessDTO,
    GroupComparisonDTO,
    HullDTO,
    IERatioDTO,
    LabelListDTO,
    LinkedNeuronsDTO,
    LocationDTO,
    MeshDiffDTO,
    MeshDTO,
    MorphometricsDTO,
    MotifsDTO,
    NetworkDTO,
    NetworkNumbersDTO,
    NeuronDetailDTO,
    NeuronSummaryDTO,
    NodeDTO,
    ReciprocalDTO,
    RegistrationQualityDTO,
    ResolvedSpecDTO,
    SearchResultDTO,
    ShiftSummaryDTO,
    SkeletonCheckDTO,
    SkeletonDTO,
    StratificationDTO,
    SynapseDistancesDTO,
    SynapsePointDTO,
    TypeCellDTO,
    TypeConnectionDTO,
    TypeConnectivityDTO,
    TypeTablesDTO,
    VolumeExtentDTO,
    VolumeFactsDTO,
    VolumeInfoDTO,
)
from sbfsem.service.estimate import FINEST_UM as ESTIMATE_FINEST_UM
from sbfsem.service.facade import (
    MeshBuffers,
    NeuronNotLoadedError,
    ResultBuffers,
    SbfsemService,
    curve_averaging,
    outline_rule,
    requested_copy,
)
from sbfsem.util.memory import trim_memory

from .. import mesh_binary
from ..json_response import EncodedJSON, SafeJSONResponse, SafeJSONRouter, json_float_parts
from ..library import validate_library_doc
from ..saves import MAX_CELL_ID, CellRenderStore, LibraryStore, QuotaError, SaveError, SaveStore
from ..sources import readable as readable_external

log = logging.getLogger(__name__)

#: How an IPL depth is measured (``sbfsem.analysis.boundary.IPL_METHODS``).
IplMethod = Literal["column", "normal"]
#: How a flattened view lays a volume's IPL flat (2.124.0): the volume's own way, or one named.
IplFlattenBy = Literal["volume", "warp", "tilt"]
#: Which grid moves a flattened view's Z (the volume-alignment plan's stage 3): the volume's
#: (``volume``, or the page's token for it, ``g`` and eight hex digits), or ``none``.  The
#: render schema's ``ipl_grid`` (``server_extra``).
IPL_GRID_PATTERN = "^(volume|none|g[0-9a-f]{8})$"


def _require_volume(request: Request, source: str) -> None:
    """403 unless a signed-in Viking user may open ``source``.

    The one place the refusal is made, shared by the router's guard (which
    reads the source off the path, the query string or a body that names it)
    and by the routes whose body can *omit* it or carry several (``POST
    /neurons`` defaults to Inferior Monkey; the freshness batch names one per
    cell): a guard that reads only what a request says cannot see what the
    route will assume.  For Viking's volumes, inert unless a Viking session is
    driving the request.  A volume from outside Viking (``sbfsem_web.sources``)
    is checked always, and answered 404 to anyone who may not open it, as if it
    were not there.
    """
    external = readable_external(request, source)
    if external is not None:
        if not external:
            raise HTTPException(status_code=404, detail=f"Unknown volume source: {source!r}")
        return
    session = getattr(request.state, "viking_session", None)
    if session is None or not request.app.state.viking.config.gate_volumes:
        return
    try:
        volume = validate_source(source)
    except (ValueError, TypeError):
        return  # Not a volume we know; the route's own 404 is the right answer.
    if not session.may_read(volume):
        raise HTTPException(
            status_code=403,
            detail=(
                f"Your Viking account has no access to {volume}. "
                "Ask the Viking administrators to share this volume with you."
            ),
        )


#: The methods whose body FastAPI reads for a route that declares one.
_BODY_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})


def _reads_body_as_json(request: Request) -> bool:
    """Whether FastAPI will take this request's body for JSON.

    Decided as FastAPI decides it (``fastapi.routing.get_request_handler``),
    because a guard that reads a body differently from the route behind it
    sees nothing in the one the route reads: the media type is compared
    case-insensitively after whitespace is stripped, any ``+json`` subtype is
    JSON (``application/vnd.api+json``), and a body with no Content-Type at all
    is JSON to the FastAPI versions that allow it (the current one refuses it;
    reading it here costs nothing, since the route then answers 422).  The
    guard once tested ``startswith("application/json")``, which missed every
    one of those spellings (2026-10-16).
    """
    value = request.headers.get("content-type")
    if not value:
        return True
    message = email.message.Message()
    message["content-type"] = value
    if message.get_content_maintype() != "application":
        return False
    subtype = message.get_content_subtype()
    return subtype == "json" or subtype.endswith("+json")


async def _volumes_named(request: Request) -> list[str]:
    """Every volume a request names, in every place it can: the path, each
    ``source`` of the query string, and the ``source`` of a JSON body.

    All of them, not the first found: a request can carry a granted volume in
    one place and another in a second, and the route reads whichever the guard
    did not (``?source=RC1`` beside a body that names Inferior Monkey).
    """
    named: list[str] = []
    in_path = request.path_params.get("source")
    if in_path is not None:
        named.append(str(in_path))
    named.extend(request.query_params.getlist("source"))
    if request.method in _BODY_METHODS and _reads_body_as_json(request):
        # Starlette caches the parsed body, so reading it here does not stop the
        # endpoint from reading it again (FastAPI has read it already, for a
        # route that declares one).
        try:
            body = await request.json()
        except (ValueError, UnicodeDecodeError):    # empty, or not JSON after all: it names nothing
            body = None
        if isinstance(body, dict) and body.get("source") is not None:
            named.append(str(body["source"]))
    return named


async def _volume_access_guard(request: Request) -> None:
    """Refuse any request naming a volume the signed-in user may not open.

    One router-wide dependency rather than a check in each of the forty-odd
    routes that take a ``source``: a route added later is covered the day it
    is written, and there is no per-route line to forget.  It looks in all
    three places a source can arrive -- the path, the query string, and the
    body of any request FastAPI reads as JSON -- and in *every* one of them
    (:func:`_volumes_named`): missing one is the whole game.

    It can read only what the request says, and only as well as it parses.  A
    body that leaves the source out (``POST /neurons`` then loads Inferior
    Monkey), that names several (``POST /neurons/freshness``) or that is
    parsed by the route only (``POST /neurons/import``), and a body whose
    volume matters enough not to hang on this guard's reading
    (``POST /connectivity/query``), is checked by its route with
    :func:`_require_volume`; ``tests/unit/test_viking.py`` lists every route
    that takes a body and tries each with the spellings of JSON, a second
    source in the query string and a list of cells, so a new one has to be
    put on a side, and passes for the way it is spelled.

    For Viking's volumes, inert unless a Viking session is driving the request:
    with the built-in login, or with no login at all, every one stays as open as
    it was.  When the service has volumes from outside Viking, every request is
    read, whoever sends it: those are closed to all but their readers.
    """
    session = getattr(request.state, "viking_session", None)
    viking_gate = session is not None and request.app.state.viking.config.gate_volumes
    if not viking_gate and not external_volumes():
        return
    for named in await _volumes_named(request):
        _require_volume(request, named)


async def _cell_copy(request: Request):
    """Answer the request from the copy of the cell the page loaded.

    The service holds one copy of a cell per setting in use (correction mode,
    current section transforms or not), because settings are per tab.  The
    page names its copy as ``?copy=`` (a summary's ``copy_tag``) on every
    request for the cell; without it, the copy loaded most recently answers.
    Async, so the choice is made in the request's own context, which the
    route then runs in.
    """
    with requested_copy(request.query_params.get("copy")):
        yield


router = SafeJSONRouter(prefix="/api",
                        dependencies=[Depends(_volume_access_guard), Depends(_cell_copy)])

#: FastAPI marker, hoisted so it is not constructed in an argument default.
_BODY = Body(...)

#: A structure ID in a path that names a file (an attached render): Viking
#: numbers them as 32-bit database keys, so anything else is not a cell.
CellId = Annotated[int, PathParam(gt=0, le=MAX_CELL_ID)]

EXPORT_MEDIA_TYPES = {
    "swc": "text/plain",
    "json": "application/json",
    "dae": "model/vnd.collada+xml",
    "stl": "model/stl",
    "obj": "text/plain",
    "glb": "model/gltf-binary",
    "ply": "application/octet-stream",
}


def service(request: Request) -> SbfsemService:
    return request.app.state.service


def _source(value: str) -> str:
    try:
        return validate_source(value)
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


def _neuron_or_404(svc: SbfsemService, neuron_id: int, source: str):
    try:
        return svc.neuron(neuron_id, source)
    except NeuronNotLoadedError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


# -- shared libraries: materials and gradients ------------------------------
def _library(request: Request, kind: str) -> LibraryStore:
    stores = getattr(request.app.state, "libraries", {})
    store = stores.get(kind)
    if store is None:
        raise HTTPException(status_code=404, detail=f"No such library: {kind!r}")
    return store


@router.get("/library/{kind}")
def library_list(request: Request, kind: str):
    """Every shared entry of a library (``materials`` or ``gradients``)."""
    return {"kind": kind, "entries": _library(request, kind).list()}


@router.put("/library/{kind}/{name}")
def library_put(request: Request, kind: str, name: str, body: dict = _BODY):
    """Create or replace a shared entry.  Visible to every user at once."""
    store = _library(request, kind)
    try:
        doc = validate_library_doc(kind, body)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    user = getattr(request.state, "user", None)
    doc["saved_by"] = user if isinstance(user, str) else None  # the request's user is a name or None
    doc["saved_at"] = datetime.now(UTC).isoformat(timespec="seconds")
    try:
        return store.set(name, doc)
    except SaveError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.delete("/library/{kind}/{name}")
def library_delete(request: Request, kind: str, name: str):
    store = _library(request, kind)
    try:
        return {"removed": store.delete(name)}
    except SaveError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# -- volumes ---------------------------------------------------------------
@router.get("/health")
def health(request: Request) -> dict:
    from sbfsem import __version__

    jobs = getattr(request.app.state, "mesh_jobs", None)
    return {"status": "ok", "version": __version__,
            "builds": jobs.load() if jobs is not None else None}


@lru_cache(maxsize=1)
def _meshlab_available() -> bool:
    from sbfsem.geometry import meshlab

    return meshlab.available()


@router.get("/build")
def build(request: Request) -> dict:
    """Identity of the running build, polled by the browser to spot a redeploy.

    Deliberately the cheapest route in the application: every open tab hits it
    on a timer, and it must never contend with a mesh build for the worker.
    """
    from sbfsem import __version__

    state = request.app.state
    return {
        "version": __version__,
        # Whether this server can honor the MeshLab remesh option (the
        # optional, GPL-3 pymeshlab): the app grays the control out when not.
        "meshlab": _meshlab_available(),
        "assets": getattr(state, "assets", ""),
        "instance": getattr(state, "instance_id", ""),
        "started_at": getattr(state, "started_at", 0.0),
    }


# -- saved documents -------------------------------------------------------
def _store(request: Request) -> SaveStore:
    return request.app.state.saves


def _save_guard(fn):
    """Turn store errors into the right status, never a 500."""
    try:
        return fn()
    except QuotaError as exc:
        # 507: the request was fine, there is no room for it.
        raise HTTPException(status_code=507, detail=str(exc)) from exc
    except SaveError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/saves")
def list_folders(request: Request):
    return _save_guard(lambda: [vars(e) for e in _store(request).list_folders()])


@router.post("/saves", status_code=201)
def create_folder(request: Request, body: dict = _BODY):
    name = str(body.get("name", ""))
    return _save_guard(lambda: vars(_store(request).create_folder(name)))


@router.get("/saves/{folder}")
def list_documents(request: Request, folder: str):
    return _save_guard(lambda: [vars(e) for e in _store(request).list_files(folder)])


@router.delete("/saves/{folder}", status_code=204)
def delete_folder(request: Request, folder: str):
    _save_guard(lambda: _store(request).delete_folder(folder))
    return Response(status_code=204)


@router.get("/saves/{folder}/{name}")
def read_document(request: Request, folder: str, name: str):
    return _save_guard(lambda: _store(request).read(folder, name))


@router.put("/saves/{folder}/{name}")
def write_document(request: Request, folder: str, name: str, body: dict = _BODY):
    return _save_guard(lambda: vars(_store(request).write(folder, name, body)))


@router.delete("/saves/{folder}/{name}", status_code=204)
def delete_document(request: Request, folder: str, name: str):
    _save_guard(lambda: _store(request).delete(folder, name))
    return Response(status_code=204)


@router.get("/volumes", response_model=list[VolumeInfoDTO])
def list_volumes(request: Request):
    """Volumes this caller may open.

    Unfiltered unless a Viking session is driving the request, in which case
    the identity server decides.  The bundled demo volume has no counterpart
    there and is always listed.
    """
    volumes = [v for v in _with_organizations(request, service(request).list_volumes())
               if readable_external(request, v.name) is not False]
    session = getattr(request.state, "viking_session", None)
    if session is not None and request.app.state.viking.config.gate_volumes:
        volumes = [v for v in volumes if v.kind != "viking" or session.may_read(v.name)]
    return [_with_right(request, v) for v in volumes]


def _with_right(request: Request, volume: VolumeInfoDTO) -> VolumeInfoDTO:
    """``volume`` with ``may_place`` this caller's: placing a volume, for their own view or for
    everyone, is a site admin's alone since 2.113.0 (:func:`.volume_settings.place_right`; a
    volume's Reviewers in Viking could from 2.92.0 to 2.112.x)."""
    from .volume_settings import place_right  # that module imports this one

    return volume.model_copy(update={"may_place": place_right(request) is not None})


def _with_organizations(request: Request, volumes: list[VolumeInfoDTO]) -> list[VolumeInfoDTO]:
    """Each volume's organization as Viking's volume tree names it, where a tree
    read here has listed the volume (``VikingAuth.organizations``); the volume
    table's ``lab`` stays as it is, and stays the organization elsewhere.  Asks
    for the anonymous tree in the background when it is due."""
    viking = request.app.state.viking
    viking.refresh_organizations_soon()
    names = viking.organization_names()
    return [v.model_copy(update={"organization": names[v.name], "organization_from": "viking"})
            if v.name in names else v for v in volumes]


@router.get("/viking/session")
def viking_session(request: Request):
    """Who the browser is signed in as, and what Viking says they may see.

    Always answers, so a caller needs no special case: with Viking sign-in off
    it reports ``enabled: false``.  The viewer does not call this today (the
    volume list it shows is ``GET /volumes``, already filtered, and the
    ``unsupported`` grants below are never shown in it); it is for a script or
    a person asking "who am I here, and what was I granted?" when a sign-in
    goes wrong.
    """
    viking = request.app.state.viking
    session = getattr(request.state, "viking_session", None)
    if session is None:
        return {
            "enabled": viking.enabled,
            "signed_in": False,
            "user": getattr(request.state, "user", None),
        }
    return {
        "enabled": True,
        "signed_in": True,
        "user": session.user,
        "user_id": session.user_id,
        "volumes": session.volumes,
        # Volumes Viking shared with this user that this tool cannot render.
        # Reported rather than dropped: "you have access to Wohl but SBFSEM-
        # tools does not support it" is a useful thing to be told.
        "unsupported": session.unsupported,
    }


@router.get("/volumes/{source}", response_model=VolumeInfoDTO)
def volume_info(request: Request, source: str):
    return _with_right(request, _with_organizations(
        request, [service(request).volume_info(_source(source))])[0])


@router.get("/volumes/{source}/facts", response_model=VolumeFactsDTO)
def volume_facts(request: Request, source: str):
    """What Viking says about a volume beyond ``GET /volumes/{source}``: the scale
    a load uses and where it came from, and the damaged sections its section
    correction's set lists.  For the Settings tab's Volumes card; the scale is
    cached on disk once read and the sets for ten minutes, so it is cheap after
    the first ask."""
    return service(request).volume_facts(_source(source))


@router.get("/volumes/{source}/extent", response_model=VolumeExtentDTO)
def volume_extent(request: Request, source: str):
    """The box every annotation of a Viking volume lies in, in its own µm, from
    Viking's stored coordinates (one aggregate query, asked every time): Settings →
    Volume alignment's Bounds.  404 for a volume Viking does not serve, such as a
    webKnossos one, or one with no annotations."""
    out = service(request).volume_extent(_source(source))
    if out is None:
        raise HTTPException(status_code=404, detail="No annotated extent for this volume")
    return out


@router.get("/volumes/{source}/boundary/{layer}/mesh", response_model=MeshDTO)
def boundary_mesh(request: Request, source: str, layer: str,
                  decimate: int = Query(2, ge=1, le=20),
                  ipl_flatten: bool = False, ipl_method: IplMethod = "column",
                  ipl_flatten_by: IplFlattenBy = "volume",
                  ipl_grid: str = Query("volume", pattern=IPL_GRID_PATTERN)):
    """The fitted INL or GCL surface, for context under or over a render;
    ``ipl_flatten`` lays it flat as the cells are drawn then (by ``ipl_flatten_by``, moved
    by the volume's grid unless ``ipl_grid`` is ``none``)."""
    try:
        return service(request).boundary_mesh(_source(source), layer, decimate=decimate,
                                              ipl_flatten=ipl_flatten, ipl_method=ipl_method,
                                              ipl_flatten_by=ipl_flatten_by, ipl_grid=ipl_grid)
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/volumes/{source}/ipl-thickness")
def ipl_thickness(request: Request, source: str,
                  grid: int = Query(60, ge=10, le=200),
                  near_um: float = Query(25.0, gt=0, le=500)):
    """How thick the volume's IPL is, measured along the INL and GCL surfaces'
    normals and along Z: on a ``grid`` x ``grid`` lattice of columns over the
    two fits' overlap, counting only columns with a marker of each layer within
    ``near_um`` in XY.  The median, 5th and 95th percentiles and range of each
    (µm), their ratio, where it is thinnest and thickest, each layer's tilt and
    the angle between their normals (degrees), and the thickness map.  400 for a
    volume with no boundary markers (Cped, RPC1, RPC2)."""
    try:
        return service(request).ipl_thickness(_source(source), grid=grid, near_um=near_um)
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/volumes/{source}/flatten-frame")
def flatten_frame(request: Request, source: str,
                  by: str = Query("volume", pattern="^(volume|warp|tilt)$")):
    """Where the volume's IPL lies laid flat ``by`` a way (its own: ``volume``): the X and
    Y its boundary markers span in that frame, whole µm outward, the flat sheets' Z (the
    INL at 0, the GCL at ``gcl_z_um``) and, under tilt, the angle.  Settings → Volume
    alignment spreads a new grid's lattice over it.  400 for a volume with no boundary
    markers."""
    svc = service(request)
    src = _source(source)
    try:
        return svc.flatten_frame(src, svc.flatten_way(src, by))
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/volumes/{source}/vessels/mesh", response_model=MeshDTO)
def vessel_mesh(request: Request, source: str,
                ipl_flatten: bool = False, ipl_method: IplMethod = "column",
                ipl_flatten_by: IplFlattenBy = "volume",
                ipl_grid: str = Query("volume", pattern=IPL_GRID_PATTERN)):
    """Every blood vessel in the volume, as one mesh; ``ipl_flatten`` laid flat on
    the IPL, as the cells are drawn then."""
    try:
        return service(request).vessel_mesh(_source(source), ipl_flatten=ipl_flatten,
                                            ipl_method=ipl_method, ipl_flatten_by=ipl_flatten_by,
                                            ipl_grid=ipl_grid)
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/volumes/{source}/search", response_model=list[SearchResultDTO])
def search(request: Request, source: str, label: str = Query(min_length=1),
           exact: bool = False):
    try:
        return service(request).search(_source(source), label, exact=exact)
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/volumes/{source}/labels", response_model=LabelListDTO)
def labels(request: Request, source: str, full: bool = False):
    """Every label in the volume, each with how many structures carry it: what
    Find lists when nothing is typed (2.118.0).  Kept on the server after the first
    read, and brought up to date by the structures Viking changed since; ``full``
    reads it whole again (Find's *Read all again*)."""
    try:
        return service(request).labels(_source(source), full=full)
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/volumes/{source}/resolve-structures", response_model=ResolvedSpecDTO)
def resolve_structures(request: Request, source: str, body: dict = _BODY):
    """Parse a structure specification and resolve its label terms to IDs.

    The grammar is the Viking Data Export portal's: IDs, inclusive ranges,
    and label terms, separated by newline, comma, or semicolon.  A posted
    ``.txt`` file's content goes in ``text`` unchanged.  Per-term failures are
    reported in the result rather than failing the request; only being unable
    to parse the body at all is an error.
    """
    text = body.get("text", "")
    if not isinstance(text, str):
        raise HTTPException(status_code=422, detail="'text' must be a string")
    return service(request).resolve_structure_spec(_source(source), text)


# -- neurons ---------------------------------------------------------------
@router.get("/neurons", response_model=list[NeuronSummaryDTO])
def loaded_neurons(request: Request):
    """Every cell loaded on this server, by anyone.  The one listing that
    names no volume, so the router's guard lets it through: a Viking user is
    shown only the cells of volumes they may open."""
    summaries = service(request).loaded_neurons()
    session = getattr(request.state, "viking_session", None)
    if session is None or not request.app.state.viking.config.gate_volumes:
        return summaries
    return [s for s in summaries if session.may_read(s.source)]


@router.get("/correction-log", response_model=CorrectionLogDTO)
def correction_log(request: Request,
                   ratio: float = Query(PULL_DEFAULT_RATIO, ge=PULL_MIN_RATIO, le=PULL_MAX_RATIO,
                                        description="How many times wider the linked annotation "
                                                    "must be")):
    """The annotations Viking's section correction pulled toward a much wider
    linked one, and the traced outlines it moved off the outlines linked to
    them, in every cell loaded on this server under the curve fit
    (``curvefit``, ``all``); see :mod:`sbfsem.analysis.correction_checks`.
    Viking's service no longer runs the fit (2026-10-27), so only a cell read
    from a file saved before then is checked; every other cell's ``note`` says so.
    Names no volume, so the router's guard lets it through: as ``GET
    /neurons``, a Viking user is shown only the volumes they may open.

    ``ratio`` sets this log's test only; the corrections service does not take
    one yet (``ratio_sent_to_viking``).
    """
    cells = service(request).correction_log(ratio)
    session = getattr(request.state, "viking_session", None)
    if session is not None and request.app.state.viking.config.gate_volumes:
        cells = [c for c in cells if session.may_read(c.source)]
    return CorrectionLogDTO(ratio=ratio, default_ratio=PULL_DEFAULT_RATIO, min_ratio=PULL_MIN_RATIO,
                            max_ratio=PULL_MAX_RATIO, ratio_sent_to_viking=False,
                            outline_rule=outline_rule(), cells=cells)


def _null_is_false(value):
    """The body's flags read ``null`` as false, as ``bool(None)`` always did."""
    return False if value is None else value


_Flag = Annotated[bool, BeforeValidator(_null_is_false)]


class LoadNeuronBody(BaseModel):
    """``POST /neurons``: which cell to load, and how.

    A typed body, so a flag sent as a string (``"false"``) is read as the
    boolean it spells and not as a non-empty string, which ``bool()`` made true.
    """

    id: int
    #: Omitted means Inferior Monkey, as it always did: the router's guard
    #: cannot see a default, so the route checks the volume itself.  ``null``
    #: is no volume at all, a 404 as before.
    source: str | None = "i"
    include_synapses: _Flag = True
    transform: str | None = "Standard"
    refresh: _Flag = False
    #: A mode (off, neighbor) or, as before, true/false (true = neighbor);
    #: the retired curvefit and all are read as neighbor; absent = the
    #: server's default.
    section_corrections: Any = None
    live_registration: bool | None = None
    check_fresh: _Flag = True
    #: A person's own moves of the cell's annotations, by the setting they were
    #: made under (a copy tag, ``"neighbor.1"``; a retired mode's, such as
    #: ``"curvefit.1"``, counts as that setting's): ``[{"id", "dx_um", "dy_um",
    #: "dz"}]`` each (``sbfsem.core.moves``).  The set of the setting loaded is
    #: applied after the correction; none is written to Viking.
    manual_moves: dict[str, list[dict[str, Any]]] | None = None


#: What the job gate holds for a cell's first read from a source outside Viking (MB):
#: the largest cell of the first webKnossos volume, c5163688 (11,348 blocks, its
#: widest sections contoured as one image each), peaked at 1.1 GB on the Mac.
LOAD_JOB_MB = 1200.0


def _load_job(request: Request, svc, neuron_id: int, source: str, refresh: bool) -> JSONResponse:
    """A cell read from its source for the first time, as a job (202): the page
    follows it (``GET /api/mesh-jobs/{id}``, the stage "reading and tracing blocks"
    with blocks done and in all) and asks for the cell again once it is done, which
    the held copy answers at once.  Loads of one cell at once share the job; a
    refresh is a job of its own."""
    def run() -> dict:
        svc.load_neuron(neuron_id, source, refresh=refresh)
        return {"loaded": True, "id": int(neuron_id), "source": source}

    key = ("load", source, int(neuron_id), uuid.uuid4().hex if refresh else "")
    job = request.app.state.mesh_jobs.submit(
        key, run, weight_mb=LOAD_JOB_MB, kind="load",
        label=f"c{neuron_id} {source} read from its source", user=_asker(request),
    )
    return JSONResponse(status_code=202, content={
        "job_id": job.id, "status": job.status, "kind": job.kind, "weight_mb": job.weight_mb,
    })


@router.post("/neurons", response_model=NeuronDetailDTO, responses={202: {
    "description": "The cell is read from a source outside Viking for the first time: "
                   "a job to follow at GET /api/mesh-jobs/{job_id}, then the same request again",
}})
def load_neuron(request: Request, body: LoadNeuronBody):
    """Load a cell, or answer 202 with a job when it must first be read from a
    source outside Viking (:meth:`SbfsemService.reads_source`, 2.102.0): a large
    cell takes minutes, longer than a proxy waits for one request."""
    svc = service(request)
    source = _source(body.source or "")  # null or blank names no volume: the 404 it always got
    _require_volume(request, source)
    neuron_id = body.id
    if svc.reads_source(neuron_id, source, refresh=body.refresh):
        return _load_job(request, svc, neuron_id, source, body.refresh)
    try:
        corrections = body.section_corrections
        mode = None if corrections is None else correction_mode(corrections)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=f"Bad request body: {exc}") from exc
    try:
        refresh = body.refresh
        live = body.live_registration
        detail = svc.load_neuron(
            neuron_id,
            source,
            include_synapses=body.include_synapses,
            transform=str(body.transform),
            refresh=refresh,
            section_corrections=mode,
            live_registration=None if live is None else bool(live),
            manual_moves=body.manual_moves,
        )
        detail.attached_render = _cell_renders(request).get(source, neuron_id)
        # A load served from the disk cache may be months old; one small live
        # query says whether Viking has moved on.  Best effort: Viking being
        # unreachable is not a reason to fail a load that the cache satisfied.
        if body.check_fresh and not refresh and not svc.offline:
            try:
                detail.freshness = svc.freshness(neuron_id, source)
            except (ODataError, ValueError) as exc:
                log.info("freshness check skipped for c%s: %s", neuron_id, exc)
        return detail
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/neurons/import", response_model=NeuronDetailDTO)
def import_neuron(request: Request, file: UploadFile):
    """Load a neuron from an uploaded JSON export (schema v2 or MATLAB-era).

    A plain ``def``, so the framework runs it in a worker thread: reading and
    parsing up to 64 MB of JSON, and registering the cell, held the event loop
    (every other request waited) while this was ``async``.  The upload itself is
    parsed by the framework before the route runs.

    A file is held under its own settings (the correction and registration it was
    saved with), and replaces the copy of that cell already held with the same
    ones -- by design, so a file edited and imported again is what is shown.
    """
    from sbfsem.export.json_v2 import read_neuron_json

    payload = file.file.read()
    with tempfile.NamedTemporaryFile("wb", suffix=".json", delete=False) as fh:
        fh.write(payload)
        temp = Path(fh.name)
    try:
        neuron = read_neuron_json(temp)
    except (ValueError, KeyError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=400, detail=f"Unreadable neuron JSON: {exc}") from exc
    finally:
        temp.unlink(missing_ok=True)
    # The volume this file names is inside a multipart upload, so the guard on
    # the router could not see it; check it here, once the file is parsed.
    _require_volume(request, neuron.source)
    return service(request).add_neuron(neuron)


@router.get("/neurons/{source}/{neuron_id}", response_model=NeuronDetailDTO)
def neuron_detail(request: Request, source: str, neuron_id: int):
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    detail = svc.neuron_detail(neuron_id, src)
    detail.attached_render = _cell_renders(request).get(src, neuron_id)
    return detail


# -- render settings attached to a cell ------------------------------------
def _cell_renders(request: Request) -> CellRenderStore:
    return request.app.state.cell_renders


@router.get("/neurons/{source}/{neuron_id}/render-prefs")
def get_render_prefs(request: Request, source: str, neuron_id: CellId):
    """The render settings attached to this cell on the server, if any."""
    return {"render": _cell_renders(request).get(_source(source), neuron_id)}


# ``PUT .../render-prefs`` is below, after ``MeshOptionsBody``: its body is built on it.


@router.delete("/neurons/{source}/{neuron_id}/render-prefs")
def delete_render_prefs(request: Request, source: str, neuron_id: CellId):
    """Remove the render settings attached to this cell."""
    return {"removed": _cell_renders(request).delete(_source(source), neuron_id)}


@router.delete("/neurons/{source}/{neuron_id}")
def unload_neuron(request: Request, source: str, neuron_id: int):
    removed = service(request).unload_neuron(neuron_id, _source(source))
    if not removed:
        raise HTTPException(status_code=404, detail=f"c{neuron_id} is not loaded")
    return {"removed": True}


@router.get("/neurons/{source}/{neuron_id}/nodes", response_model=list[NodeDTO])
def neuron_nodes(request: Request, source: str, neuron_id: int, cell_only: bool = True):
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return svc.nodes(neuron_id, src, cell_only=cell_only)


@router.get("/neurons/{source}/{neuron_id}/synapse-points", response_model=list[SynapsePointDTO])
def neuron_synapse_points(request: Request, source: str, neuron_id: int):
    """Every synapse of the cell as one point (its structure ID, type, and the
    annotation that stands for it).  The viewer's GraphApp drew its synapse dots from
    it until 2.154.0, which took GraphApp out; kept for other clients."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return svc.synapse_points(neuron_id, src)


@router.get("/volumes/{source}/locations/{location_id}", response_model=LocationDTO)
def locate_annotation(request: Request, source: str, location_id: int):
    """Where one Viking annotation is: from a loaded cell, else from Viking."""
    svc = service(request)
    src = _source(source)
    try:
        return svc.locate(location_id, src)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc


@router.get("/neurons/{source}/{neuron_id}/edges", response_model=list[EdgeDTO])
def neuron_edges(request: Request, source: str, neuron_id: int):
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return svc.edges(neuron_id, src)


@router.get("/neurons/{source}/{neuron_id}/last-modified")
def neuron_last_modified(request: Request, source: str, neuron_id: int):
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        row = svc.last_modified_annotation(neuron_id, src)
    except ODataError as exc:
        raise HTTPException(status_code=502,
                            detail=f"Viking query failed: {exc}") from exc
    if row is None:
        raise HTTPException(status_code=404, detail="No annotations found")
    return row


@router.get("/neurons/{source}/{neuron_id}/freshness", response_model=FreshnessDTO)
def neuron_freshness(request: Request, source: str, neuron_id: int):
    """Has Viking edited this cell since the loaded data was fetched?"""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.freshness(neuron_id, src)
    except ODataError as exc:
        raise HTTPException(status_code=502,
                            detail=f"Viking query failed: {exc}") from exc


class FreshnessBatchBody(BaseModel):
    cells: list[dict] = Field(default_factory=list, max_length=500)


@router.post("/neurons/freshness")
def neurons_freshness(request: Request, body: FreshnessBatchBody):
    """Freshness of many loaded cells at once: ``{"cells": [{source, id, copy?}]}``.

    One live request per volume, whatever the number of cells (Viking's
    ``StructureFreshnessBatch``); ``copy`` names the copy of the cell the
    page holds.  A cell that is not loaded, or whose volume cannot be asked,
    comes back with ``freshness: null`` and its ``error`` rather than failing
    the whole batch.
    """
    svc = service(request)
    wanted = []
    refused: list[tuple[str, int]] = []
    for cell in body.cells:
        try:
            src = _source(str(cell.get("source", "i")))
            neuron_id = int(cell["id"])
        except (KeyError, TypeError, ValueError, HTTPException):
            continue
        try:
            _require_volume(request, src)
        except HTTPException:
            # Never asked of Viking: the batch answers for the volumes this
            # account may open, and says so for the rest.
            refused.append((src, neuron_id))
            continue
        copy = cell.get("copy")
        wanted.append((neuron_id, src, str(copy) if copy else None))
    out = []
    for (neuron_id, src, _copy), answer in zip(wanted, svc.freshness_many(wanted), strict=True):
        entry: dict = {"source": src, "id": neuron_id, "freshness": None}
        if isinstance(answer, Exception):
            entry["error"] = str(answer)
        else:
            entry["freshness"] = answer.model_dump()
        out.append(entry)
    for src, neuron_id in refused:
        out.append({"source": src, "id": neuron_id, "freshness": None,
                    "error": f"Your Viking account has no access to {src}."})
    return {"cells": out}


@router.get("/neurons/{source}/{neuron_id}/skeleton", response_model=SkeletonDTO)
def neuron_skeleton(request: Request, source: str, neuron_id: int,
                    ipl_flatten: bool = False, ipl_method: IplMethod = "column",
                    ipl_flatten_by: IplFlattenBy = "volume",
                    ipl_grid: str = Query("volume", pattern=IPL_GRID_PATTERN)):
    """The cell's segments as polylines; ``ipl_flatten`` laid flat on the IPL."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.skeleton(neuron_id, src, ipl_flatten=ipl_flatten, ipl_method=ipl_method,
                            ipl_flatten_by=ipl_flatten_by, ipl_grid=ipl_grid)
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/neurons/{source}/{neuron_id}/parts", response_model=CellPartsDTO)
def neuron_parts(request: Request, source: str, neuron_id: int,
                 thick_um: float | None = Query(None, ge=0.01, le=20)):
    """The cell's soma, thick and thin annotations by Location ID; ``thick_um`` is
    where thick begins (µm of radius), left out for the cell's own."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.parts(neuron_id, src, thick_um=thick_um)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def _annotation_wire_options(
    gain: float = Query(0.5, ge=0, le=3),
    size_tolerance: float = Query(1.5, ge=1, le=10),
    break_ratio: float = Query(2.5, ge=1, le=100),
    fit: str = Query("quadratic", pattern="^(quadratic|mean)$"),
    lines: int = Query(12, ge=0, le=64),
    ring_spacing_um: float = Query(0.0, ge=0, le=20),
) -> dict:
    """The annotation wireframe's settings, the same for drawing and export."""
    return {
        "gain": gain, "size_tolerance": size_tolerance, "break_ratio": break_ratio,
        "fit": fit, "lines": lines, "ring_spacing_um": ring_spacing_um,
    }


@router.get("/neurons/{source}/{neuron_id}/annotation-wire", response_model=AnnotationWireDTO)
def neuron_annotation_wire(
    request: Request, source: str, neuron_id: int,
    options: dict = Depends(_annotation_wire_options),
):
    """The annotations as a wireframe, averaged along Z at each ring's own scale."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return svc.annotation_wire(neuron_id, src, **options)


def mesh_params(
    method: str = "cylinder",
    smooth_iterations: int = Query(1, ge=0, le=50),
    reduce_fraction: float = Query(1.0, gt=0, le=1),
    pathway: str = Query("original",
                         pattern="^(original|adaptive_taubin|voxel|voxel2|wrap|convolution|ultraliser)$"),
    post_order: str = Query("smooth_first", pattern="^(smooth_first|decimate_first)$"),
    voxel_detail: float = Query(1.0, gt=0.2, le=3),
    voxel_smooth_um: float = Query(0.5, ge=0, le=2),
    tie_um: float = Query(20.0, ge=0, le=100),
    ring_arc_um: float = Query(0.35, ge=0.1, le=1.5),
    wrap_spacing_um: float = Query(0.4, ge=0.15, le=2.0),
    wrap_blend: float = Query(2.0, ge=1.2, le=6.0),
    wrap_reject_sigma: float = Query(2.0, ge=0.5, le=6.0),
    wrap_passes: int = Query(2, ge=0, le=6),
    voxel2_um: float = Query(0.0, ge=0, le=0.3),
    voxel2_faces: int = Query(400_000, ge=0, le=5_000_000),
    voxel2_blend_um: float = Query(0.0, ge=0, le=1.0),
    exact_tube_deg: float = Query(0.0, ge=0, le=60),
    tube_depth_um: float = Query(0.0, ge=0, le=5),
    conv_support: float = Query(2.0, ge=1.2, le=4.0),
    ultra_soma: str = Query("discs", pattern="^(discs|sphere)$"),
    ultra_smooth: int = Query(15, ge=0, le=100),
    ultra_lambda: float = Query(0.5, ge=0, le=1.0),
    ultra_inflate: float = Query(0.52, ge=0, le=1.0),
    meshlab: str = Query("none", pattern="^(none|isotropic|qem|poisson)$"),
    meshlab_edge_um: float = Query(0.25, ge=0.05, le=2.0),
    meshlab_fraction: float = Query(0.25, ge=0.02, le=1.0),
    meshlab_depth: int = Query(9, ge=5, le=11),
    pixel_size_um: float = Query(0.05, gt=0, le=1),
    curve_avg_discs: float = Query(0.0, ge=0, le=3),
    curve_avg_paths: float = Query(0.0, ge=0, le=2),
    curve_links_um: float = Query(0.0, ge=0, le=20),
    curve_bridge_um: float = Query(1.0, ge=0, le=10),
    curve_link_bridge_um: float = Query(5.0, ge=0, le=50),
    curve_tie_um: float = Query(0.0, ge=0, le=20),
    curve_blur: str = Query("box", pattern="^(box|plane|none)$"),
    surface_smooth_um: float = Query(0.0, ge=0, le=2),
    poisson_um: float = Query(0.0, ge=0, le=1.0),
    poisson_weight: float = Query(4.0, ge=0, le=32.0),
    poisson_faces: int = Query(1_000_000, ge=0, le=5_000_000),
    clip_z: float | None = None,
    clip_ipl: float | None = None,
    keep_above: bool = True,
    color_by_strata: bool = False,
    ipl_method: str = Query("column", pattern="^(normal|column)$"),
    ipl_flatten: bool = False,
    ipl_flatten_by: str = Query("volume", pattern="^(volume|warp|tilt)$"),
    ipl_grid: str = Query("volume", pattern=IPL_GRID_PATTERN),
) -> dict:
    """Every render option, shared verbatim by the mesh and mesh-job routes."""
    return {
        "method": method,
        "smooth_iterations": smooth_iterations,
        "reduce_fraction": reduce_fraction,
        "pixel_size_um": pixel_size_um,
        "curve_avg_discs": curve_avg_discs,
        "curve_avg_paths": curve_avg_paths,
        "curve_links_um": curve_links_um,
        "curve_bridge_um": curve_bridge_um,
        "curve_link_bridge_um": curve_link_bridge_um,
        "curve_tie_um": curve_tie_um,
        "curve_blur": curve_blur,
        "surface_smooth_um": surface_smooth_um,
        "poisson_um": poisson_um,
        "poisson_weight": poisson_weight,
        "poisson_faces": poisson_faces,
        "clip_z": clip_z,
        "clip_ipl": clip_ipl,
        "keep_above": keep_above,
        "color_by_strata": color_by_strata,
        "ipl_method": ipl_method,
        "ipl_flatten": ipl_flatten,
        "ipl_flatten_by": ipl_flatten_by,
        "ipl_grid": ipl_grid,
        "pathway": pathway,
        "post_order": post_order,
        "voxel_detail": voxel_detail,
        "voxel_smooth_um": voxel_smooth_um,
        "tie_um": tie_um,
        "ring_arc_um": ring_arc_um,
        "wrap_spacing_um": wrap_spacing_um,
        "wrap_blend": wrap_blend,
        "wrap_reject_sigma": wrap_reject_sigma,
        "wrap_passes": wrap_passes,
        "voxel2_um": voxel2_um,
        "voxel2_faces": voxel2_faces,
        "voxel2_blend_um": voxel2_blend_um,
        "exact_tube_deg": exact_tube_deg,
        "tube_depth_um": tube_depth_um,
        "conv_support": conv_support,
        "ultra_soma": ultra_soma,
        "ultra_smooth": ultra_smooth,
        "ultra_lambda": ultra_lambda,
        "ultra_inflate": ultra_inflate,
        "meshlab": meshlab,
        "meshlab_edge_um": meshlab_edge_um,
        "meshlab_fraction": meshlab_fraction,
        "meshlab_depth": meshlab_depth,
    }


@router.get("/neurons/{source}/{neuron_id}/mesh", response_model=MeshDTO)
def neuron_mesh(request: Request, source: str, neuron_id: int,
                params: dict = Depends(mesh_params)):
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.render_mesh(neuron_id, src, **params)
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# -- mesh jobs --------------------------------------------------------------
# A build can outlast any HTTP timeout (RC2 c1 on a disc pathway runs past
# nginx's five minutes and surfaced as a bare 504), so the app renders through
# jobs: one request starts the build, cheap polls watch it, and the finished
# mesh is collected whenever it is done.


def _asker(request: Request) -> str | None:
    """Who asked for a job: the signed-in name, or None (the machine itself, or a
    server with no sign-in).  The Settings tab's Activity lists it (2.94.0)."""
    user = getattr(request.state, "user", None)
    return user if isinstance(user, str) and user else None


def _job_label(neuron_id: int, source: str, options: dict) -> str:
    """"c1178 NeitzInferiorMonkey voxel2+isotropic": what a job log line is about."""
    pathway = options.get("method", "cylinder") if options.get("method") != "cylinder" \
        else options.get("pathway", "original")
    meshlab = options.get("meshlab", "none")
    return f"c{neuron_id} {source} {pathway}" + (f"+{meshlab}" if meshlab != "none" else "")


@router.get("/neurons/{source}/{neuron_id}/mesh-job")
def start_mesh_job(request: Request, source: str, neuron_id: int,
                   params: dict = Depends(mesh_params),
                   page: Annotated[str | None, Query(
                       max_length=64, pattern=r"^[A-Za-z0-9_-]+$",
                       description="The asking page's own id, for its 3D render of this cell: "
                       "the newest build the page asks for the cell replaces the ones it asked "
                       "for before, which are let go of (stopped unless another request waits "
                       "on them); DELETE /api/mesh-jobs?page= lets go of all of them")] = None,
                   order: Annotated[int | None, Query(
                       ge=0, le=2**53,
                       description="With page: the page's number for this request, larger for a "
                       "later one; a request arriving after a later one of the same cell "
                       "(both in the air at once) does not replace it")] = None):
    """Start (or join) a background build of exactly the mesh GET's render.

    A job is shared only between requests for the same copy of the cell.  A
    finished job is kept for ten minutes, and without the copy in its key a
    cell loaded again with another registration setting (or updated from
    Viking) was handed the surface built before: on 2026-09-23, c21768's
    surface stayed put while its annotations moved up to 11 um.

    With ``page`` (2.169.0) the request is that page's render of the cell, by volume and
    ID: one build per cell and page, the newest (``MeshJobStore.submit``'s ``slot``).
    """
    svc = service(request)
    src = _source(source)
    neuron = _neuron_or_404(svc, neuron_id, src)
    # A flattened surface also names how its volume is laid flat now (its way and grid,
    # which a site admin may save while the job is kept).
    flat = svc.flatten_token(src) if params.get("ipl_flatten") else ""
    key = (src, int(neuron_id), neuron.load_serial, tuple(sorted(params.items())), flat)
    try:
        weight = svc.estimate_peak_mb(
            neuron_id, src, method=params["method"],
            pixel_size_um=params["pixel_size_um"], pathway=params.get("pathway", "original"),
            meshlab=params.get("meshlab", "none"), meshlab_depth=params.get("meshlab_depth", 9),
            curve_averaging=curve_averaging(params["method"], params),
            voxel2_faces=params.get("voxel2_faces"), voxel2_um=params.get("voxel2_um"),
            curve_options=params, field_options=params, neuron=neuron,
        )
    except Exception:  # noqa: BLE001 - the estimate must never block a build
        weight = 0.0
    job = request.app.state.mesh_jobs.submit(
        key, lambda: _encoded_mesh(svc.render_buffers(neuron_id, src, neuron=neuron, **params)),
        weight_mb=weight, label=_job_label(neuron_id, src, params), user=_asker(request),
        holder=page, slot=("render", page, src, int(neuron_id)) if page else None,
        order=order if page else None,
    )
    return {"job_id": job.id, "status": job.status, "weight_mb": weight}


@router.get("/neurons/{source}/{neuron_id}/grid-job")
def start_grid_job(request: Request, source: str, neuron_id: int,
                   params: dict = Depends(mesh_params)):
    """Make sure the server keeps the whole-cell grid of this render (the mesh
    route's options), building it in the background when it does not.

    Asked when move mode starts, so the first Apply builds the moved copy on the
    grid and contours only the blocks its moves touched
    (:meth:`SbfsemService.prepare_grid`).  The job's result is
    ``{ready, built, seconds}``; a technique with no whole-cell grid answers
    ``ready: false`` at once.
    """
    svc = service(request)
    src = _source(source)
    neuron = _neuron_or_404(svc, neuron_id, src)
    key = ("grid", src, int(neuron_id), neuron.load_serial, tuple(sorted(params.items())))
    try:
        weight = svc.estimate_peak_mb(
            neuron_id, src, method=params["method"],
            pixel_size_um=params["pixel_size_um"], pathway=params.get("pathway", "original"),
            curve_averaging=curve_averaging(params["method"], params),
            voxel2_faces=params.get("voxel2_faces"), voxel2_um=params.get("voxel2_um"),
            curve_options=params, field_options=params, neuron=neuron,
        )
    except Exception:  # noqa: BLE001 - the estimate must never block a build
        weight = 0.0
    job = request.app.state.mesh_jobs.submit(
        key, lambda: svc.prepare_grid(neuron_id, src, neuron=neuron, **params),
        weight_mb=weight, kind="grid", label=_job_label(neuron_id, src, params) + " grid",
        user=_asker(request),
    )
    return {"job_id": job.id, "status": job.status, "weight_mb": weight}


#: The mesh route's options that cut or color a built mesh: nothing an estimate weighs.
_VIEW_OPTIONS = ("clip_z", "clip_ipl", "keep_above", "color_by_strata", "ipl_method", "ipl_flatten",
                 "ipl_flatten_by", "ipl_grid")


@router.get("/neurons/{source}/{neuron_id}/render-estimate")
def render_estimate(request: Request, source: str, neuron_id: int,
                    params: dict = Depends(mesh_params)):
    """What a render with these options would cost, before anything is built.

    The mesh route's options; the answer is for the copy of the cell the page
    loaded (``?copy=``).  For Closed curve and Hybrid: the raster's voxels and
    exposed faces, the triangles, the build's peak memory and what sending it
    adds, the seconds, the page's JSON and heap, the limits each is held to,
    which of them the options are over, and the finest Voxel size that fits
    them all (:mod:`sbfsem.service.estimate`).  Runs in this request, never in
    the mesh build queue: a fraction of a second, kept per copy and options; a
    cell never built with outlines is rasterized once, coarsely, first.
    """
    if params["pixel_size_um"] < ESTIMATE_FINEST_UM:
        # The mesh route takes any pixel above 0 (its refusal names the finest that
        # fits); an estimate scales a count to the pixel asked, and 1e-200 overflowed.
        raise HTTPException(status_code=422, detail=(
            f"pixel_size_um: an estimate is made from {ESTIMATE_FINEST_UM} um (the Voxel "
            f"control's floor) to 1 um, not {params['pixel_size_um']!r}"))
    svc = service(request)
    src = _source(source)
    neuron = _neuron_or_404(svc, neuron_id, src)
    geometry = {k: v for k, v in params.items() if k not in _VIEW_OPTIONS}
    try:
        return svc.render_estimate(neuron_id, src, neuron=neuron,
                                   memory_limit_mb=request.app.state.mesh_jobs.memory_mb,
                                   **geometry)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def _mesh_object_or_400(svc, neuron_id: int, src, geometry: dict, clip: dict | None = None):
    """``svc.mesh_object`` with the mesh route's answer to a build that cannot run
    (the closed-curve raster over its voxel limit, a missing file): 400 and the
    reason, not a bare 500.  ``clip`` cuts the mesh as the viewer's clip does,
    and flattens it as the viewer's Flatten IPL does."""
    try:
        mesh = svc.mesh_object(neuron_id, src, **geometry)
        if clip and (clip["clip_z"] is not None or clip["clip_ipl"] is not None
                     or clip.get("ipl_flatten")):
            mesh = svc.clipped_mesh(mesh, src, **clip)
        return mesh
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def _plain(value: Any) -> Any:
    """A pydantic model as plain JSON types (``model_dump``); anything else as it is."""
    return value.model_dump(mode="json", by_alias=True) if isinstance(value, BaseModel) else value


#: Writes any value, a model nested anywhere in it included, as its model would.
_ANY_JSON: TypeAdapter[Any] = TypeAdapter(Any)


def _json_bytes(value: Any) -> bytes:
    """The JSON body FastAPI would have made of ``value``, minus ``jsonable_encoder``.

    Written in one pass by pydantic's encoder, a model nested in a dict included
    (a finished job's ``result``), with a non-finite float as ``null`` as the
    backstop writes it.  Each poll of a finished error map made it again with
    ``model_dump`` and ``json.dumps``: 0.086 s for c1178's (3.0 MB, 2026-10-20,
    Mac) against 0.02 s.  The bytes are the same but for a number under 1e-4
    (``0.00001`` for ``1e-05``: :class:`~sbfsem_web.json_response.SafeJSONRouter`).

    A value pydantic cannot write (a NumPy scalar) takes the old way: a model is
    dumped to plain JSON types, and that goes to the same ``JSONResponse``, or to
    the general encoder, whose pure-Python walk over every number this function
    otherwise skips (724404b left it that way for every finished error map and
    difference, 2.3 to 4 times slower than the dump).
    """
    try:
        return _ANY_JSON.dump_json(value, by_alias=True)
    except PydanticSerializationError:
        pass
    plain = {k: _plain(v) for k, v in value.items()} if isinstance(value, dict) else _plain(value)
    try:
        response: Response = JSONResponse(plain)
    except ValueError:
        # A non-finite float in a result: JSON has no NaN, so JSONResponse refuses it.  The
        # backstop every other route has turns it into null, instead of a 500 on every poll.
        response = SafeJSONResponse(plain)
    except TypeError:
        # A value that is neither a model nor plain JSON: the general encoder knows what to do.
        response = SafeJSONResponse(jsonable_encoder(plain))
    return cast(bytes, response.body)  # a JSON response renders to bytes, never a memoryview


def _job_status_response(body: dict, binary: bool = False) -> Response:
    """A job-status dict as the JSON response FastAPI would have made of it,
    minus ``jsonable_encoder``.

    The status has no ``response_model``, so FastAPI ran ``jsonable_encoder``
    over it: ``model_dump`` of the result, then a pure-Python walk over every
    number of it, in the event loop, which no other request can interrupt.
    Measured on c1178 (2026-10-15): 0.94 s for a finished error map (350k
    numbers, 2.8 MB) and 3.97 s for a finished 200k-vertex mesh (2 M numbers,
    14.5 MB), each poll of that job blocking every request for that long.  The
    result is already JSON-shaped after ``model_dump(mode="json")``, so the
    walk changes nothing; the dict goes straight to the same ``JSONResponse``
    (0.21 s and 0.83 s, byte for byte the same body), and, being built inside
    this sync endpoint, in the thread pool, not the event loop.

    A finished mesh is held already encoded (:func:`_encoded_mesh`).  With ``binary``
    (the page's ``Accept``) an :class:`~sbfsem_web.mesh_binary.EncodedMesh` goes
    out as it is; to anyone else it is spliced in as the JSON text it stands
    for, the same bytes as before it was held that way.  A mesh held as
    :class:`EncodedJSON` (one the binary cannot carry exactly), a measurement's
    result (always held as its text, :func:`_encoded_result`), and every status
    without a finished mesh, is JSON whatever was asked.
    """
    mesh, result = body.get("mesh"), body.get("result")
    if isinstance(mesh, mesh_binary.EncodedMesh):
        if binary:
            status = {key: value for key, value in body.items() if key != "mesh"}
            return Response(content=mesh.reply(status), media_type=mesh_binary.MEDIA_TYPE,
                            headers={"Vary": "Accept"})
        mesh = EncodedJSON(_json_bytes(mesh.plain()))
    if isinstance(mesh, EncodedJSON) or isinstance(result, EncodedJSON):
        head = _json_bytes({key: value for key, value in body.items() if key not in ("mesh", "result")})
        # One join, one copy of the text: chained ``+`` copied the result once per operand.
        content = b"".join((head[:-1], b',"mesh":', _text(mesh), b',"result":', _text(result), b"}"))
        return Response(content=content, media_type="application/json", headers={"Vary": "Accept"})
    return Response(content=_json_bytes(body), media_type="application/json", headers={"Vary": "Accept"})


def _text(value: Any) -> bytes:
    """``value`` as JSON: held text as it is, anything else written now."""
    return value if isinstance(value, EncodedJSON) else _json_bytes(value)


def _encoded_mesh(mesh) -> mesh_binary.EncodedMesh | EncodedJSON:
    """A finished render, made into what its poll will send.

    Held in place of the model for the ten minutes a finished job lingers: a
    400,000-vertex mesh is 228 MB as pydantic lists, 41 MB as JSON text and
    14 MB as the binary the page collects (:mod:`sbfsem_web.mesh_binary`), and
    every finished render of every open tab used to pin the largest.  Made in
    the job's thread, so neither the poll nor the event loop pays for it.  A
    mesh the binary cannot carry exactly is held as its JSON text instead.

    A render comes as its arrays (:class:`~sbfsem.service.facade.MeshBuffers`)
    and is encoded from them: its lists, 380 bytes a triangle in this process
    for as long as the encoding took (2,718 MB for 10.6 s on a 7.07 M-triangle
    surface, production 2026-10-20), are made only for a mesh that stays JSON.
    """
    if isinstance(mesh, MeshBuffers):
        encoded = mesh_binary.encode_arrays(_plain(mesh.head), mesh.vertices, mesh.faces, mesh.vertex_data)
        return encoded if encoded is not None else EncodedJSON(_json_bytes(mesh.dto()))
    plain = _plain(mesh)
    encoded = mesh_binary.encode(plain) if isinstance(plain, dict) else None
    return encoded if encoded is not None else EncodedJSON(_json_bytes(plain))


def _encoded_result(result: Any) -> Any:
    """A finished measurement (an error map, a difference), made into the JSON
    text its poll will send, the same bytes the model makes.

    Held in place of the model for the ten minutes a finished job lingers, as a
    render is (:func:`_encoded_mesh`): Inferior c1178's error map of 3.54 M
    vertices held 277 MB as the model's lists and is 50 MB as text, and its poll
    went from +116 MB and 0.49 s to a copy of the text (production, 2026-10-20).
    The result comes as its arrays (:class:`~sbfsem.service.facade.ResultBuffers`):
    the model is written with those lists empty and each list is put in its
    place, written by :func:`~sbfsem_web.json_response.json_float_parts`, or by
    pydantic from its numbers where that cannot vouch for every byte.  Anything
    else is held as it came.
    """
    if not isinstance(result, ResultBuffers):
        return result
    text = _json_bytes(result.head)
    places = []
    for name, values in result.arrays.items():
        empty = b'"' + name.encode() + b'":[]'
        at = text.find(empty)
        if at < 0 or text.find(empty, at + 1) >= 0:  # not one place to put it: the model's way
            return EncodedJSON(_json_bytes(result.dto()))
        listed = json_float_parts(values, result.decimals)
        places.append((at + len(empty) - 2, listed if listed is not None else [_json_bytes(values.tolist())]))
    parts, at = [], 0
    for where, listed in sorted(places, key=lambda place: place[0]):
        parts += [text[at:where], *listed]
        at = where + 2  # past the "[]" it replaces
    parts.append(text[at:])
    return EncodedJSON(b"".join(parts))  # the numbers' one copy


def _measured(make: Callable[[], Any]) -> Any:
    """A measurement job's work: ``make``'s result held as its text
    (:func:`_encoded_result`), then the memory the writing used handed back to
    the system, as the measurement hands back its own."""
    text = _encoded_result(make())
    trim_memory(collect=False)
    return text


def _job_status_body(job) -> dict:
    """What a poll of a job says: where it is, and, once done, its result."""
    # One look at the status: the thread that finishes the job sets the result
    # before the status, so a poll that sees "done" sees the result with it.
    status = job.status
    return {
        "job_id": job.id,
        "status": status,
        "waiting": job.waiting,
        "progress": job.progress if status == "running" else None,
        "seconds": round(job.seconds, 1),
        "detail": job.detail,
        "kind": job.kind,
        "failed_stage": job.failed_stage,
        # A render's result is its mesh; a measurement's has no geometry (the
        # client holds the mesh and the result says which one it is for); a
        # report's is what the file is (GET /api/compare-reports/{id} sends it).
        "mesh": job.result if status == "done" and job.kind == "mesh" else None,
        "result": (job.result.meta() if job.kind in ("report", "mosaic", "volume-query") else job.result)
        if status == "done" and job.kind != "mesh" else None,
    }


#: The longest a poll waits for its job to end (``?wait=``), seconds: long
#: enough that a page following a build sends about one poll a second, short
#: enough that the progress it shows stays live.
JOB_WAIT_MAX_S = 1.0


@router.get("/mesh-jobs/{job_id}")
async def mesh_job_status(
    request: Request, job_id: str,
    wait: Annotated[float, Query(ge=0, description="Seconds to wait for a queued or running job to "
                                 "end before answering, at most 1 (more is held to 1)")] = 0.0,
):
    """Where a job is, and once it is done its product.  A finished mesh goes out
    as binary to a client whose ``Accept`` names ``application/x-sbfsem-mesh``
    (the page), as JSON to every other (docs/api.md).

    With ``?wait=`` the answer waits for the job to end, at most ``JOB_WAIT_MAX_S``.
    The wait is in the event loop and holds no thread (:meth:`MeshJobStore.wait`);
    the answer, which for a finished render is megabytes, is put together in the
    thread pool, as it was when this route was a plain ``def``.
    """
    jobs = request.app.state.mesh_jobs
    job = jobs.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="No such mesh job (it may "
                            "have expired, or the server restarted)")
    if job.kind in ("volume-query", "mosaic", "cell-survey"):
        # Its answer names its volumes' cells: only to a request that may open every one of them,
        # as its files are (a webKnossos volume answers 404 to anyone its readers do not name).
        for src in str(job.key[1]).split(","):
            _require_volume(request, src)
    if wait > 0:
        await jobs.wait(job, min(wait, JOB_WAIT_MAX_S))
    binary = mesh_binary.accepts(request.headers.get("accept"))
    return await run_in_threadpool(lambda: _job_status_response(_job_status_body(job), binary=binary))


#: A page's own id, as the mesh routes take it (``?page=``).
_PAGE_ID = Query(max_length=64, pattern=r"^[A-Za-z0-9_-]+$",
                 description="The page's own id, as it asked for the job with it")


@router.delete("/mesh-jobs/{job_id}")
def cancel_mesh_job(request: Request, job_id: str,
                    page: Annotated[str | None, _PAGE_ID] = None):
    """Let go of a job: the last request waiting on it stops it, a queued one at
    once and a running one at its next step (``MeshJobStore.cancel``), with
    nothing of it cached.  With ``page`` (2.169.0), one of that page's holds on it,
    and nothing when the page holds none."""
    return {"cancelled": request.app.state.mesh_jobs.cancel(job_id, holder=page)}


@router.delete("/mesh-jobs")
def release_page_jobs(request: Request, page: Annotated[str, _PAGE_ID]):
    """The page's Stop (2.169.0): let go of every job the page holds, queued or
    running.  Each stops unless another request (another tab, another person) still
    waits on it.  Answers how many were stopped or cancelled."""
    return {"stopped": request.app.state.mesh_jobs.release(page)}


#: The longest pane picture a report request may carry, as base64 text (about
#: 4.5 MB of PNG: a full-screen pane at a device pixel ratio of 2 is ~1-3 MB).
REPORT_SNAPSHOT_CHARS = 6_000_000


class MeshOptionsBody(BaseModel):
    """One side of a mesh diff; the same options as the mesh endpoint."""

    method: str = "cylinder"
    smooth_iterations: int = Field(default=1, ge=0, le=50)
    reduce_fraction: float = Field(default=1.0, gt=0, le=1)
    pathway: str = Field(
        default="original", pattern="^(original|adaptive_taubin|voxel|voxel2|wrap|convolution|ultraliser)$"
    )
    post_order: str = Field(
        default="smooth_first", pattern="^(smooth_first|decimate_first)$"
    )
    voxel_detail: float = Field(default=1.0, gt=0.2, le=3)
    voxel_smooth_um: float = Field(default=0.5, ge=0, le=2)
    tie_um: float = Field(default=20.0, ge=0, le=100)
    ring_arc_um: float = Field(default=0.35, ge=0.1, le=1.5)
    wrap_spacing_um: float = Field(default=0.4, ge=0.15, le=2.0)
    wrap_blend: float = Field(default=2.0, ge=1.2, le=6.0)
    wrap_reject_sigma: float = Field(default=2.0, ge=0.5, le=6.0)
    wrap_passes: int = Field(default=2, ge=0, le=6)
    voxel2_um: float = Field(default=0.0, ge=0, le=0.3)
    voxel2_faces: int = Field(default=400_000, ge=0, le=5_000_000)
    voxel2_blend_um: float = Field(default=0.0, ge=0, le=1.0)
    exact_tube_deg: float = Field(default=0.0, ge=0, le=60)
    tube_depth_um: float = Field(default=0.0, ge=0, le=5)
    conv_support: float = Field(default=2.0, ge=1.2, le=4.0)
    ultra_soma: str = Field(default="discs", pattern="^(discs|sphere)$")
    ultra_smooth: int = Field(default=15, ge=0, le=100)
    ultra_lambda: float = Field(default=0.5, ge=0, le=1.0)
    ultra_inflate: float = Field(default=0.52, ge=0, le=1.0)
    meshlab: str = Field(default="none", pattern="^(none|isotropic|qem|poisson)$")
    meshlab_edge_um: float = Field(default=0.25, ge=0.05, le=2.0)
    meshlab_fraction: float = Field(default=0.25, ge=0.02, le=1.0)
    meshlab_depth: int = Field(default=9, ge=5, le=11)
    pixel_size_um: float = Field(default=0.05, gt=0, le=1)
    curve_avg_discs: float = Field(default=0.0, ge=0, le=3)
    curve_avg_paths: float = Field(default=0.0, ge=0, le=2)
    curve_links_um: float = Field(default=0.0, ge=0, le=20)
    curve_bridge_um: float = Field(default=1.0, ge=0, le=10)
    curve_link_bridge_um: float = Field(default=5.0, ge=0, le=50)
    curve_tie_um: float = Field(default=0.0, ge=0, le=20)
    curve_blur: str = Field(default="box", pattern="^(box|plane|none)$")
    surface_smooth_um: float = Field(default=0.0, ge=0, le=2)
    poisson_um: float = Field(default=0.0, ge=0, le=1.0)
    poisson_weight: float = Field(default=4.0, ge=0, le=32.0)
    poisson_faces: int = Field(default=1_000_000, ge=0, le=5_000_000)


class AttachedRenderBody(MeshOptionsBody):
    """What a cell's attached render holds: the mesh options, and the view's own.

    The viewer sends its whole render (``normalizeRender``), which carries the
    cut and the strata coloring as well as the geometry.  They are the mesh
    route's four extra options, and the diff and deviation bodies leave them
    out on purpose (a clipped mesh cannot be measured against), so this body
    is not ``MeshOptionsBody``: attaching a render used to drop ``clip_ipl``,
    ``keep_above`` and ``color_by_strata`` without a word.
    """

    clip_z: float | None = None
    clip_ipl: float | None = None
    keep_above: bool = True
    color_by_strata: bool = False
    #: Taken as the mesh route takes it, and never stored: how depth is measured
    #: is one setting for the whole page (its Settings tab), not a cell's.
    ipl_method: str = Field(default="column", pattern="^(normal|column)$")
    #: The same: the flattened IPL is the whole view's (the Display panel's), and
    #: how it is laid flat the volume's.
    ipl_flatten: bool = False
    ipl_flatten_by: str = Field(default="volume", pattern="^(volume|warp|tilt)$")
    ipl_grid: str = Field(default="volume", pattern=IPL_GRID_PATTERN)


@router.put("/neurons/{source}/{neuron_id}/render-prefs")
def put_render_prefs(request: Request, source: str, neuron_id: CellId,
                     body: AttachedRenderBody):
    """Attach the given render settings to this cell for every future load."""
    # A cut that is off is left out, not stored as null: the browser reads a
    # missing option as its default and a null as a value.
    render = body.model_dump(exclude_none=True)
    render.pop("ipl_method", None)
    render.pop("ipl_flatten", None)
    render.pop("ipl_flatten_by", None)
    render.pop("ipl_grid", None)
    try:
        _cell_renders(request).set(_source(source), neuron_id, render)
    except QuotaError as exc:
        raise HTTPException(status_code=507, detail=str(exc)) from exc
    except SaveError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"render": render}


class MeshDiffBody(BaseModel):
    a: MeshOptionsBody = Field(default_factory=lambda: MeshOptionsBody())
    b: MeshOptionsBody = Field(default_factory=lambda: MeshOptionsBody())
    samples: int = Field(default=250_000, ge=10_000, le=1_000_000)
    #: What signs the distance: B's outward normal at the nearest surface sample
    #: (``normal``, the default) or whether B's solid encloses the vertex
    #: (``enclosure``: a ray count over B with its open ends closed, and B's
    #: winding number where closing an end would invent a sheet; tens of
    #: seconds and several hundred MB on a large cell, so a job only;
    #: ``mesh-diff`` refuses it).
    sign: Literal["normal", "enclosure"] = "normal"
    #: Also measure B against A (a job only; ``mesh-diff`` refuses it).
    both: bool = False
    #: The copy of the cell mesh B is built from and held to (a summary's
    #: ``copy_tag``), when it is not mesh A's: a surface before and after a
    #: setting that moves the annotations.  Mesh A's copy is the request's
    #: ``?copy=``, as for every route of the cell.  A job only (``mesh-diff``
    #: refuses it); a copy that is not held is a 404.
    copy_b: str | None = Field(default=None, min_length=1, max_length=64)


@router.post("/neurons/{source}/{neuron_id}/mesh-deviation-job")
def start_deviation_job(request: Request, source: str, neuron_id: int, body: MeshOptionsBody):
    """Start (or join) the measurement of one rendering against the cell's annotations.

    The request that starts a measurement never carries it: a large cell's
    error map takes minutes (c1178 through MeshLab isotropic: about 290
    CPU-seconds), and nginx answers 504 after five.  Poll
    ``/api/mesh-jobs/{id}``; the result has no geometry.  A job is shared
    only between requests for the same copy of the cell and the same options.
    """
    svc = service(request)
    src = _source(source)
    neuron = _neuron_or_404(svc, neuron_id, src)
    options = body.model_dump()
    weight = svc.measure_weight_mb(neuron, options)
    key = ("deviation", src, int(neuron_id), neuron.load_serial, tuple(sorted(options.items())))
    job = request.app.state.mesh_jobs.submit(
        key, lambda: _measured(lambda: svc.deviation_buffers(neuron, options)), weight_mb=weight,
        kind="deviation",
        label=_job_label(neuron_id, src, options), user=_asker(request),
    )
    return {"job_id": job.id, "status": job.status, "kind": job.kind, "weight_mb": weight}


@router.post("/neurons/{source}/{neuron_id}/mesh-diff-job")
def start_diff_job(request: Request, source: str, neuron_id: int, body: MeshDiffBody):
    """Start (or join) the signed difference of two renderings, as a job (see
    :func:`start_deviation_job`).

    Mesh A is built from, and held to, the copy of the cell the request names
    (``?copy=``); mesh B from the same copy unless ``copy_b`` names another, so a
    surface before a setting that moves the annotations can be held to the
    surface after it.  The job is shared only between requests for the same two
    copies: both serials are in its key.
    """
    svc = service(request)
    src = _source(source)
    neuron = _neuron_or_404(svc, neuron_id, src)
    neuron_b = neuron
    if body.copy_b:
        with requested_copy(body.copy_b):
            neuron_b = _neuron_or_404(svc, neuron_id, src)
    options_a, options_b = body.a.model_dump(), body.b.model_dump()
    weight = svc.measure_weight_mb(neuron, options_a, options_b)
    key = ("diff", src, int(neuron_id), neuron.load_serial, neuron_b.load_serial,
           tuple(sorted(options_a.items())), tuple(sorted(options_b.items())),
           body.samples, body.sign, body.both)
    label = f"{_job_label(neuron_id, src, options_a)} vs {_job_label(neuron_id, src, options_b)}"
    if neuron_b is not neuron:
        label += (f" [{getattr(neuron, 'copy_tag', None)}"
                  f" vs {getattr(neuron_b, 'copy_tag', None)}]")
    job = request.app.state.mesh_jobs.submit(
        key, lambda: _measured(lambda: svc.diff_buffers(neuron, options_a, options_b, body.samples,
                                                        sign=body.sign, both=body.both,
                                                        neuron_b=None if neuron_b is neuron else neuron_b)),
        weight_mb=weight, kind="diff", label=label, user=_asker(request),
    )
    return {"job_id": job.id, "status": job.status, "kind": job.kind, "weight_mb": weight}


class ReportRenderingBody(BaseModel):
    """One rendering of a Render compare report: a layer as it was built."""

    #: The options the layer's surface was built with (its snapshot).
    options: MeshOptionsBody
    label: str = Field(min_length=1, max_length=120)
    #: The layer's color on screen.
    color: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    pane: int = Field(ge=1, le=6)
    layer: int = Field(ge=1, le=4)
    #: Also hold it to the annotations (its error map page).
    deviation: bool = True
    #: Its panel was changed after it was built (the report says so).
    stale: bool = False
    #: The copy of the cell it was built from (a load summary's ``copy_tag``), when it
    #: is not the request's (``?copy=``): a layer on another registration.
    copy_tag: str | None = Field(default=None, min_length=1, max_length=64)
    #: That registration in words, as the page says it ("Current transforms + Field + fit").
    registration: str = Field(default="", max_length=120)


class ReportPaneBody(BaseModel):
    """A pane of the compare grid, as the page showed it."""

    number: int = Field(ge=1, le=6)
    kind: Literal["layers", "difference"] = "layers"
    layers: int = Field(default=0, ge=0, le=4)
    #: A Difference pane: the two renderings it measures (indices into ``renderings``).
    difference: tuple[int, int] | None = None
    #: A picture of the pane, as a ``data:image/png;base64,`` or
    #: ``data:image/jpeg;base64,`` URL (left out of the report when it is neither).
    snapshot: str | None = Field(default=None, max_length=REPORT_SNAPSHOT_CHARS)


class ReportCameraBody(BaseModel):
    """The panes' camera for the report's "This view": from what is looked at
    toward the camera, its up vector (both in the scene's frame) and Flip Z."""

    direction: tuple[float, float, float]
    up: tuple[float, float, float]
    flip_z: bool = False


#: A viewpoint a report draws from: the panes' camera, or one of the viewer's named views.
ReportView = Literal["view", "xy1", "xz1", "yz1"]
_REPORT_VIEWS: list[ReportView] = ["xy1", "xz1"]


class CompareReportBody(BaseModel):
    """What a Render compare report holds (``POST .../compare-report-job``)."""

    renderings: list[ReportRenderingBody] = Field(min_length=1, max_length=24)
    #: Pairs of renderings to measure both ways (indices into ``renderings``).
    pairs: list[tuple[int, int]] = Field(default_factory=list, max_length=276)
    panes: list[ReportPaneBody] = Field(default_factory=list, max_length=6)
    #: The viewpoints every picture is drawn from: the panes' camera ("view", which
    #: needs ``camera``) and the viewer's XY1, XZ1 and YZ1.
    views: list[ReportView] = Field(default_factory=lambda: list(_REPORT_VIEWS), min_length=1, max_length=4)
    camera: ReportCameraBody | None = None
    sign: Literal["normal", "enclosure"] = "enclosure"
    addendum: bool = True
    page: Literal["letter", "a4"] = "letter"
    #: The browser's date, time and zone, for the cover.
    created: str = Field(default="", max_length=64)


#: The pictures a report request may carry, by data URL prefix, with the bytes
#: each must start with.
_PICTURE_KINDS = {"data:image/png;base64,": b"\x89PNG\r\n\x1a\n", "data:image/jpeg;base64,": b"\xff\xd8\xff"}


def _picture_from_data_url(value: str | None) -> bytes | None:
    """The PNG or JPEG a ``data:image/...;base64,`` URL carries, or None for anything else."""
    for prefix, magic in _PICTURE_KINDS.items():
        if value and value.startswith(prefix):
            try:
                data = base64.b64decode(value[len(prefix):], validate=True)
            except (binascii.Error, ValueError):
                return None
            return data if data.startswith(magic) else None
    return None


def _report_copies(svc, neuron, src: str, body: CompareReportBody) -> list:
    """The copy of the cell each rendering was built from: the request's (``?copy=``)
    unless the rendering names another, which must be held (404 otherwise, as a
    difference's ``copy_b``)."""
    held: dict[str, Any] = {getattr(neuron, "copy_tag", None) or "": neuron}
    out = []
    for r in body.renderings:
        tag = r.copy_tag or getattr(neuron, "copy_tag", None) or ""
        if tag not in held:
            with requested_copy(tag):
                held[tag] = _neuron_or_404(svc, int(neuron.id), src)
        out.append(held[tag])
    return out


def _report_spec(neuron, src: str, body: CompareReportBody, copies: list | None = None):
    """The report a request asks for, as the library takes it (400 on a request
    that names no viewpoint it can draw, or a pair that is not two renderings).
    ``copies`` are the renderings' copies of the cell (:func:`_report_copies`)."""
    from sbfsem import __version__
    from sbfsem.export.compare_pdf import ReportPane, ReportRendering, ReportSpec
    from sbfsem.geometry.raster import NAMED_VIEWS, View

    copies = copies or [neuron] * len(body.renderings)
    renderings = tuple(
        ReportRendering(label=r.label, color=r.color.lower(), pane=r.pane, layer=r.layer,
                        options=r.options.model_dump(), deviation=r.deviation, stale=r.stale,
                        copy=getattr(c, "copy_tag", None), registration=r.registration)
        for r, c in zip(body.renderings, copies, strict=True))
    views: list[View] = []
    for key in dict.fromkeys(body.views):
        if key != "view":
            views.append(NAMED_VIEWS[key])
            continue
        camera = body.camera
        if camera is None:
            continue
        numbers = (*camera.direction, *camera.up)
        if not all(math.isfinite(x) for x in numbers) or not any(camera.direction):
            raise ValueError("the camera's direction and up must be finite, and the direction not zero")
        views.append(View("view", "This view (the panes' camera)", camera.direction, camera.up,
                          mirror_z=camera.flip_z))
    if not views:
        raise ValueError("no viewpoint to draw from: 'view' needs the panes' camera")
    n = len(renderings)
    panes = []
    for pane in body.panes:
        difference = pane.difference
        if difference is not None and not (0 <= difference[0] < n and 0 <= difference[1] < n
                                           and difference[0] != difference[1]):
            difference = None
        panes.append(ReportPane(number=pane.number, kind=pane.kind, layers=pane.layers,
                                difference=difference, snapshot=_picture_from_data_url(pane.snapshot)))
    scale = getattr(neuron, "volume_scale", None)
    return ReportSpec(
        cell=int(neuron.id), source=src, volume=neuron.volume.display_name, renderings=renderings,
        pairs=tuple((int(a), int(b)) for a, b in body.pairs), panes=tuple(panes), views=tuple(views),
        sign=body.sign, addendum=body.addendum, page=body.page, created=body.created,
        build=__version__, copy=getattr(neuron, "copy_tag", None),
        z_scale_nm=float(scale[2]) if scale is not None and len(scale) > 2 else None,
    )


@router.post("/neurons/{source}/{neuron_id}/compare-report-job")
def start_compare_report_job(request: Request, source: str, neuron_id: int,
                             body: CompareReportBody):
    """Start (or join) a Render compare report: a color PDF of the renderings
    held to the annotations and every chosen pair to each other, both ways
    (:mod:`sbfsem.export.compare_pdf`).

    A job, like a measurement (minutes for many pairs of a large cell): poll
    ``/api/mesh-jobs/{id}``; its result says what the file is (``filename``,
    ``bytes``, ``pages``), and ``GET /api/compare-reports/{id}`` sends it.  A
    cancel stops it between its steps.  Renderings and measurements come from
    the service's caches, so whatever the panes already built is free.
    """
    from sbfsem.export.compare_pdf import Plan

    svc = service(request)
    src = _source(source)
    neuron = _neuron_or_404(svc, neuron_id, src)
    copies = _report_copies(svc, neuron, src, body)
    try:
        spec = _report_spec(neuron, src, body, copies)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    weight = svc.report_weight_mb(neuron, spec)
    digest = hashlib.sha256(body.model_dump_json().encode()).hexdigest()
    # Every copy it measures is in the key: reloading any of them is another report.
    serials = tuple(sorted({(getattr(c, "copy_tag", None) or "", c.load_serial) for c in copies}))
    key = ("report", src, int(neuron_id), neuron.load_serial, serials, digest)
    job = request.app.state.mesh_jobs.submit(
        key, lambda: svc.compare_report(neuron, spec, copies), weight_mb=weight, kind="report",
        label=f"c{neuron_id} {src} report: {len(spec.renderings)} renderings, {len(spec.pairs)} pairs",
        user=_asker(request),
    )
    return {"job_id": job.id, "status": job.status, "kind": job.kind, "weight_mb": weight,
            "pages": Plan(spec).total}


@router.get("/compare-reports/{job_id}")
def compare_report_file(request: Request, job_id: str):
    """The PDF a finished report job made (``POST .../compare-report-job``), as a
    download.  Held for ten minutes after it is made, like every finished job;
    a signed-in Viking user must be allowed the volume it describes."""
    job = request.app.state.mesh_jobs.get(job_id)
    if job is None or job.kind != "report":
        raise HTTPException(status_code=404, detail="No such report (it may have expired, or "
                            "the server restarted): ask for it again")
    _require_volume(request, str(job.key[1]))
    if job.status != "done":
        raise HTTPException(status_code=409, detail=f"The report is not ready: it is {job.status}")
    report = job.result
    return Response(content=report.pdf, media_type="application/pdf", headers={
        "Content-Disposition": f'attachment; filename="{report.filename}"',
        "Cache-Control": "no-store",
    })


@router.post("/neurons/{source}/{neuron_id}/mesh-diff", response_model=MeshDiffDTO)
def neuron_mesh_diff(request: Request, source: str, neuron_id: int, body: MeshDiffBody):
    """Signed per-vertex distance between two renderings of one neuron."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    if body.both:
        raise HTTPException(
            status_code=400,
            detail="both ways is a job's result: POST mesh-diff-job (this route returns mesh A only)")
    if body.copy_b:
        raise HTTPException(
            status_code=400,
            detail="a second copy is a job's measurement: POST mesh-diff-job "
                   "(this route holds both renderings to the copy named by ?copy=)")
    if body.sign != "normal":
        # The enclosure test adds 430 to 790 MB and several seconds to a
        # 200,000-vertex difference (more on a cell that is long in Z), and
        # this route holds neither the memory gate nor a job's progress: a
        # few of them at once would be the request-thread 504 the jobs exist
        # to remove.
        raise HTTPException(
            status_code=400,
            detail=f"sign {body.sign!r} is a job's measurement: POST mesh-diff-job "
                   "(this route signs by the normal only)")
    try:
        return svc.mesh_diff(
            neuron_id,
            src,
            options_a=body.a.model_dump(),
            options_b=body.b.model_dump(),
            samples=body.samples,
            sign=body.sign,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/neurons/{source}/{neuron_id}/mesh-deviation", response_model=DeviationMapDTO)
def neuron_mesh_deviation(request: Request, source: str, neuron_id: int,
                          body: MeshOptionsBody):
    """One rendering against the cell's annotations, per vertex and per rim point."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.mesh_deviation(neuron_id, src, options=body.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/neurons/{source}/{neuron_id}/synapses/{synapse_type}/mesh",
            response_model=MeshDTO)
def synapse_mesh(request: Request, source: str, neuron_id: int, synapse_type: str,
                 radius_um: float = Query(0.5, gt=0),
                 shape: str = Query("circle", pattern="^(circle|oval)$"),
                 ipl_flatten: bool = False, ipl_method: IplMethod = "column",
                 ipl_flatten_by: IplFlattenBy = "volume",
                 ipl_grid: str = Query("volume", pattern=IPL_GRID_PATTERN)):
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.synapse_mesh(
            neuron_id, src, synapse_type, radius_um=radius_um, shape=shape,
            ipl_flatten=ipl_flatten, ipl_method=ipl_method, ipl_flatten_by=ipl_flatten_by,
            ipl_grid=ipl_grid,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/neurons/{source}/{neuron_id}/closed-curves",
            response_model=list[ClosedCurveDTO])
def closed_curves(request: Request, source: str, neuron_id: int,
                  z_section: int | None = None,
                  spline_points: int | None = Query(None, ge=1, le=1000)):
    """The cell's outlines, sent as the service keeps them: already JSON
    (:meth:`~sbfsem.service.facade.SbfsemService.closed_curves_json`)."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    body = svc.closed_curves_json(neuron_id, src, z_section=z_section, spline_points=spline_points)
    return Response(content=body, media_type="application/json")


@router.get("/neurons/{source}/{neuron_id}/closed-curves/mesh", response_model=MeshDTO)
def closed_curve_mesh(request: Request, source: str, neuron_id: int,
                      thickness_um: float | None = None):
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return svc.cone_outline_mesh(neuron_id, src, thickness_um=thickness_um)


# -- analyses --------------------------------------------------------------
@router.get("/neurons/{source}/{neuron_id}/stratification", response_model=StratificationDTO)
def stratification(
    request: Request, source: str, neuron_id: int,
    num_bins: int = Query(20, ge=2, le=200),
    include_soma: bool = True,
    omit_outliers: bool = True,
    ipl_margin: float = 0.2,
    ipl_method: IplMethod = "column",
):
    """The cell's IPL stratification.  ``ipl_method``: depth measured along Z
    (``column``, MATLAB's, the API's default) or along the layers' normals
    (``normal``, the viewer's)."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.stratification(
            neuron_id, src, num_bins=num_bins, include_soma=include_soma,
            omit_outliers=omit_outliers, ipl_margin=ipl_margin, ipl_method=ipl_method,
        )
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


class StrataExportCell(BaseModel):
    """One cell of a Stratification export: which copy, and how the chart names and colors it."""

    source: str
    id: int = Field(gt=0, le=MAX_CELL_ID)
    copy_tag: str | None = Field(None, max_length=200)
    label: str = Field("", max_length=120)
    color: str = Field("#4c78a8", pattern=r"^#[0-9a-fA-F]{6}$")


class StrataExportBody(BaseModel):
    """The Stratification tab's chart as the page draws it: its cells and settings."""

    cells: list[StrataExportCell] = Field(min_length=1, max_length=50)
    num_bins: int = Field(20, ge=2, le=200)
    include_soma: bool = True
    omit_outliers: bool = True
    ipl_margin: float = Field(0.2, ge=0.0, le=1.0)
    tick_pct: float = Field(20.0, ge=1.0, le=100.0)
    #: How the depths are measured: along Z (MATLAB's) or along the layers' normals.
    ipl_method: IplMethod = "column"
    #: The PDF only: the statistics and binned counts, and each annotation's depth, on the pages after the chart.
    statistics: bool = True
    annotations: bool = False


def _strata_export(request: Request, body: StrataExportBody):
    """The cells and settings of a Stratification export, read from the copies the page names."""
    from sbfsem import __version__
    from sbfsem.core.volumes import Volumes
    from sbfsem.export.stratification import StrataCell, StrataSettings

    svc = service(request)
    # Every volume first: a body naming one the account may not open reads nothing.
    sources = [_source(cell.source) for cell in body.cells]
    for src in dict.fromkeys(sources):
        _require_volume(request, src)
    cells = []
    for cell, src in zip(body.cells, sources, strict=True):
        with requested_copy(cell.copy_tag):
            try:
                result, table = svc.stratification_tables(
                    cell.id, src, num_bins=body.num_bins, include_soma=body.include_soma,
                    omit_outliers=body.omit_outliers, ipl_margin=body.ipl_margin,
                    ipl_method=body.ipl_method)
            except NeuronNotLoadedError as exc:
                raise HTTPException(status_code=404, detail=str(exc)) from exc
            except (ValueError, FileNotFoundError) as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
        cells.append(StrataCell(name=f"c{cell.id}", label=cell.label or f"c{cell.id}",
                                volume=Volumes.from_str(src).display_name, color=cell.color,
                                result=result, annotations=table))
    settings = StrataSettings(num_bins=body.num_bins, include_soma=body.include_soma,
                              omit_outliers=body.omit_outliers, ipl_margin=body.ipl_margin,
                              tick_pct=body.tick_pct, method=body.ipl_method, version=__version__,
                              made=datetime.now(UTC))
    names = "-".join(c.name for c in cells[:4]) + ("-and-more" if len(cells) > 4 else "")
    return cells, settings, f"stratification-{names}"


@router.post("/stratification/export.pdf")
def stratification_export_pdf(request: Request, body: StrataExportBody):
    """The Stratification chart as a vector PDF, with ``statistics`` and
    ``annotations`` the data on the pages after it (``sbfsem.export.stratification``)."""
    from sbfsem.export.stratification import PDF_MAX_ANNOTATION_ROWS, stratification_pdf

    cells, settings, name = _strata_export(request, body)
    rows = sum(len(c.annotations) for c in cells)
    if body.annotations and rows > PDF_MAX_ANNOTATION_ROWS:
        raise HTTPException(status_code=400, detail=(
            f"every annotation's depth would be {rows:,} rows, and the PDF takes at most "
            f"{PDF_MAX_ANNOTATION_ROWS:,}; the Excel workbook (Data .xlsx) has them all"))
    data = stratification_pdf(cells, settings, statistics=body.statistics, annotations=body.annotations)
    return Response(data, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{name}.pdf"'})


@router.post("/stratification/export.xlsx")
def stratification_export_xlsx(request: Request, body: StrataExportBody):
    """The Stratification chart's data as an Excel workbook: a Summary sheet with a
    column per cell, and a sheet per cell with every annotation's depth."""
    from sbfsem.export.stratification import stratification_xlsx

    cells, settings, name = _strata_export(request, body)
    data = stratification_xlsx(cells, settings)
    return Response(data, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": f'attachment; filename="{name}.xlsx"'})


@router.get("/neurons/{source}/{neuron_id}/synapse-stratification/{synapse_type}",
            response_model=StratificationDTO)
def synapse_stratification(request: Request, source: str, neuron_id: int,
                           synapse_type: str, num_bins: int = Query(25, ge=2, le=200),
                           ipl_method: IplMethod = "column"):
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.synapse_stratification(neuron_id, src, synapse_type, num_bins=num_bins,
                                          ipl_method=ipl_method)
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


#: Location IDs where a person says a cell's axon starts: digits, commas, spaces.
_AXON = r"^[\d,\s]*$"
_MAX_AXON_STARTS = 50


def _axon(text: str) -> list[int]:
    starts = [int(part) for part in re.split(r"[,\s]+", text or "") if part]
    if len(starts) > _MAX_AXON_STARTS:
        raise HTTPException(status_code=400,
                            detail=f"at most {_MAX_AXON_STARTS} axon starts, not {len(starts)}")
    return starts


@router.get("/neurons/{source}/{neuron_id}/hull", response_model=HullDTO)
def hull(request: Request, source: str, neuron_id: int,
         axon: str = Query("", max_length=1000, pattern=_AXON)):
    """The dendritic field's convex hull in XY.  ``axon`` lists the Location
    IDs where the cell's axon starts; it and everything beyond it (away from
    the soma) is left out."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.dendritic_field_hull(neuron_id, src, axon=_axon(axon))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


_BRANCH_FILES = {
    "csv": "text/csv; charset=utf-8",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    **{f"{kind}.{ext}": media for kind in ("sholl", "topdown", "lengths")
       for ext, media in (("png", "image/png"), ("pdf", "application/pdf"),
                          ("svg", "image/svg+xml"))},
}


@router.get("/neurons/{source}/{neuron_id}/branches", response_model=BranchesDTO)
def branches(request: Request, source: str, neuron_id: int,
             axon: str = Query("", max_length=1000, pattern=_AXON),
             sholl_step_um: float = Query(5.0, ge=0.5, le=100.0),
             sholl_mode: str = Query("plane", pattern="^(plane|sphere)$"),
             figures: bool = True, tables: bool = True):
    """Segments between branch points, centrifugal and Strahler orders, Sholl's
    count (circles in the section plane, or spheres, ``sholl_step_um`` apart), the
    soma's shape and volume, each primary dendrite's diameter, and the shape of
    the dendritic field and of each kind of synapse's.  ``axon`` lists where
    the axon starts (Location IDs); it is left out of the summary, Sholl and the
    field.  ``tables=false`` answers with the summary alone."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.branches(neuron_id, src, axon=_axon(axon), sholl_step_um=sholl_step_um,
                            sholl_mode=sholl_mode, figures=figures, tables=tables)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/neurons/{source}/{neuron_id}/branches.{fmt}")
def branches_file(request: Request, source: str, neuron_id: int, fmt: str,
                  axon: str = Query("", max_length=1000, pattern=_AXON),
                  sholl_step_um: float = Query(5.0, ge=0.5, le=100.0),
                  sholl_mode: str = Query("plane", pattern="^(plane|sphere)$")):
    """The segment table (``csv``), every table (``xlsx``) or a figure
    (``sholl``, ``topdown`` or ``lengths`` as ``.png``, ``.pdf`` or ``.svg``)."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    media = _BRANCH_FILES.get(fmt)
    if media is None:
        raise HTTPException(status_code=400, detail=f"format must be one of {sorted(_BRANCH_FILES)}")
    try:
        body = svc.branches_file(neuron_id, src, fmt, axon=_axon(axon),
                                 sholl_step_um=sholl_step_um, sholl_mode=sholl_mode)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    # The volume travels with the ID (ground rule 11).
    stem = "branches" if fmt in ("csv", "xlsx") else f"branches-{fmt.partition('.')[0]}"
    filename = f"c{neuron_id}-{src}-{stem}.{fmt.rpartition('.')[2]}"
    return Response(content=body, media_type=media,
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@router.get("/neurons/{source}/{neuron_id}/ie-ratio", response_model=IERatioDTO)
def ie_ratio(request: Request, source: str, neuron_id: int):
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return svc.ie_ratio(neuron_id, src)


@router.get("/neurons/{source}/{neuron_id}/annotators", response_model=AnnotatorsDTO)
def neuron_annotators(request: Request, source: str, neuron_id: int,
                      tolerance_s: float = Query(3600.0, ge=0, le=31_536_000)):
    """Who annotated this cell, and what share of it each of them holds now.

    Live from Viking, cell and child structures together.  ``tolerance_s`` is
    how long after an annotation was created it may still be written without
    the write counting as a revision (default one hour).  Viking keeps only
    the last writer of an annotation, so the shares are of the record as it
    stands, not of the work that went into it.
    """
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.annotators(neuron_id, src, tolerance_s=tolerance_s)
    except ODataError as exc:
        raise HTTPException(status_code=502,
                            detail=f"Viking query failed: {exc}") from exc


@router.get("/neurons/{source}/{neuron_id}/skeleton/check", response_model=SkeletonCheckDTO)
def skeleton_check(request: Request, source: str, neuron_id: int):
    """Loops, fragments, jumps, hairpins, spikes, spokes and stubs of the
    cell's annotation graph, each addressed by Viking Location IDs."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return svc.skeleton_check(neuron_id, src)


# -- completeness, the synapse check and the NEURON export (2.136.0; the analysis plan's D4, D2, D5) --
def _viking_call(call):
    """``call()``, Viking's failures as 502 and refusals as 400."""
    try:
        return call()
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/neurons/{source}/{neuron_id}/completeness")
def completeness(request: Request, source: str, neuron_id: int) -> dict:
    """How the cell's tips end (Terminal, OffEdge or open) and what each synapse is
    attached to: a partner with its soma in the volume, one without, or nothing."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return _viking_call(lambda: svc.completeness(neuron_id, src))


@router.get("/neurons/{source}/{neuron_id}/completeness/{name}")
def completeness_file(request: Request, source: str, neuron_id: int, name: str):
    """``tips.csv``, ``synapses.csv`` or ``xlsx``."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    data, media, filename = _viking_call(lambda: svc.completeness_file(neuron_id, src, name))
    return Response(content=data, media_type=media,
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})


def _synapse_check(request: Request, source: str, neuron_id: int, min_sections: int, max_gap_um: float,
                   duplicate_um: float):
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return _viking_call(lambda: svc.synapse_check(neuron_id, src, min_sections=min_sections,
                                                  max_gap_um=max_gap_um, duplicate_um=duplicate_um))


@router.get("/neurons/{source}/{neuron_id}/synapse-check")
def synapse_check(request: Request, source: str, neuron_id: int,
                  min_sections: int = Query(2, ge=1, le=20),
                  max_gap_um: float = Query(1.0, gt=0, le=50),
                  duplicate_um: float = Query(0.1, gt=0, le=5)) -> dict:
    """The cell's synapses to look at again, a row per synapse and problem: drawn in
    fewer than ``min_sections`` sections, none of its annotations within ``max_gap_um``
    of the cell's, another synapse to the same partner within ``duplicate_um``, or
    linked to no partner."""
    from sbfsem.analysis.completeness import CHECK_KINDS
    from sbfsem.service.facade import _records

    check = _synapse_check(request, source, neuron_id, min_sections, max_gap_um, duplicate_um)
    return {"synapses": check.synapses, "thresholds": check.thresholds, "counts": check.counts(),
            "flagged": check.flagged(), "kinds": CHECK_KINDS, "rows": _records(check.rows)}


@router.get("/neurons/{source}/{neuron_id}/synapse-check.csv")
def synapse_check_csv(request: Request, source: str, neuron_id: int,
                      min_sections: int = Query(2, ge=1, le=20),
                      max_gap_um: float = Query(1.0, gt=0, le=50),
                      duplicate_um: float = Query(0.1, gt=0, le=5)):
    check = _synapse_check(request, source, neuron_id, min_sections, max_gap_um, duplicate_um)
    name = f"c{neuron_id}-{_source(source)}-synapse-check.csv"
    return Response(content=check.rows.to_csv(index=False).encode("utf-8"), media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.get("/neurons/{source}/{neuron_id}/hoc/{name}")
def hoc_file(request: Request, source: str, neuron_id: int, name: str,
             axon: str = Query("", max_length=1000, pattern=_AXON),
             placement: str = Query("annotation", pattern="^(annotation|segment)$")):
    """The cell as NEURON's ``.hoc`` (``name`` ``hoc``): a section per segment
    between branch points, ``axon[i]`` past ``axon``; or each synapse's section and
    position along it (``synapses.csv``)."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    data, media, filename = _viking_call(
        lambda: svc.hoc_file(neuron_id, src, name, axon=_axon(axon), placement=placement))
    return Response(content=data, media_type=media,
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@router.get("/neurons/{source}/{neuron_id}/shift-summary", response_model=ShiftSummaryDTO)
def shift_summary(request: Request, source: str, neuron_id: int,
                  pair: str = Query("correction", pattern="^(correction|transforms|both)$")):
    """How far Viking's section correction and the volume's current transforms
    moved the cell's annotations, and whether the links across sections agree
    better afterwards.  Answers from the copy of the cell named by ``?copy=``.

    ``pair`` is the move the link verdict and the coherent sections are about:
    ``correction`` (registered to corrected, the default), ``transforms``
    (stored to registered) or ``both`` (stored to corrected).
    """
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return svc.shift_summary(neuron_id, src, pair)


@router.get("/neurons/{source}/{neuron_id}/damaged-sections", response_model=DamagedSectionsDTO)
def damaged_sections(request: Request, source: str, neuron_id: int):
    """The damaged sections of the cell's volume (Viking's ``CorrectionSet.damaged_z``:
    the sections its slice-to-volume registration was built without) and the ones
    the cell crosses, with an annotation on it or a link over it, for the copy
    named by ``?copy=``.  ``listed`` false says why in ``note``.  The viewer asks
    only while *Mark damaged sections* is ticked.
    """
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return svc.damaged_sections(neuron_id, src)


@router.get("/neurons/{source}/{neuron_id}/registration-quality", response_model=RegistrationQualityDTO)
def registration_quality(request: Request, source: str, neuron_id: int):
    """How the copy of the cell named by ``?copy=`` (a registration) lines it up, and what
    it does to what each section image shows: the moves, the link steps at its positions,
    the sections that moved as one, the change of the offsets between two of the cell's
    annotations on one section and between each synapse and the cell, and the curve fit's
    pulls (``tools/registration_quality.py`` asks it of every registration of many cells).
    """
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return svc.registration_quality(neuron_id, src)


@router.get("/neurons/{source}/{neuron_id}/correction-pulls", response_model=CorrectionPullsDTO)
def correction_pulls(request: Request, source: str, neuron_id: int,
                     ratio: float = Query(PULL_DEFAULT_RATIO, ge=PULL_MIN_RATIO, le=PULL_MAX_RATIO,
                                          description="How many times wider the linked annotation "
                                                      "must be")):
    """The annotations Viking's curve fit pulled toward a much wider linked one in
    this cell, and the traced outlines it moved off the outlines linked to them:
    its rows of ``GET /correction-log``, for the copy named by
    ``?copy=``.  A copy loaded without a section correction is ``off``, not checked.
    """
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return svc.correction_pulls(neuron_id, src, ratio)


@router.get("/neurons/{source}/{neuron_id}/morphometrics", response_model=MorphometricsDTO)
def morphometrics(request: Request, source: str, neuron_id: int,
                  soma_fraction: float = Query(0.8, gt=0, le=1),
                  bracket: bool = Query(
                      False,
                      description="Also compute length_floor_um and "
                                  "length_floor_by_radius_um: the shortest path through "
                                  "every annotation (seconds on a large cell)")):
    """Cable length (3-D and in-plane), longest path from the soma, branch
    points, tips and extent of the cell's traced skeleton."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return svc.morphometrics(neuron_id, src, soma_fraction=soma_fraction, bracket=bracket)


@router.get("/neurons/{source}/{neuron_id}/surface-area", response_model=AnalysisResultDTO)
def surface_area(request: Request, source: str, neuron_id: int):
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return svc.surface_area(neuron_id, src)


@router.get("/neurons/{source}/{neuron_id}/dendrite-diameter",
            response_model=DendriteDiameterDTO)
def dendrite_diameter(request: Request, source: str, neuron_id: int,
                      bin_width: float = Query(5.0, ge=0.05, le=1000)):
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.dendrite_diameter(neuron_id, src, bin_width=bin_width)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/neurons/{source}/{neuron_id}/tortuosity", response_model=AnalysisResultDTO)
def tortuosity(request: Request, source: str, neuron_id: int,
               location_a: int = Query(...), location_b: int = Query(...),
               dim: int = Query(2, ge=2, le=3)):
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.tortuosity(neuron_id, src, location_a, location_b, dim)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/neurons/{source}/{neuron_id}/open-ended", response_model=AnalysisResultDTO)
def open_ended(request: Request, source: str, neuron_id: int,
               include_off_edge: bool = True, include_terminal: bool = False):
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return svc.open_ended_branches(
        neuron_id, src, include_off_edge=include_off_edge, include_terminal=include_terminal
    )


@router.get("/neurons/{source}/{neuron_id}/synapse-soma-distance/{synapse_type}",
            response_model=AnalysisResultDTO)
def synapse_soma_distance(request: Request, source: str, neuron_id: int, synapse_type: str):
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    return svc.synapse_soma_distance(neuron_id, src, synapse_type)


# -- synapse distances -----------------------------------------------------
_DISTANCE_METRICS = "^(path|path_smoothed|radial|straight)$"
_DISTANCE_GROUPS = "^(type|partner_class|partner|type_partner_class|type_partner)$"
_DISTANCE_FILES = {
    "csv": "text/csv; charset=utf-8",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "box.png": "image/png", "box.pdf": "application/pdf", "box.svg": "image/svg+xml",
    "topdown.png": "image/png", "topdown.pdf": "application/pdf", "topdown.svg": "image/svg+xml",
}
_HEX_COLOR = re.compile(r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")
#: A person's groups: at most this many, and this many IDs in all.
_MAX_GROUPS, _MAX_GROUP_IDS, _MAX_COLORS = 200, 20_000, 2_000


def _references(reference: str) -> list[str]:
    items = [r.strip() for r in reference.split(",") if r.strip()]
    if not items or len(items) > 12:
        raise HTTPException(status_code=400, detail="reference: one to twelve of soma, "
                            "first_branch or a Location ID, separated by commas")
    return items


class SynapseDistanceGroupBody(BaseModel):
    """One group a person names: its name and the Structure IDs in it (synapses of
    the cell, or partner cells: every synapse linked to one)."""

    name: str = Field(min_length=1, max_length=120)
    ids: list[int] = Field(default_factory=list)


class SynapseDistanceBody(BaseModel):
    """The GET routes' parameters, plus a person's groups and colors (too long for a link)."""

    reference: str = Field("soma", max_length=200)
    placement: str = Field("annotation", pattern="^(annotation|segment)$")
    metric: str = Field("path", pattern=_DISTANCE_METRICS)
    group_by: str = Field("type", pattern=_DISTANCE_GROUPS[:-2] + "|group)$")
    at: str | None = Field(None, pattern=r"^(soma|first_branch|\d{1,12})$")
    downstream_only: bool = True
    min_branch_um: float = Field(5.0, ge=0.0, le=1000.0)
    figures: bool = True
    groups: list[SynapseDistanceGroupBody] = Field(default_factory=list, max_length=_MAX_GROUPS)
    #: Group name -> ``#rgb`` or ``#rrggbb``, for any grouping's groups.
    colors: dict[str, str] = Field(default_factory=dict)
    #: The synapses in no named group as a last group, ``(in no group)``.
    show_ungrouped: bool = False
    ipl_method: str = Field("column", pattern="^(column|normal)$")

    def checked(self) -> tuple[list[tuple[str, list[int]]], dict[str, str]]:
        """The groups as (name, IDs) and the colors, or a 400 saying what is wrong."""
        if sum(len(g.ids) for g in self.groups) > _MAX_GROUP_IDS:
            raise HTTPException(status_code=400, detail=f"groups: at most {_MAX_GROUP_IDS:,} IDs in all")
        if len(self.colors) > _MAX_COLORS:
            raise HTTPException(status_code=400, detail=f"colors: at most {_MAX_COLORS:,}")
        bad = [f"{k}: {v}" for k, v in self.colors.items()
               if len(k) > 200 or not _HEX_COLOR.match(str(v))]
        if bad:
            raise HTTPException(status_code=400,
                                detail="colors must be #rgb or #rrggbb: " + "; ".join(bad[:5]))
        if any(i <= 0 for g in self.groups for i in g.ids):
            raise HTTPException(status_code=400, detail="groups: IDs are positive Structure IDs")
        return [(g.name, list(g.ids)) for g in self.groups], dict(self.colors)


def _distance_report(request: Request, source: str, neuron_id: int, *, reference: str, at,
                     **options) -> SynapseDistancesDTO:
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.synapse_distance_report(neuron_id, src, references=_references(reference),
                                           at=at, **options)
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def _distance_file(request: Request, source: str, neuron_id: int, fmt: str, *, reference: str,
                   at, **options) -> Response:
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    media = _DISTANCE_FILES.get(fmt)
    if media is None:
        raise HTTPException(status_code=400, detail=f"format must be one of {sorted(_DISTANCE_FILES)}")
    try:
        body = svc.synapse_distance_file(neuron_id, src, fmt, references=_references(reference),
                                         at=at, **options)
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    # The volume travels with the ID (ground rule 11).
    stem = {"csv": "synapse-distances", "xlsx": "synapse-distances"}.get(
        fmt, f"synapse-distances-{fmt.partition('.')[0]}")
    ext = fmt.rpartition(".")[2]
    filename = f"c{neuron_id}-{src}-{stem}.{ext}"
    return Response(content=body, media_type=media,
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@router.get("/neurons/{source}/{neuron_id}/synapse-distances", response_model=SynapseDistancesDTO)
def synapse_distances(
    request: Request, source: str, neuron_id: int,
    reference: str = Query("soma", max_length=200),
    placement: str = Query("annotation", pattern="^(annotation|segment)$"),
    metric: str = Query("path", pattern=_DISTANCE_METRICS),
    group_by: str = Query("type", pattern=_DISTANCE_GROUPS),
    at: str | None = Query(None, pattern=r"^(soma|first_branch|\d{1,12})$"),
    downstream_only: bool = True,
    min_branch_um: float = Query(5.0, ge=0.0, le=1000.0),
    figures: bool = True,
    ipl_method: str = Query("column", pattern="^(column|normal)$"),
):
    """How far each synapse is from the soma, the first branch point or a Location ID.

    ``reference`` lists the points (``soma``, ``first_branch``, Location IDs of
    the cell); ``at`` names the one the groups and figures are for (the first
    by default).  ``placement=annotation`` is MATLAB's (the nearest annotation
    center); the web app asks for ``segment``.  Partners are Viking's now.
    A person's own groups and colors go in the POST form of this route.
    """
    return _distance_report(request, source, neuron_id, reference=reference, at=at,
                            placement=placement, metric=metric, group_by=group_by,
                            downstream_only=downstream_only, min_branch_um=min_branch_um,
                            figures=figures, ipl_method=ipl_method)


@router.post("/neurons/{source}/{neuron_id}/synapse-distances", response_model=SynapseDistancesDTO)
def synapse_distances_named(request: Request, source: str, neuron_id: int,
                            body: SynapseDistanceBody):
    """The GET route's answer, with a person's groups (``group_by=group``: a
    name and the synapse or partner cell IDs in each) and colors (group name
    -> ``#rrggbb``, for any grouping)."""
    groups, colors = body.checked()
    return _distance_report(request, source, neuron_id, reference=body.reference, at=body.at,
                            placement=body.placement, metric=body.metric, group_by=body.group_by,
                            downstream_only=body.downstream_only, min_branch_um=body.min_branch_um,
                            figures=body.figures, groups=groups, colors=colors,
                            show_ungrouped=body.show_ungrouped, ipl_method=body.ipl_method)


@router.get("/neurons/{source}/{neuron_id}/synapse-distances.{fmt}")
def synapse_distances_file(
    request: Request, source: str, neuron_id: int, fmt: str,
    reference: str = Query("soma", max_length=200),
    placement: str = Query("annotation", pattern="^(annotation|segment)$"),
    metric: str = Query("path", pattern=_DISTANCE_METRICS),
    group_by: str = Query("type", pattern=_DISTANCE_GROUPS),
    at: str | None = Query(None, pattern=r"^(soma|first_branch|\d{1,12})$"),
    downstream_only: bool = True,
    min_branch_um: float = Query(5.0, ge=0.0, le=1000.0),
    ipl_method: str = Query("column", pattern="^(column|normal)$"),
):
    """The table (``csv``, ``xlsx``) or a figure (``box.png|pdf|svg``, ``topdown.png|pdf|svg``)."""
    return _distance_file(request, source, neuron_id, fmt, reference=reference, at=at,
                          placement=placement, metric=metric, group_by=group_by,
                          downstream_only=downstream_only, min_branch_um=min_branch_um,
                          ipl_method=ipl_method)


@router.post("/neurons/{source}/{neuron_id}/synapse-distances.{fmt}")
def synapse_distances_named_file(request: Request, source: str, neuron_id: int, fmt: str,
                                 body: SynapseDistanceBody):
    """The GET file route's answer, with a person's groups and colors."""
    groups, colors = body.checked()
    return _distance_file(request, source, neuron_id, fmt, reference=body.reference, at=body.at,
                          placement=body.placement, metric=body.metric, group_by=body.group_by,
                          downstream_only=body.downstream_only, min_branch_um=body.min_branch_um,
                          groups=groups, colors=colors, show_ungrouped=body.show_ungrouped,
                          ipl_method=body.ipl_method)


# -- linked neurons --------------------------------------------------------
@router.get("/neurons/{source}/{neuron_id}/linked-neurons", response_model=LinkedNeuronsDTO)
def linked_neurons(request: Request, source: str, neuron_id: int,
                   order: str = Query("neuron", pattern="^(neuron|type)$"),
                   refresh: bool = False,
                   ipl_method: str = Query("column", pattern="^(column|normal)$")):
    """The ``getAllLinkedNeurons`` table: every synapse and its partner.

    ``order=neuron`` is the MATLAB function's own ordering (by partner);
    ``order=type`` is the lab's ``getAllLinkedNeurons_sorted`` ordering (by
    synapse type, label, partner, synapse).  ``refresh`` re-asks Viking.
    Each row's IPL depth is measured by ``ipl_method`` (``column``, MATLAB's,
    or ``normal``), blank in a volume without boundary markers.
    """
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.linked_neurons_report(neuron_id, src, order=order, refresh=refresh,
                                         ipl_method=ipl_method)
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc


@router.get("/neurons/{source}/{neuron_id}/linked-neurons.{fmt}")
def linked_neurons_file(request: Request, source: str, neuron_id: int, fmt: str,
                        order: str = Query("neuron", pattern="^(neuron|type)$"),
                        ipl_method: str = Query("column", pattern="^(column|normal)$")):
    """The same table as a download: ``csv`` or ``xlsx``, with ``IPLDepth_pct`` last."""
    from sbfsem.network.links import links_to_csv, links_to_xlsx

    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    if fmt not in ("csv", "xlsx"):
        raise HTTPException(status_code=400, detail="format must be csv or xlsx")
    try:
        table = svc.linked_neurons_table(neuron_id, src, order=order, ipl_method=ipl_method)
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc
    # The volume travels with the ID (ground rule 11): c74420 is a different
    # cell in every volume, so the file says which one it describes.
    filename = f"c{neuron_id}-{src}-linked-neurons.{fmt}"
    if fmt == "csv":
        body: bytes = links_to_csv(table).encode("utf-8")
        media = "text/csv; charset=utf-8"
    else:
        body = links_to_xlsx(table, sheet_name=f"c{neuron_id} {src}")
        media = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    return Response(
        content=body, media_type=media,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# -- input and output composition --------------------------------------------
_COMPOSITION_FILES = {
    "csv": "text/csv; charset=utf-8",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "bar.png": "image/png", "bar.pdf": "application/pdf", "bar.svg": "image/svg+xml",
    "pie.png": "image/png", "pie.pdf": "application/pdf", "pie.svg": "image/svg+xml",
}
_COMPOSITION_GROUPS = "^(class|label|partner|type|group|stratum)$"
_IPL_METHODS = "^(column|normal)$"
#: A label map: at most this many labels, each label and class at most this long.
_MAX_LABELS, _MAX_LABEL_CHARS, _MAX_CLASS_CHARS = 2_000, 200, 80
_MAX_COMPARED = 50


def _checked_label_map(label_map: dict[str, str]) -> dict[str, str]:
    if len(label_map) > _MAX_LABELS:
        raise HTTPException(status_code=400, detail=f"label_map: at most {_MAX_LABELS:,} labels")
    long = [k for k, v in label_map.items()
            if len(k) > _MAX_LABEL_CHARS or len(str(v)) > _MAX_CLASS_CHARS]
    if long:
        raise HTTPException(status_code=400, detail=f"label_map: a label is at most {_MAX_LABEL_CHARS} "
                            f"characters and a class {_MAX_CLASS_CHARS}: {long[0][:60]!r}")
    return dict(label_map)


def _checked_colors(colors: dict[str, str]) -> dict[str, str]:
    if len(colors) > _MAX_COLORS:
        raise HTTPException(status_code=400, detail=f"colors: at most {_MAX_COLORS:,}")
    bad = [f"{k}: {v}" for k, v in colors.items() if len(k) > 200 or not _HEX_COLOR.match(str(v))]
    if bad:
        raise HTTPException(status_code=400, detail="colors must be #rgb or #rrggbb: " + "; ".join(bad[:5]))
    return dict(colors)


class CompositionBody(BaseModel):
    """The GET route's parameters, plus a person's label map, groups and colors."""

    group_by: str = Field("class", pattern=_COMPOSITION_GROUPS)
    ipl_method: str = Field("column", pattern=_IPL_METHODS)
    #: Partner label -> class (``"S-ON": "BC"``), matched without regard to case or spacing.
    label_map: dict[str, str] = Field(default_factory=dict)
    groups: list[SynapseDistanceGroupBody] = Field(default_factory=list, max_length=_MAX_GROUPS)
    colors: dict[str, str] = Field(default_factory=dict)
    #: For a figure: the side drawn and the share.
    side: str = Field("input", pattern="^(input|output|other|glial)$")
    share: str = Field("Share_pct", pattern="^(Share_pct|ShareOfIdentified_pct)$")

    def checked(self) -> dict:
        if sum(len(g.ids) for g in self.groups) > _MAX_GROUP_IDS:
            raise HTTPException(status_code=400, detail=f"groups: at most {_MAX_GROUP_IDS:,} IDs in all")
        if any(i <= 0 for g in self.groups for i in g.ids):
            raise HTTPException(status_code=400, detail="groups: IDs are positive Structure IDs")
        return {
            "group_by": self.group_by, "ipl_method": self.ipl_method,
            "label_map": _checked_label_map(self.label_map),
            "groups": [(g.name, list(g.ids)) for g in self.groups] if self.group_by == "group" else None,
            "colors": _checked_colors(self.colors),
        }


def _composition_call(request: Request, source: str, neuron_id: int, call):
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return call(svc, src)
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def _composition_download(request: Request, source: str, neuron_id: int, fmt: str, *, side: str,
                          share: str, **options) -> Response:
    media = _COMPOSITION_FILES.get(fmt)
    if media is None:
        raise HTTPException(status_code=400, detail=f"format must be one of {sorted(_COMPOSITION_FILES)}")
    body = _composition_call(request, source, neuron_id, lambda svc, src: svc.composition_file(
        neuron_id, src, fmt, side=side, share=share, **options))
    src = _source(source)
    # The volume travels with the ID (ground rule 11).
    kind, _, ext = fmt.rpartition(".")
    stem = "composition" if not kind else f"{side}-composition-{kind}"
    return Response(content=body, media_type=media, headers={
        "Content-Disposition": f'attachment; filename="c{neuron_id}-{src}-{stem}.{ext or fmt}"'})


@router.get("/neurons/{source}/{neuron_id}/composition", response_model=CompositionDTO)
def composition(request: Request, source: str, neuron_id: int,
                group_by: str = Query("class", pattern=_COMPOSITION_GROUPS),
                ipl_method: str = Query("column", pattern=_IPL_METHODS)):
    """What the cell's inputs, outputs and other contacts connect to, by
    partner class (``group_by=class``), label, partner, synapse type or IPL
    stratum: counts, the share of all and of the identified, per synapse type.
    The links and labels are Viking's now.  A label map, a person's groups and
    colors go in the POST form of this route."""
    return _composition_call(request, source, neuron_id, lambda svc, src: svc.composition_report(
        neuron_id, src, group_by=group_by, ipl_method=ipl_method))


@router.post("/neurons/{source}/{neuron_id}/composition", response_model=CompositionDTO)
def composition_named(request: Request, source: str, neuron_id: int, body: CompositionBody):
    """The GET route's answer, with a label map (partner label -> class), a
    person's groups (``group_by=group``) and colors."""
    options = body.checked()
    return _composition_call(request, source, neuron_id, lambda svc, src: svc.composition_report(
        neuron_id, src, **options))


@router.get("/neurons/{source}/{neuron_id}/composition.{fmt}")
def composition_file(request: Request, source: str, neuron_id: int, fmt: str,
                     group_by: str = Query("class", pattern=_COMPOSITION_GROUPS),
                     ipl_method: str = Query("column", pattern=_IPL_METHODS),
                     side: str = Query("input", pattern="^(input|output|other|glial)$"),
                     share: str = Query("Share_pct", pattern="^(Share_pct|ShareOfIdentified_pct)$")):
    """The tables (``csv``: every side; ``xlsx``: a sheet per side, by type, every
    contact, the definitions) or one side's figure (``bar.png|pdf|svg``,
    ``pie.png|pdf|svg``)."""
    return _composition_download(request, source, neuron_id, fmt, side=side, share=share,
                                 group_by=group_by, ipl_method=ipl_method)


@router.post("/neurons/{source}/{neuron_id}/composition.{fmt}")
def composition_named_file(request: Request, source: str, neuron_id: int, fmt: str,
                           body: CompositionBody):
    """The GET file route's answer, with a label map, groups and colors."""
    return _composition_download(request, source, neuron_id, fmt, side=body.side, share=body.share,
                                 **body.checked())


class CompositionCellBody(BaseModel):
    source: str = Field(min_length=1, max_length=120)
    id: int = Field(gt=0)
    #: The copy of the cell the page holds (its ``copy_tag``), as ``?copy=`` names
    #: it for one cell: the IPL depths are where that copy draws the synapses.
    copy_tag: str | None = Field(None, max_length=120, validation_alias="copy")


class CompositionCompareBody(BaseModel):
    """Loaded cells to compare, one side, one grouping, the share."""

    cells: list[CompositionCellBody] = Field(min_length=1, max_length=_MAX_COMPARED)
    side: str = Field("input", pattern="^(input|output|other|glial)$")
    group_by: str = Field("class", pattern="^(class|label|type|stratum)$")
    ipl_method: str = Field("column", pattern=_IPL_METHODS)
    share: str = Field("ShareOfIdentified_pct", pattern="^(Share_pct|ShareOfIdentified_pct)$")
    #: Volume -> label map: a label means something only in its own volume.
    label_maps: dict[str, dict[str, str]] = Field(default_factory=dict)
    colors: dict[str, str] = Field(default_factory=dict)

    def options(self) -> dict:
        return {"side": self.side, "group_by": self.group_by, "ipl_method": self.ipl_method,
                "share": self.share, "colors": _checked_colors(self.colors),
                "label_maps": {k: _checked_label_map(v) for k, v in self.label_maps.items()}}

    def cell_list(self, request: Request) -> list[tuple[str, int, str | None]]:
        """The cells, each volume checked first: a body naming one the account may
        not open reads nothing (as the Stratification export)."""
        cells = [(_source(c.source), int(c.id), c.copy_tag) for c in self.cells]
        for src in dict.fromkeys(src for src, _id, _copy in cells):
            _require_volume(request, src)
        return cells


@router.post("/composition/cells", response_model=CompositionCompareDTO)
def composition_cells(request: Request, body: CompositionCompareBody):
    """Several loaded cells' compositions side by side: each cell's share per
    group, the mean, SD and median over the cells, and the pooled share.  A
    cell not loaded, or that Viking could not answer for, is listed with why."""
    return service(request).composition_compare_report(body.cell_list(request), **body.options())


@router.post("/composition/cells.{fmt}")
def composition_cells_file(request: Request, fmt: str, body: CompositionCompareBody):
    """The comparison as ``csv`` or ``xlsx``."""
    if fmt not in ("csv", "xlsx"):
        raise HTTPException(status_code=400, detail="format must be csv or xlsx")
    try:
        content = service(request).composition_compare_file(body.cell_list(request), fmt, **body.options())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return Response(content=content, media_type=_COMPOSITION_FILES[fmt], headers={
        "Content-Disposition": f'attachment; filename="composition-{body.side}-{len(body.cells)}-cells.{fmt}"'})


# -- connectivity by type (2.107.0) -------------------------------------------
_MAX_TYPE_CELLS = 200
_MAX_TYPE_CONNECTIONS = 50_000
_TYPE_TABLES = "^(pairs|connections|shared|jaccard|cells)$"


class TypeCellRef(BaseModel):
    id: int = Field(gt=0)
    #: The copy of the cell the page holds (its ``copy_tag``).
    copy_tag: str | None = Field(None, max_length=120, validation_alias="copy")


class _TypeOptions(BaseModel):
    source: str = Field(min_length=1, max_length=120)
    group_by: str = Field("class", pattern="^(class|label)$")
    #: A connection has at least this many synapses.
    threshold: int = Field(1, ge=1, le=1000)
    shared_side: str = Field("input", pattern="^(input|output)$")
    #: Shared partners of this group only; every group when empty.
    shared_group: str = Field("", max_length=_MAX_LABEL_CHARS)
    #: The shared partners listed are those of at least this many loaded cells (1: every partner).
    shared_min_cells: int = Field(2, ge=1, le=_MAX_TYPE_CELLS)

    def checked_source(self, request: Request) -> str:
        src = _source(self.source)
        _require_volume(request, src)
        return src


class TypeConnectivityBody(_TypeOptions):
    """A volume's loaded cells, how to group them and the tables' threshold."""

    cells: list[TypeCellRef] = Field(min_length=1, max_length=_MAX_TYPE_CELLS)
    label_map: dict[str, str] = Field(default_factory=dict)


class TypeTablesBody(_TypeOptions):
    """The cells and connections a :class:`TypeConnectivityDTO` gave, sent back for
    the tables at another threshold, side or partner group, or as a file."""

    cells: list[TypeCellDTO] = Field(min_length=1, max_length=_MAX_TYPE_CELLS)
    connections: list[TypeConnectionDTO] = Field(max_length=_MAX_TYPE_CONNECTIONS)
    #: The table a ``csv`` holds.
    table: str = Field("pairs", pattern=_TYPE_TABLES)

    def options(self) -> dict:
        return {"group_by": self.group_by, "threshold": self.threshold,
                "shared_side": self.shared_side, "shared_group": self.shared_group,
                "shared_min_cells": self.shared_min_cells}


@router.post("/connectivity/types", response_model=TypeConnectivityDTO)
def connectivity_types(request: Request, body: TypeConnectivityBody):
    """Connectivity by type among a volume's loaded cells and their partners
    (:mod:`sbfsem.network.type_connectivity`): every connection that touches a
    loaded cell, and at ``threshold`` the type pairs (synapses, connections,
    synapses per connection, connection probability between loaded cells, input
    fraction, convergence, divergence) and the partners the cells share with the
    Jaccard index.  The links and labels are Viking's now; a cell not loaded, or
    that Viking could not answer for, is listed with why."""
    src = body.checked_source(request)
    try:
        return service(request).type_connectivity_report(
            [(c.id, c.copy_tag) for c in body.cells], src, group_by=body.group_by,
            label_map=_checked_label_map(body.label_map), threshold=body.threshold,
            shared_side=body.shared_side, shared_group=body.shared_group,
            shared_min_cells=body.shared_min_cells)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc


@router.post("/connectivity/types/tables", response_model=TypeTablesDTO)
def connectivity_type_tables(request: Request, body: TypeTablesBody):
    """The tables again from the cells and connections the page holds, at another
    threshold, side or partner group: nothing is asked of Viking."""
    src = body.checked_source(request)
    try:
        return service(request).type_tables_report(body.cells, body.connections, src, **body.options())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/connectivity/types/tables.{fmt}")
def connectivity_type_tables_file(request: Request, fmt: str, body: TypeTablesBody):
    """The tables as ``csv`` (``table``: ``pairs``, ``connections``, ``shared``,
    ``jaccard`` or ``cells``) or ``xlsx`` (every one, and what each column is)."""
    src = body.checked_source(request)
    try:
        # The service refuses any format but csv and xlsx.
        content = service(request).type_tables_file(body.cells, body.connections, src, fmt,
                                                    table=body.table, **body.options())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    name = f"{src}-type-connectivity-{body.threshold}" + (f"-{body.table}.csv" if fmt == "csv" else ".xlsx")
    return Response(content=content, media_type=_COMPOSITION_FILES[fmt],
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


# -- gap-junction coupling (2.112.0) -------------------------------------------
_COUPLING_FILES = {
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "net": "text/plain; charset=utf-8",
}


class CouplingBody(BaseModel):
    """A volume's loaded cells and how to group them."""

    source: str = Field(min_length=1, max_length=120)
    cells: list[TypeCellRef] = Field(min_length=1, max_length=_MAX_TYPE_CELLS)
    group_by: str = Field("class", pattern="^(class|label)$")
    label_map: dict[str, str] = Field(default_factory=dict)

    def checked_source(self, request: Request) -> str:
        src = _source(self.source)
        _require_volume(request, src)
        return src

    def options(self) -> dict:
        return {"group_by": self.group_by, "label_map": _checked_label_map(self.label_map)}


@router.post("/connectivity/coupling", response_model=CouplingDTO)
def connectivity_coupling(request: Request, body: CouplingBody):
    """Gap-junction coupling among a volume's loaded cells and their partners
    (:mod:`sbfsem.network.coupling`): each cell's gap junctions and partners, the
    coupled pairs, partners by group with the coupling probability between loaded
    cells, and the coupled clusters.  The links and labels are Viking's now; a
    cell not loaded, or that Viking could not answer for, is listed with why."""
    src = body.checked_source(request)
    try:
        return service(request).coupling_report([(c.id, c.copy_tag) for c in body.cells], src,
                                                **body.options())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc


@router.post("/connectivity/coupling.{fmt}")
def connectivity_coupling_file(request: Request, fmt: str, body: CouplingBody):
    """The coupling as ``xlsx`` (every table, and what each column is) or ``net``
    (the undirected coupling graph, for Pajek)."""
    src = body.checked_source(request)
    try:
        # The service refuses any format but xlsx and net.
        content = service(request).coupling_file([(c.id, c.copy_tag) for c in body.cells], src, fmt,
                                                 **body.options())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc
    name = f"{src}-coupling-{len(body.cells)}-cells.{fmt}"
    return Response(content=content, media_type=_COUPLING_FILES[fmt],
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})



# -- motifs (2.115.0) ----------------------------------------------------------
class MotifsBody(CouplingBody):
    """A volume's loaded cells, how to group them, and how to draw the comparison."""

    threshold: int = Field(1, ge=1, le=1000)
    null: str = Field("swap", pattern="^(swap|pairs)$")
    samples: int = Field(1000, ge=1, le=10_000)
    seed: int = Field(0, ge=0, le=2**31 - 1)
    min_linked: float = Field(0.5, ge=0.0, le=1.0)
    force: bool = False

    def options(self) -> dict:
        return {**super().options(), "threshold": self.threshold, "null": self.null, "samples": self.samples,
                "seed": self.seed, "min_linked": self.min_linked, "force": self.force}


@router.post("/connectivity/motifs", response_model=MotifsDTO)
def connectivity_motifs(request: Request, body: MotifsBody):
    """Motifs among a volume's loaded cells (:mod:`sbfsem.network.motifs`): the
    triad census and reciprocal pairs among them against random networks, the
    feed-forward triads, reciprocal pairs with any partner, and each cell's output
    synapses by their partners.  The links and labels are Viking's now."""
    src = body.checked_source(request)
    try:
        return service(request).motifs_report([(c.id, c.copy_tag) for c in body.cells], src, **body.options())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc


_MAX_MOTIF_CONNECTIONS = 50_000


class MotifTablesBody(BaseModel):
    """The cells and connections a :class:`MotifsDTO` gave, sent back for the
    tables at another threshold, null or number of random networks, or as a file."""

    source: str = Field(min_length=1, max_length=120)
    group_by: str = Field("class", pattern="^(class|label)$")
    cells: list[dict[str, Any]] = Field(min_length=1, max_length=_MAX_TYPE_CELLS)
    connections: list[dict[str, Any]] = Field(max_length=_MAX_MOTIF_CONNECTIONS)
    threshold: int = Field(1, ge=1, le=1000)
    null: str = Field("swap", pattern="^(swap|pairs)$")
    samples: int = Field(1000, ge=1, le=10_000)
    seed: int = Field(0, ge=0, le=2**31 - 1)
    min_linked: float = Field(0.5, ge=0.0, le=1.0)
    force: bool = False
    #: For the workbook: the output synapses' tables as the first answer gave them.
    synapse_partners: list[dict[str, Any]] = Field(default_factory=list, max_length=_MAX_MOTIF_CONNECTIONS)
    partner_sets: list[dict[str, Any]] = Field(default_factory=list, max_length=_MAX_MOTIF_CONNECTIONS)

    def checked_source(self, request: Request) -> str:
        src = _source(self.source)
        _require_volume(request, src)
        return src

    def options(self) -> dict:
        return {"group_by": self.group_by, "threshold": self.threshold, "null": self.null,
                "samples": self.samples, "seed": self.seed, "min_linked": self.min_linked, "force": self.force}


@router.post("/connectivity/motifs/tables", response_model=MotifsDTO)
def connectivity_motif_tables(request: Request, body: MotifTablesBody):
    """The motifs again from the cells and connections the page holds, at another
    threshold, null or number of random networks: nothing is asked of Viking."""
    src = body.checked_source(request)
    try:
        return service(request).motif_tables_report(body.cells, body.connections, src, **body.options())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/connectivity/motifs/tables.{fmt}")
def connectivity_motif_tables_file(request: Request, fmt: str, body: MotifTablesBody):
    """The motifs the page holds as ``xlsx``: every table, and what each column is."""
    src = body.checked_source(request)
    try:
        # The service refuses any format but xlsx.
        content = service(request).motif_tables_file(
            body.cells, body.connections, src, fmt, synapse_partners=body.synapse_partners,
            partner_sets=body.partner_sets, **body.options())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    name = f"{src}-motifs-{len(body.cells)}-cells-{body.threshold}.xlsx"
    return Response(content=content, media_type=_COUPLING_FILES["xlsx"],
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


# -- groups compared (2.104.0) -------------------------------------------------
_MAX_COMPARE_VALUES = 10_000
_COMPARE_FILES = {
    "csv": "text/csv; charset=utf-8",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}


class CompareGroupBody(BaseModel):
    """One group's values for one measure, and who each value is (a cell and its volume)."""

    name: str = Field(min_length=1, max_length=200)
    values: list[float | None] = Field(max_length=_MAX_COMPARE_VALUES)
    members: list[str] = Field(default_factory=list, max_length=_MAX_COMPARE_VALUES)


class CompareMeasureBody(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    groups: list[CompareGroupBody] = Field(min_length=1, max_length=30)


class CompareGroupsBody(BaseModel):
    """Numbers the page measured, by measure and group, to compare (the cell the unit)."""

    measures: list[CompareMeasureBody] = Field(min_length=1, max_length=64)
    unit: str = Field("cell", pattern="^(cell|synapse)$")
    n_boot: int = Field(10_000, ge=100, le=20_000)
    ci: float = Field(95.0, ge=50.0, lt=100.0)
    seed: int = Field(0, ge=0, le=2**31 - 1)

    def checked(self) -> tuple[list, dict]:
        total = sum(len(g.values) for m in self.measures for g in m.groups)
        if total > _MAX_COMPARE_VALUES:
            raise HTTPException(status_code=422,
                                detail=f"{total:,} values: at most {_MAX_COMPARE_VALUES:,} at once")
        measures = [(m.name, [(g.name, g.values, g.members) for g in m.groups])
                    for m in self.measures]
        return measures, {"unit": self.unit, "n_boot": self.n_boot, "ci": self.ci, "seed": self.seed}


@router.post("/stats/compare", response_model=GroupComparisonDTO)
def compare_groups(request: Request, body: CompareGroupsBody):
    """Each measure's groups described and tested: Mann–Whitney U, Welch's t and
    Kolmogorov–Smirnov for each pair, Kruskal–Wallis for three or more, effect sizes
    with bootstrapped intervals, and Holm's correction across the table."""
    measures, options = body.checked()
    try:
        return service(request).compare_groups_report(measures, **options)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/stats/compare.{fmt}")
def compare_groups_file(request: Request, fmt: str, body: CompareGroupsBody,
                        table: str = Query("tests", pattern="^(tests|summary)$")):
    """The comparison as ``csv`` (``?table=tests`` or ``summary``) or ``xlsx`` (both, and About)."""
    if fmt not in _COMPARE_FILES:
        raise HTTPException(status_code=400, detail="format must be csv or xlsx")
    measures, options = body.checked()
    try:
        content = service(request).compare_groups_file(measures, fmt, table=table, **options)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    name = f"compare-groups-{table}.csv" if fmt == "csv" else "compare-groups.xlsx"
    return Response(content=content, media_type=_COMPARE_FILES[fmt],
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


# -- mosaics (2.128.0) ------------------------------------------------------------
class MosaicBody(BaseModel):
    """The cells of one volume a mosaic places (their IDs, or a label to search
    for), the window they were sampled from, and the profile's bins."""

    source: str = Field(min_length=1, max_length=120)
    cells: list[Annotated[int, Field(gt=0)]] | None = Field(default=None, max_length=500)
    label: str | None = Field(default=None, min_length=1, max_length=200)
    exact: bool = False
    #: Each cell's axon starts (Location IDs), by cell ID: left out of its field.
    axon: dict[str, list[Annotated[int, Field(gt=0)]]] = Field(default_factory=dict, max_length=500)
    window: str = Field("somata", pattern="^(somata|fields|polygon)$")
    corners: list[list[float]] | None = Field(default=None, max_length=500)
    bin_width_um: float | None = Field(default=None, gt=0, le=1000)
    num_bins: int | None = Field(default=None, ge=1, le=200)
    samples: int = Field(1000, ge=1, le=10_000)
    seed: int = Field(0, ge=0, le=2**31 - 1)


@router.post("/mosaic-job")
def start_mosaic_job(request: Request, body: MosaicBody):
    """Start the mosaic of a volume's cells (:mod:`sbfsem.analysis.mosaic`): their
    density, nearest neighbors and regularity against random patterns, Voronoi
    domains, the density recovery profile with Rodieck's edge correction, and the
    fields' coverage.  ``cells`` names them, or ``label`` finds them (cells only,
    as Find does).  A job, as loading many cells takes a while: poll
    ``/api/mesh-jobs/{id}``; its result is the answer, and
    ``GET /api/mosaic-files/{id}/{name}`` sends its files."""
    svc = service(request)
    src = _source(body.source)
    _require_volume(request, src)
    if (body.cells is None) == (body.label is None):
        raise HTTPException(status_code=400, detail="Give the cells or a label, one of them")
    if body.window == "polygon" and not body.corners:
        raise HTTPException(status_code=400, detail="A window of corners needs its corners")
    skipped = 0
    if body.label is not None:
        try:
            ids, skipped = svc.mosaic_ids(src, body.label.strip(), exact=body.exact)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except ODataError as exc:
            raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc
        if not ids:
            raise HTTPException(status_code=400, detail=f"No cell's label in {src} matches {body.label!r}")
    else:
        ids = sorted(set(body.cells or []))
    if len(ids) > svc.MOSAIC_MAX_CELLS:
        raise HTTPException(status_code=400, detail=f"{len(ids)} cells match: a mosaic takes at most "
                            f"{svc.MOSAIC_MAX_CELLS}; narrow the label")
    if len(ids) < 3:
        raise HTTPException(status_code=400, detail=f"A mosaic needs at least three cells; {len(ids)} here")
    try:
        axon = {int(k): v for k, v in body.axon.items()}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="axon is by cell ID") from exc
    weight = 100.0 + 2.0 * len(ids)
    what = f"label {body.label!r}" if body.label is not None else f"{len(ids)} cells"

    def run():
        return svc.mosaic(src, ids, axon=axon, window=body.window, corners=body.corners,
                          bin_width_um=body.bin_width_um, num_bins=body.num_bins, samples=body.samples,
                          seed=body.seed, label=body.label or "", exact=body.exact, skipped_types=skipped)

    job = request.app.state.mesh_jobs.submit(
        ("mosaic", src, uuid.uuid4().hex), run, weight_mb=weight,
        kind="mosaic", label=f"{src} mosaic, {what}", user=_asker(request),
    )
    return {"job_id": job.id, "status": job.status, "kind": job.kind, "weight_mb": weight,
            "cells": len(ids), "skipped_types": skipped}


@router.get("/mosaic-files/{job_id}/{name}")
def mosaic_file(request: Request, job_id: str, name: str):
    """A file of a finished mosaic job: ``cells.csv``, ``profile.csv``, ``xlsx``,
    ``map.svg`` or ``profile.svg``.  Held for ten minutes after it is made, like
    every finished job; a signed-in Viking user must be allowed its volume."""
    job = request.app.state.mesh_jobs.get(job_id)
    if job is None or job.kind != "mosaic":
        raise HTTPException(status_code=404, detail="No such mosaic (it may have expired, or the server "
                            "restarted): run it again")
    _require_volume(request, str(job.key[1]))
    if job.status != "done":
        raise HTTPException(status_code=409, detail=f"The mosaic is not ready: it is {job.status}")
    try:
        data, media, filename = job.result.file(name)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return Response(content=data, media_type=media, headers={
        "Content-Disposition": f'attachment; filename="{filename}"', "Cache-Control": "no-store"})


# -- Settings → Volume Query (2.183.0) ---------------------------------------------
class VolumeQueryBody(BaseModel):
    """The volumes to search and the query (:func:`sbfsem.analysis.volume_query.run_query`,
    every field optional), the columns the files carry (all when left out), and whether to
    build the tables again whatever Viking says."""

    sources: list[Annotated[str, Field(min_length=1, max_length=120)]] = Field(min_length=1, max_length=20)
    query: dict[str, Any] = Field(default_factory=dict)
    columns: list[Annotated[str, Field(min_length=1, max_length=80)]] | None = Field(default=None, max_length=200)
    rebuild: bool = False
    #: Measure exactly first (2.184.0): the cells found not measured yet, up to 500, 2 at a time.
    measure: bool = False


def _reads_a_segmentation(request: Request) -> bool:
    """Whether this request may open any webKnossos volume (``sbfsem_web.sources``: its ``readers``)."""
    from sbfsem.core import external as external_volumes
    return any(v.kind == "webknossos" and readable_external(request, v.name)
               for v in external_volumes.external_volumes())


@router.get("/volume-query/columns")
def volume_query_columns(request: Request):
    """Every column a Volume Query row has (key, words, kind, group, unit, help, shown at
    first), the score's formula and the label and notes matching modes; and, only for an
    account that may open a webKnossos volume (its ``readers``: James's word of 2026-12-18, "only for me",
    widened to abordt on 2026-12-21),
    what such a volume's rows cannot answer."""
    from sbfsem.analysis import segment_near as sn
    from sbfsem.analysis import segment_survey as ss
    from sbfsem.analysis import volume_query as vq
    segmentation = {"segmentation": {
        "unavailable": dict(vq.SEGMENTATION_UNAVAILABLE), "near": vq.SEGMENTATION_NEAR_TEXT,
        "survey": ss.WHOLE_TEXT, "complete": vq.COMPLETE_TEXT["webknossos"],
        "measure": vq.SEGMENTATION_MEASURE_TEXT, "list": vq.SEGMENTATION_LIST_TEXT,
        "text_fields": dict(vq.SEGMENTATION_TEXT_FIELDS), "ids_max": vq.SEGMENT_IDS_MAX,
        "near_max_um": sn.NEAR_MAX_UM, "near_min_um3": sn.NEAR_MIN_UM3, "near_rows_max": sn.NEAR_ROWS_MAX}} \
        if _reads_a_segmentation(request) else {}
    return {"columns": [c.as_dict() for c in vq.COLUMNS if segmentation or c.key not in vq.SEGMENTATION_ONLY],
            "score_text": vq.SCORE_TEXT,
            "exact_score_text": vq.EXACT_SCORE_TEXT, "text_modes": list(vq.TEXT_MODES), "max_rows": vq.MAX_ROWS,
            "complete_text": vq.COMPLETE_TEXT["viking"],
            "measure_cap": vq.MEASURE_MAX, "measure_workers": vq.MEASURE_WORKERS, **segmentation}


@router.post("/volume-query-job")
def start_volume_query_job(request: Request, body: VolumeQueryBody):
    """Start a Volume Query over ``sources``: each volume's table (every top-level structure,
    its measures from Viking's whole-volume groupings; a webKnossos volume's, the cells traced here and
    the IDs the query names: 30 s to 100 s for RC1 when it must
    be built, as Viking is busy, kept while Viking reports nothing changed) and the rows the query finds;
    with ``measure``, Measure exactly first (the cells found not measured yet, up to 500).  Poll
    ``/api/mesh-jobs/{id}``; ``GET /api/volume-query-files/{id}/{name}`` sends ``cells.csv``,
    ``labels.csv``, ``xlsx``, ``json`` or ``ids.txt``.  A query with ``near`` (Advanced Find's
    Near cell, 2.190.0) searches the reference cell's volume only."""
    from sbfsem.analysis import volume_query as vq
    svc = service(request)
    sources = []
    for value in body.sources:
        src = _source(value)
        _require_volume(request, src)
        try:
            svc.volume_tables.volume(src)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        if src not in sources:
            sources.append(src)
    near = body.query.get("near") if isinstance(body.query, dict) else None
    if isinstance(near, dict) and near.get("source"):
        # Advanced Find's Near cell searches the reference cell's volume only (an ID is numbered
        # per volume): that volume must be one the account may open, as every source must.
        src = _source(str(near["source"]))
        _require_volume(request, src)
        sources = [src]
    try:
        vq.check_query(body.query)
        for key in body.columns or []:
            vq._check_column(key)
    except vq.QueryError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    def run():
        return svc.volume_query(sources, body.query, columns=body.columns, rebuild=body.rebuild,
                                measure=body.measure)

    # Measure exactly holds two cells' annotations at a time beside the tables.  A webKnossos
    # volume's Near a cell reads the segmentation around the cell: its peak, priced from the blocks
    # it will read, is reserved through the gate the mesh builds wait on, so it waits rather than
    # running on top of them (the job card says it is waiting for memory, as a build's does).
    weight = 300.0 if body.measure else 150.0
    if isinstance(near, dict) and near.get("source"):
        near_mb = svc.volume_tables.near_weight_mb(sources[0], near)
        if near_mb is not None:
            weight = max(weight, near_mb)
    job = request.app.state.mesh_jobs.submit(
        ("volume-query", ",".join(sources), uuid.uuid4().hex), run, weight_mb=weight,
        kind="volume-query", user=_asker(request),
        label=f"Advanced Find{', measuring' if body.measure else ''}, {', '.join(sources)}",
    )
    return {"job_id": job.id, "status": job.status, "kind": job.kind}


class CellSurveyBody(BaseModel):
    """The webKnossos volume whose cell survey to make again."""

    source: str = Field(min_length=1, max_length=120)


@router.post("/volume-query/survey-job")
def start_cell_survey_job(request: Request, body: CellSurveyBody):
    """Make a webKnossos volume's cell survey again (Advanced Find's Mostly complete cells, 2.212.0):
    the whole segmentation read once at its coarsest affordable resolution, every large segment
    measured, kept on the server until made again (:mod:`sbfsem.analysis.segment_survey`).  Its
    readers only, like the volume itself (404 to anyone else).  It waits on the build gate, priced
    from the volume's size (about 2.4 GB for the primate retina's 75 M voxels).  Poll
    ``/api/mesh-jobs/{id}``; the result says what was made."""
    svc = service(request)
    src = _source(body.source)
    _require_volume(request, src)
    try:
        weight = svc.volume_tables.survey_weight_mb(src)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    volume = svc.volume_tables.volume(src)

    def run():
        return svc.volume_tables.run_survey(src)

    job = request.app.state.mesh_jobs.submit(
        ("cell-survey", src), run, weight_mb=weight, kind="cell-survey", user=_asker(request),
        label=f"Cell survey, {volume.display_name}")
    return {"job_id": job.id, "status": job.status, "kind": job.kind, "weight_mb": round(weight)}


@router.get("/volume-query-files/{job_id}/{name}")
def volume_query_file(request: Request, job_id: str, name: str):
    """A file of a finished Volume Query: ``cells.csv`` (every row found, the volume beside
    each ID), ``labels.csv`` (the averages per label), ``xlsx`` (both and About), ``json`` (the
    rows, the averages and what the query was) or ``ids.txt`` (the IDs found, under their volume)."""
    job = request.app.state.mesh_jobs.get(job_id)
    if job is None or job.kind != "volume-query":
        raise HTTPException(status_code=404, detail="No such query (it may have expired, or the server "
                            "restarted): run it again")
    for src in str(job.key[1]).split(","):
        _require_volume(request, src)
    if job.status != "done":
        raise HTTPException(status_code=409, detail=f"The query is not ready: it is {job.status}")
    try:
        data, media, filename = job.result.file(name)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return Response(content=data, media_type=media, headers={
        "Content-Disposition": f'attachment; filename="{filename}"', "Cache-Control": "no-store"})


# -- Advanced Find: the lab's marks and Confidence (2.213.0) ---------------------
class CellMarkBody(BaseModel):
    """A cell's mark: ``complete``, ``incomplete``, ``not_one_cell`` (a merge or a fragment), or null to clear it."""

    mark: Literal["complete", "incomplete", "not_one_cell"] | None = None


def _marks_store(request: Request):
    store = service(request).cell_marks
    if store is None:
        raise HTTPException(status_code=503, detail="This server keeps no marks (it has no settings or cache folder)")
    return store


def _marked_volume(request: Request, source: str):
    """The volume ``source`` names, refused to anyone who may not read it (a webKnossos volume's readers
    alone, 404 to anyone else) and when Advanced Find cannot search it."""
    src = _source(source)
    _require_volume(request, src)
    try:
        return service(request).volume_tables.volume(src)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/cell-marks/{source}")
def cell_marks(request: Request, source: str,
               ids: Annotated[str | None, Query(max_length=200_000, pattern=r"^[0-9,]*$",
                                                description="Only these IDs, comma-separated")] = None,
               audit: Annotated[int, Query(ge=0, le=500, description="The newest changes too, at most")] = 0):
    """Every cell of ``source`` marked Complete or Incomplete (Advanced Find's marks, 2.213.0): who marked
    it and when; the volume beside every ID.  Anyone who may read the volume sees them all."""
    volume = _marked_volume(request, source)
    store = _marks_store(request)
    wanted = [int(i) for i in ids.split(",") if i] if ids else None
    marks = store.marks(volume.source, wanted)
    body: dict[str, Any] = {"source": volume.source, "volume": volume.display_name,
                            "marks": [{"id": i, **e} for i, e in sorted(marks.items())]}
    if audit:
        body["audit"] = store.audit(volume.source, limit=audit)
    return body


@router.put("/cell-marks/{source}/{neuron_id}")
def set_cell_mark(request: Request, source: str, neuron_id: int, body: CellMarkBody):
    """Mark cell ``neuron_id`` of ``source`` Complete or Incomplete, or clear its mark (``mark`` null),
    for everyone who may read the volume: the labels Advanced Find's Confidence is learned from.  Anyone
    who may read the volume may mark; each change is logged with who made it and when."""
    from sbfsem.service.cell_marks import CellMarkError
    volume = _marked_volume(request, source)
    store = _marks_store(request)
    if not 0 < neuron_id < 2**63:   # a webKnossos segment's ID may pass Viking's 32 bits
        raise HTTPException(status_code=400, detail="A cell's ID is a whole number above 0")
    tables = service(request).volume_tables
    seen = tables.kept_rows(volume.source, [neuron_id]) if body.mark else None
    features = seen.iloc[0].to_dict() if seen is not None and len(seen) else None
    try:
        entry = store.set_mark(volume.source, neuron_id, body.mark, user=_asker(request) or "local",
                               features=features, viking_name=getattr(getattr(volume, "info", None), "viking_name", None))
    except CellMarkError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    log.info("cell mark: %s c%d %s -> %s by %s", volume.source, neuron_id, entry["old"], entry["new"],
             entry["user"])
    held = store.marks(volume.source, [neuron_id]).get(neuron_id)
    return {"source": volume.source, "volume": volume.display_name, "id": neuron_id,
            "mark": held, "changed": entry["changed"]}


@router.post("/volume-query-jobs/{job_id}/rescore")
def rescore_volume_query(request: Request, job_id: str):
    """A finished Advanced Find search's marks and Confidence again, as the marks stand now: a mark just
    made refits its volume's (and its kind's) Confidence, with no table built again.  Answers the shown
    rows' mark and Confidence columns, in their order, and each volume's calibration."""
    job = request.app.state.mesh_jobs.get(job_id)
    if job is None or job.kind != "volume-query":
        raise HTTPException(status_code=404, detail="No such query (it may have expired, or the server "
                            "restarted): run it again")
    for src in str(job.key[1]).split(","):
        _require_volume(request, src)
    if job.status != "done":
        raise HTTPException(status_code=409, detail=f"The query is not ready: it is {job.status}")
    return job.result.rescore(service(request).volume_tables)


# -- per-type summaries (2.117.0) ------------------------------------------------
class SummaryMeasureBody(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    label: str = Field("", max_length=200)
    family: str = Field("", max_length=80)


class SummaryCellBody(BaseModel):
    #: The volume's API name: an ID is numbered per volume.
    volume: str = Field(min_length=1, max_length=120)
    id: int = Field(gt=0)
    label: str = Field("", max_length=_MAX_LABEL_CHARS)
    group: str = Field("", max_length=200)
    values: dict[str, float | None] = Field(default_factory=dict, max_length=400)


class GroupSummaryBody(BaseModel):
    """Numbers the page measured, a row per cell, to describe per group."""

    group_by: str = Field("mine", pattern="^(mine|label|volume|class)$")
    measures: list[SummaryMeasureBody] = Field(min_length=1, max_length=400)
    cells: list[SummaryCellBody] = Field(min_length=1, max_length=2000)

    def checked(self, request: Request) -> tuple[list, list]:
        """The cells and measures, each volume checked first (the workbook names each
        volume's retina position): a body naming one the account may not open reads nothing."""
        total = sum(len(c.values) for c in self.cells)
        if total > 200_000:
            raise HTTPException(status_code=422, detail=f"{total:,} values: at most 200,000 at once")
        cells = [c.model_dump() for c in self.cells]
        for cell in cells:
            cell["volume"] = _source(cell["volume"])
        for src in dict.fromkeys(c["volume"] for c in cells):
            _require_volume(request, src)
        return cells, [m.model_dump() for m in self.measures]


class SnapshotCellBody(BaseModel):
    source: str = Field(min_length=1, max_length=100)
    id: int = Field(gt=0)
    #: The copy of the cell the page holds (its registration and correction).
    copy_tag: str | None = Field(None, max_length=120, validation_alias="copy")
    #: What the page drew it with (render options, colors), kept as it is in the manifest.
    settings: dict[str, Any] | None = None


class SnapshotBody(BaseModel):
    """The cells behind a figure (2.136.0; the analysis plan's D6)."""

    cells: list[SnapshotCellBody] = Field(min_length=1, max_length=200)
    note: str = Field("", max_length=2000)


@router.post("/snapshot")
def snapshot(request: Request, body: SnapshotBody):
    """The loaded cells' data in one zip: each cell's annotations, links, synapses and
    partners as Viking has them now, the build and the settings, with a manifest of
    every file's size and SHA-256.  Each cell's volume is checked first."""
    import json

    svc = service(request)
    cells, settings = [], {}
    for cell in body.cells:
        src = _source(cell.source)
        _require_volume(request, src)
        cells.append((src, int(cell.id), cell.copy_tag))
        if cell.settings is not None:
            settings[f"{src}:{int(cell.id)}"] = cell.settings
    if len(json.dumps(settings, default=str)) > 2_000_000:
        raise HTTPException(status_code=422, detail="The settings are over 2 MB")
    build = {"assets": getattr(request.app.state, "assets", "")}
    try:
        data, filename = _viking_call(lambda: svc.snapshot(cells, settings=settings, note=body.note, build=build))
    except NeuronNotLoadedError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return Response(content=data, media_type="application/zip",
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@router.post("/stats/summary.{fmt}")
def group_summary_file(request: Request, fmt: str, body: GroupSummaryBody,
                       table: str = Query("by_group", pattern="^(by_group|summary|cells)$")):
    """Every measure per group (:mod:`sbfsem.analysis.groups`): ``csv`` (``?table=by_group``,
    ``summary`` or ``cells``) or ``xlsx`` (the three, and About).  Numbers the page
    measured: nothing is asked of Viking."""
    cells, measures = body.checked(request)
    try:
        content = service(request).group_summary_file(cells, measures, fmt, group_by=body.group_by,
                                                      table=table)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    name = f"summary-by-{body.group_by}-{table}.csv" if fmt == "csv" else f"summary-by-{body.group_by}.xlsx"
    return Response(content=content, media_type=_COMPARE_FILES.get(fmt, "application/octet-stream"),
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


class LabelClassesBody(BaseModel):
    """Labels to read as the cards' classes, per volume, with each volume's label map."""

    labels: dict[str, list[Annotated[str, Field(max_length=_MAX_LABEL_CHARS)]]] = Field(max_length=40)
    label_maps: dict[str, dict[str, str]] = Field(default_factory=dict, max_length=40)


@router.post("/labels/classes")
def label_classes(request: Request, body: LabelClassesBody):
    """Each label's class, as the cards group by class: the volume's label map for it,
    else the class its words name.  Nothing is asked of Viking."""
    if sum(len(v) for v in body.labels.values()) > 5000:
        raise HTTPException(status_code=422, detail="at most 5,000 labels at once")
    maps = {volume: _checked_label_map(m) for volume, m in body.label_maps.items()}
    try:
        return {"classes": service(request).label_classes(body.labels, maps)}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# -- synapse density and direction -------------------------------------------
_DENSITY_FILES = {
    "csv": "text/csv; charset=utf-8",
    "synapses.csv": "text/csv; charset=utf-8",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    **{f"{kind}.{ext}": media for kind in ("distance", "depth", "map", "polar")
       for ext, media in (("png", "image/png"), ("pdf", "application/pdf"),
                          ("svg", "image/svg+xml"))},
}


class DensityBody(CompositionBody):
    """The composition's grouping, label map, groups and colors, the axon, and
    the bins, map and direction of the density card."""

    axon: str = Field("", max_length=1000, pattern=_AXON)
    placement: str = Field("segment", pattern="^(annotation|segment)$")
    step_um: float = Field(5.0, ge=0.5, le=100.0)
    depth_step_pct: float = Field(5.0, ge=1.0, le=50.0)
    map_bin_um: float = Field(5.0, ge=0.5, le=100.0)
    map_smoothing: float = Field(1.0, ge=0.0, le=100.0)
    map_group: str = Field("All synapses", max_length=200)
    direction_from: str = Field("cell", pattern="^(cell|partner)$")
    angle_bin_deg: float = Field(30.0, ge=5.0, le=90.0)
    min_soma_um: float = Field(5.0, ge=0.0, le=50.0)
    figures: bool = True

    def options(self) -> dict:
        checked = self.checked()
        return {
            **checked, "side": self.side, "axon": _axon(self.axon), "placement": self.placement,
            "step_um": self.step_um, "depth_step_pct": self.depth_step_pct,
            "direction_from": self.direction_from, "min_soma_um": self.min_soma_um,
        }

    def figure_options(self) -> dict:
        return {"map_bin_um": self.map_bin_um, "map_smoothing": self.map_smoothing,
                "map_group": self.map_group, "angle_bin_deg": self.angle_bin_deg}


def _density_query(
    side: str = Query("input", pattern="^(input|output|other|glial)$"),
    group_by: str = Query("class", pattern=_COMPOSITION_GROUPS),
    ipl_method: str = Query("column", pattern=_IPL_METHODS),
    axon: str = Query("", max_length=1000, pattern=_AXON),
    placement: str = Query("segment", pattern="^(annotation|segment)$"),
    step_um: float = Query(5.0, ge=0.5, le=100.0),
    depth_step_pct: float = Query(5.0, ge=1.0, le=50.0),
    map_bin_um: float = Query(5.0, ge=0.5, le=100.0),
    map_smoothing: float = Query(1.0, ge=0.0, le=100.0),
    map_group: str = Query("All synapses", max_length=200),
    direction_from: str = Query("cell", pattern="^(cell|partner)$"),
    angle_bin_deg: float = Query(30.0, ge=5.0, le=90.0),
    min_soma_um: float = Query(5.0, ge=0.0, le=50.0),
    figures: bool = True,
) -> DensityBody:
    return DensityBody(side=side, share="Share_pct", group_by=group_by, ipl_method=ipl_method, axon=axon,
                       placement=placement, step_um=step_um, depth_step_pct=depth_step_pct,
                       map_bin_um=map_bin_um, map_smoothing=map_smoothing, map_group=map_group,
                       direction_from=direction_from, angle_bin_deg=angle_bin_deg,
                       min_soma_um=min_soma_um, figures=figures)


def _density_report(request: Request, source: str, neuron_id: int, body: DensityBody) -> DensityDTO:
    options, figure = body.options(), body.figure_options()
    return _composition_call(request, source, neuron_id, lambda svc, src: svc.density_report(
        neuron_id, src, **options, **figure, figures=body.figures))


def _density_download(request: Request, source: str, neuron_id: int, fmt: str,
                      body: DensityBody) -> Response:
    media = _DENSITY_FILES.get(fmt)
    if media is None:
        raise HTTPException(status_code=400, detail=f"format must be one of {sorted(_DENSITY_FILES)}")
    options, figure = body.options(), body.figure_options()
    content = _composition_call(request, source, neuron_id, lambda svc, src: svc.density_file(
        neuron_id, src, fmt, **options, **figure))
    src = _source(source)
    # The volume travels with the ID (ground rule 11).
    kind, _, ext = fmt.rpartition(".")
    stem = f"{body.side}-density" + (f"-{kind}" if kind else "")
    return Response(content=content, media_type=media, headers={
        "Content-Disposition": f'attachment; filename="c{neuron_id}-{src}-{stem}.{ext}"'})


@router.get("/neurons/{source}/{neuron_id}/density", response_model=DensityDTO)
def density(request: Request, source: str, neuron_id: int,
            body: DensityBody = Depends(_density_query)):
    """Synapses per µm of dendritic cable on one side (``input``, ``output`` or
    ``other``), by partner class, label, partner, synapse type or IPL stratum;
    binned by path distance from the soma and by IPL depth; top-down maps of the
    cable and the synapses; and each synapse's direction in the section plane
    from the cell's soma or each loaded partner's, with the Rayleigh test.
    ``axon`` lists where the axon starts: its cable and synapses are left out.
    A label map, groups and colors go in the POST form of this route."""
    return _density_report(request, source, neuron_id, body)


@router.post("/neurons/{source}/{neuron_id}/density", response_model=DensityDTO)
def density_named(request: Request, source: str, neuron_id: int, body: DensityBody):
    """The GET route's answer, with a label map, a person's groups and colors."""
    return _density_report(request, source, neuron_id, body)


@router.get("/neurons/{source}/{neuron_id}/density.{fmt}")
def density_file(request: Request, source: str, neuron_id: int, fmt: str,
                 body: DensityBody = Depends(_density_query)):
    """The density per group (``csv``), every synapse with its place and
    direction (``synapses.csv``), every table (``xlsx``) or a figure
    (``distance``, ``depth``, ``map`` or ``polar`` as ``.png``, ``.pdf`` or ``.svg``)."""
    return _density_download(request, source, neuron_id, fmt, body)


@router.post("/neurons/{source}/{neuron_id}/density.{fmt}")
def density_named_file(request: Request, source: str, neuron_id: int, fmt: str, body: DensityBody):
    """The GET file route's answer, with a label map, groups and colors."""
    return _density_download(request, source, neuron_id, fmt, body)


# -- connectivity (Graffinity) --------------------------------------------
class ConnectivityQueryBody(BaseModel):
    """A Graffinity query: a path length, a label pattern per node position
    and a synapse-type pattern per hop, from an explicit start set or a
    start-label pattern."""

    source: str
    hops: int = Field(2, ge=1, le=4)
    min_hops: int | None = Field(None, ge=1, le=4)
    start_ids: list[int] | None = None
    start_pattern: str | None = None
    node_patterns: list[str] = Field(default_factory=list)
    edge_patterns: list[str] = Field(default_factory=list)
    max_paths: int = Field(20_000, ge=1, le=200_000)
    max_frontier: int = Field(300, ge=1, le=2_000)
    direction: str = Field("downstream", pattern="^(downstream|upstream)$")
    #: Let a neuron repeat within a path, as Graffinity's search did.
    allow_repeats: bool = False
    refresh: bool = False
    #: Fetch the links of every cell a hop arrives at, for each hop's share of
    #: its target's input (2.112.0).
    input_shares: bool = True


@router.post("/connectivity/query", response_model=ConnectivityDTO)
def connectivity_query(request: Request, body: ConnectivityQueryBody):
    svc = service(request)
    src = _source(body.source)
    # The router's guard reads this body too, but only as well as it parses: the
    # route reads the body FastAPI parsed, which is the volume it will query.
    _require_volume(request, src)
    if not body.start_ids and not (body.start_pattern or "").strip():
        raise HTTPException(status_code=422, detail="give start_ids or a start_pattern")
    if body.min_hops is not None and body.min_hops > body.hops:
        raise HTTPException(status_code=422, detail="min_hops cannot exceed hops")
    try:
        return svc.connectivity_query(
            src, hops=body.hops, min_hops=body.min_hops, start_ids=body.start_ids,
            start_pattern=body.start_pattern, node_patterns=body.node_patterns,
            edge_patterns=body.edge_patterns, max_paths=body.max_paths,
            max_frontier=body.max_frontier, direction=body.direction,
            allow_repeats=body.allow_repeats, refresh=body.refresh, input_shares=body.input_shares,
        )
    except re.error as exc:
        raise HTTPException(status_code=400, detail=f"bad pattern: {exc}") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc


@router.get("/connectivity/{source}/graph")
def connectivity_graph_size(request: Request, source: str):
    """How much of the volume's link graph the last query fetched (each query
    starts its own and asks Viking for all of it)."""
    return service(request).link_graph_size(_source(source))


# -- network ---------------------------------------------------------------
@router.get("/network", response_model=NetworkDTO)
def network(request: Request, source: str, ids: str = Query(...)):
    svc = service(request)
    src = _source(source)
    try:
        neuron_ids = [int(v) for v in ids.split(",") if v.strip()]
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="ids must be comma-separated integers") from exc
    for neuron_id in neuron_ids:
        _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.network(neuron_ids, src)
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc


def _network_ids(svc, src: str, ids: str) -> list[int]:
    try:
        neuron_ids = [int(v) for v in ids.split(",") if v.strip()]
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="ids must be comma-separated integers") from exc
    if not neuron_ids or len(neuron_ids) > 500:
        raise HTTPException(status_code=422, detail="ids: one to 500 loaded cells")
    for neuron_id in neuron_ids:
        _neuron_or_404(svc, neuron_id, src)
    return neuron_ids


_NETWORK_FILES = {"degrees.csv": "text/csv; charset=utf-8", "adjacency.csv": "text/csv; charset=utf-8",
                  "edges.csv": "text/csv; charset=utf-8", "net": "text/plain; charset=utf-8"}


@router.get("/network/numbers", response_model=NetworkNumbersDTO)
def network_numbers(request: Request, source: str, ids: str = Query(...)):
    """The network of the loaded cells ``ids`` and their partners in numbers: its
    size, components and density, and each cell's in and out degree (partner
    cells) and weight (synapses).  A partner not loaded counts only its synapses
    with the loaded cells."""
    svc = service(request)
    src = _source(source)
    neuron_ids = _network_ids(svc, src, ids)
    try:
        return svc.network_numbers(neuron_ids, src)
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc


@router.get("/network.{fmt}")
def network_file(request: Request, fmt: str, source: str, ids: str = Query(...)):
    """The same network as ``degrees.csv``, ``adjacency.csv`` (synapses from the
    row's cell to the column's), ``edges.csv`` or ``net`` (Pajek, MATLAB's ``pajekNET``)."""
    media = _NETWORK_FILES.get(fmt)
    if media is None:
        raise HTTPException(status_code=400, detail=f"format must be one of {sorted(_NETWORK_FILES)}")
    svc = service(request)
    src = _source(source)
    neuron_ids = _network_ids(svc, src, ids)
    try:
        body = svc.network_file(neuron_ids, src, fmt)
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc
    name = f"{src}-network-{len(neuron_ids)}-cells-{fmt.replace('.csv', '')}.{fmt.rpartition('.')[2]}"
    return Response(content=body, media_type=media,
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.get("/neurons/{source}/{neuron_id}/reciprocal-synapses", response_model=ReciprocalDTO)
def reciprocal_synapses(request: Request, source: str, neuron_id: int,
                        search_radius_um: float = Query(0.5, gt=0.0, le=10.0)):
    """The cell's outputs onto a partner with an input from that partner within
    ``search_radius_um`` (0.5 µm after Tsukamoto & Omi 2016; MATLAB's
    ``ReciprocalSynapses``), and the partners it both gives synapses to and
    takes them from.  The links are Viking's now."""
    svc = service(request)
    src = _source(source)
    _neuron_or_404(svc, neuron_id, src)
    try:
        return svc.reciprocal_report(neuron_id, src, search_radius_um=search_radius_um)
    except ODataError as exc:
        raise HTTPException(status_code=502, detail=f"Viking query failed: {exc}") from exc


# -- export ----------------------------------------------------------------
def _geometry_options(
    method: str = "cylinder",
    smooth_iterations: int = Query(1, ge=0, le=50),
    reduce_fraction: float = Query(1.0, gt=0, le=1),
    pathway: str = Query("original",
                         pattern="^(original|adaptive_taubin|voxel|voxel2|wrap|convolution|ultraliser)$"),
    post_order: str = Query("smooth_first", pattern="^(smooth_first|decimate_first)$"),
    voxel_detail: float = Query(1.0, gt=0.2, le=3),
    voxel_smooth_um: float = Query(0.5, ge=0, le=2),
    tie_um: float = Query(20.0, ge=0, le=100),
    ring_arc_um: float = Query(0.35, ge=0.1, le=1.5),
    wrap_spacing_um: float = Query(0.4, ge=0.15, le=2.0),
    wrap_blend: float = Query(2.0, ge=1.2, le=6.0),
    wrap_reject_sigma: float = Query(2.0, ge=0.5, le=6.0),
    wrap_passes: int = Query(2, ge=0, le=6),
    voxel2_um: float = Query(0.0, ge=0, le=0.3),
    voxel2_faces: int = Query(400_000, ge=0, le=5_000_000),
    voxel2_blend_um: float = Query(0.0, ge=0, le=1.0),
    exact_tube_deg: float = Query(0.0, ge=0, le=60),
    tube_depth_um: float = Query(0.0, ge=0, le=5),
    conv_support: float = Query(2.0, ge=1.2, le=4.0),
    ultra_soma: str = Query("discs", pattern="^(discs|sphere)$"),
    ultra_smooth: int = Query(15, ge=0, le=100),
    ultra_lambda: float = Query(0.5, ge=0, le=1.0),
    ultra_inflate: float = Query(0.52, ge=0, le=1.0),
    meshlab: str = Query("none", pattern="^(none|isotropic|qem|poisson)$"),
    meshlab_edge_um: float = Query(0.25, ge=0.05, le=2.0),
    meshlab_fraction: float = Query(0.25, ge=0.02, le=1.0),
    meshlab_depth: int = Query(9, ge=5, le=11),
    pixel_size_um: float = Query(0.05, gt=0, le=1),
    curve_avg_discs: float = Query(0.0, ge=0, le=3),
    curve_avg_paths: float = Query(0.0, ge=0, le=2),
    curve_links_um: float = Query(0.0, ge=0, le=20),
    curve_bridge_um: float = Query(1.0, ge=0, le=10),
    curve_link_bridge_um: float = Query(5.0, ge=0, le=50),
    curve_tie_um: float = Query(0.0, ge=0, le=20),
    curve_blur: str = Query("box", pattern="^(box|plane|none)$"),
    surface_smooth_um: float = Query(0.0, ge=0, le=2),
    poisson_um: float = Query(0.0, ge=0, le=1.0),
    poisson_weight: float = Query(4.0, ge=0, le=32.0),
    poisson_faces: int = Query(1_000_000, ge=0, le=5_000_000),
) -> dict:
    """The full mesh-geometry option set, for exports that must match the
    on-screen mesh instead of silently rebuilding with the defaults.

    ``pixel_size_um`` is the closed-curve raster: without it a Closed curve or
    Hybrid cell shown at 0.25 um was exported at the 0.05 um default, a
    different (and about twenty times larger) mesh than the one on screen."""
    return {
        "method": method, "smooth_iterations": smooth_iterations,
        "reduce_fraction": reduce_fraction, "pathway": pathway,
        "post_order": post_order, "voxel_detail": voxel_detail,
        "voxel_smooth_um": voxel_smooth_um, "tie_um": tie_um,
        "ring_arc_um": ring_arc_um,
        "wrap_spacing_um": wrap_spacing_um, "wrap_blend": wrap_blend,
        "wrap_reject_sigma": wrap_reject_sigma, "wrap_passes": wrap_passes,
        "voxel2_um": voxel2_um, "voxel2_faces": voxel2_faces,
        "voxel2_blend_um": voxel2_blend_um, "exact_tube_deg": exact_tube_deg,
        "tube_depth_um": tube_depth_um, "conv_support": conv_support,
        "ultra_soma": ultra_soma, "ultra_smooth": ultra_smooth,
        "ultra_lambda": ultra_lambda, "ultra_inflate": ultra_inflate,
        "meshlab": meshlab, "meshlab_edge_um": meshlab_edge_um,
        "meshlab_fraction": meshlab_fraction, "meshlab_depth": meshlab_depth,
        "pixel_size_um": pixel_size_um,
        "curve_avg_discs": curve_avg_discs, "curve_avg_paths": curve_avg_paths,
        "curve_links_um": curve_links_um, "curve_bridge_um": curve_bridge_um,
        "curve_link_bridge_um": curve_link_bridge_um, "curve_tie_um": curve_tie_um,
        "curve_blur": curve_blur, "surface_smooth_um": surface_smooth_um,
        "poisson_um": poisson_um, "poisson_weight": poisson_weight,
        "poisson_faces": poisson_faces,
    }


def _export_clip(
    clip_ipl: float | None = Query(
        None, description="Cut the exported mesh at this stratification depth "
                          "(0 = INL border, 1 = GCL border), as the viewer's Clip IPL does"),
    keep_above: bool = Query(True, description="Which side of the cut to keep"),
    clip_z: float | None = Query(None, description="Cut the exported mesh at this Z, in microns"),
    ipl_method: str = Query("column", pattern="^(normal|column)$",
                            description="How the IPL clip and the flattening measure depth: "
                                        "along Z (column, MATLAB's) or along the layers' "
                                        "normals (normal)"),
    ipl_flatten: bool = Query(False, description="Export with the IPL laid flat, as the "
                                                 "viewer's Flatten IPL draws it: warped (Z = IPL "
                                                 "depth fraction x the volume's median IPL thickness "
                                                 "along the normals, the INL at 0) or tilted"),
    ipl_flatten_by: str = Query("volume", pattern="^(volume|warp|tilt)$",
                                description="How: the volume's own way (Settings → Volume alignment; "
                                            "warp where none is set), warp, or tilt (the volume turned, "
                                            "rigid, so its IPL's fitted plane is level, the INL's at 0)"),
    ipl_grid: str = Query("volume", pattern=IPL_GRID_PATTERN,
                          description="The grid a site admin put on the flattened IPL's sheets (Settings → "
                                      "Volume alignment): volume (or the page's token for it) moves the "
                                      "flattened Z by the volume's grid for its own way; none leaves it off"),
) -> dict:
    """The viewer's clip and flattening, so an export of a clipped or flattened
    render is the surface on screen.

    A fifth declaration of seven schema fields, beside the four the schema lists:
    ``render_schema`` marks ``clip_ipl``, ``keep_above``, ``clip_z``,
    ``ipl_method``, ``ipl_flatten``, ``ipl_flatten_by`` and ``ipl_grid`` as the mesh
    route's (``wire=('mesh',)``), and the export routes take the same seven here, with
    ``_geometry_options`` carrying only the geometry.  The export link the browser
    builds (``exportQuery``) adds ``clip_ipl``, ``keep_above``, ``ipl_method``,
    ``ipl_flatten``, ``ipl_flatten_by`` and ``ipl_grid`` by hand.
    ``tests/unit/test_web.py`` holds this to the mesh route's type, default and
    bounds, and ``tests/js/test_exports.mjs`` holds the link's names to the schema's.
    """
    return {"clip_z": clip_z, "clip_ipl": clip_ipl, "keep_above": keep_above, "ipl_method": ipl_method,
            "ipl_flatten": ipl_flatten, "ipl_flatten_by": ipl_flatten_by, "ipl_grid": ipl_grid}


def _flatten_notes(mesh, source) -> dict | None:
    """What an export says of a flattened mesh, in its file where the format has
    room (``notes``): how it was laid flat, and what Z now is."""
    flat = mesh.meta.get("ipl_flatten") if mesh is not None and mesh.meta else None
    if not flat:
        return None
    t = round(float(flat["thickness_um"]), 4)
    if flat.get("by") == "tilt":
        angle = round(float(flat["tilt_deg"]), 2)
        return {
            "ipl_tilt_deg": angle,
            "ipl_flatten": (f"{source} turned {angle} deg about the INL plane's point over its IPL markers' "
                            f"centroid, so the plane fitted through its INL and GCL markers is level: INL "
                            f"plane at Z = 0, GCL plane at Z = {t}; X, Y and Z in um, rigid"),
        }
    return {
        "ipl_flatten_um": t,
        "ipl_flatten": (f"Z = IPL depth fraction x {t} um, the median IPL thickness along the "
                        f"normals of {source}: INL at Z = 0, GCL at Z = {t}; X and Y in um, 1:1"),
        "ipl_method": flat["method"],
    }


def _export_notes(svc: SbfsemService, mesh, source, neuron=None) -> dict | None:
    """What a mesh export says of itself where the format has room: a flattened
    mesh's notes (:func:`_flatten_notes`), when the volume has one, where it sits
    in the retina (2.117.0), then how the cell's tips end (2.136.0), last, so an
    STL's 80 bytes keep the flattening first."""
    from sbfsem.analysis.completeness import edge_text
    from sbfsem.core.retina import retina_text

    notes = _flatten_notes(mesh, source) or {}
    where = retina_text(svc.retina_of(source))
    if where:
        notes["retina"] = where
    tips = edge_text(neuron) if neuron is not None else ""
    if tips:
        notes["tips"] = tips
    return notes or None


def _flat_stem(stem: str, notes: dict | None) -> str:
    """A flattened export's file name says the thickness it was scaled by, or the
    angle a tilted one was turned by; any other export's (a retina note alone) is left as is."""
    if notes and "ipl_tilt_deg" in notes:
        return f"{stem}-ipl-tilt-{notes['ipl_tilt_deg']:g}deg"
    if notes and "ipl_flatten_um" in notes:
        return f"{stem}-ipl-flat-{notes['ipl_flatten_um']:g}um"
    return stem


#: Formats the wireframe exporter can express edges in.  SWC is the
#: centerline skeleton -- the cell's own wireframe -- rather than mesh edges.
WIREFRAME_FORMATS = ("obj", "ply", "stl", "swc",
                     "csv", "tsv", "npy", "npz", "h5")
WIREFRAME_MEDIA_TYPES = {
    "csv": "text/csv",
    "tsv": "text/tab-separated-values",
    "npy": "application/octet-stream",
    "npz": "application/zip",
    "h5": "application/x-hdf5",
}


@router.get("/neurons/{source}/{neuron_id}/export/{fmt}")
def export_neuron(request: Request, source: str, neuron_id: int, fmt: str,
                  geometry: dict = Depends(_geometry_options),
                  clip: dict = Depends(_export_clip),
                  wireframe: bool = Query(False),
                  wireframe_thickness_um: float = Query(0.05, gt=0, le=1),
                  swc_branch_types: bool = Query(
                      True,
                      description="SWC only: type branch points 5 and tips 6 as the "
                                  "MATLAB exporter did (default); false types every "
                                  "neurite node dendrite (3)"),
                  swc_relax: float | None = Query(
                      None, ge=0, le=1,
                      description="SWC only: write each node moved toward its neighbors, "
                                  "never outside this fraction of its own annotation "
                                  "(0 = Viking's positions, 1 = anywhere inside); the header "
                                  "records it"),
                  swc_relax_bound: str = Query(
                      "outline", pattern="^(outline|radius)$",
                      description="What holds a relaxed node: its traced outline (its "
                                  "circle where it has none), or its stored radius"),
                  swc_lamellae: bool = Query(
                      False,
                      description="SWC only: write each lamella (a profile at least twice "
                                  "as long as wide, or a stack of them) as the chain along "
                                  "it, in place of its annotations; not with swc_relax"),
                  swc_sampling: str = Query(
                      "annotations", pattern="^(annotations|sphere)$",
                      description="SWC only: one row per annotation, or the rows Bradley & "
                                  "Withers's minimal sphere network keeps"),
                  swc_radius: str = Query(
                      "stored", pattern="^(stored|modal)$",
                      description="SWC only: what R holds for a closed curve: Viking's "
                                  "stored radius, or its modal radius (the stored one then "
                                  "follows as R_STORED rows)")):
    svc = service(request)
    src = _source(source)
    fmt = fmt.lower()
    if fmt == "hdf5":
        fmt = "h5"
    if wireframe:
        if fmt not in WIREFRAME_FORMATS:
            raise HTTPException(
                status_code=400,
                detail=f"Wireframe export supports {WIREFRAME_FORMATS}, not {fmt!r}",
            )
    elif fmt not in EXPORT_MEDIA_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported format {fmt!r}; expected one of {sorted(EXPORT_MEDIA_TYPES)}",
        )
    neuron = _neuron_or_404(svc, neuron_id, src)

    # The volume travels with the ID (ground rule 11), as in the linked-neurons
    # files and the bulk archive: c943 is another cell in every volume.
    stem = f"c{neuron_id}-{src}-wireframe" if wireframe else f"c{neuron_id}-{src}"
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / f"{stem}.{fmt}"
        if wireframe and fmt != "swc":
            mesh = _mesh_object_or_400(svc, neuron_id, src, geometry, clip)
            if mesh.is_empty:
                raise HTTPException(status_code=400,
                                    detail="Neuron produced an empty mesh")
            notes = _export_notes(svc, mesh, src, neuron)
            stem = _flat_stem(stem, notes)
            path = Path(tmp) / f"{stem}.{fmt}"
            _write_wireframe(mesh, fmt, path, thickness_um=wireframe_thickness_um,
                             name=f"c{neuron_id}", notes=notes)
        elif fmt == "swc":
            from sbfsem.export.swc import write_swc

            try:
                write_swc(neuron, path, branch_types=swc_branch_types,
                          relax=swc_relax, relax_bound=swc_relax_bound,
                          lamellae=swc_lamellae, sampling=swc_sampling, radius=swc_radius,
                          retina=svc.retina_of(src) or {})
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
        elif fmt == "json":
            from sbfsem.export.json_v2 import write_neuron_json

            write_neuron_json(neuron, path, indent=1, retina=svc.retina_of(src) or {})
        else:
            mesh = _mesh_object_or_400(svc, neuron_id, src, geometry, clip)
            if mesh.is_empty:
                raise HTTPException(status_code=400, detail="Neuron produced an empty mesh")
            notes = _export_notes(svc, mesh, src, neuron)
            stem = _flat_stem(stem, notes)
            path = Path(tmp) / f"{stem}.{fmt}"
            if fmt == "dae":
                from sbfsem.export.collada import write_collada

                write_collada({f"c{neuron_id}": mesh}, path, notes=notes)
            else:
                from sbfsem.export import mesh_formats

                writer = {
                    "stl": mesh_formats.write_stl,
                    "obj": mesh_formats.write_obj,
                    "ply": mesh_formats.write_ply,
                    "glb": mesh_formats.write_gltf,
                }[fmt]
                writer(mesh, path, notes=notes)
        data = path.read_bytes()

    return Response(
        content=data,
        media_type={**EXPORT_MEDIA_TYPES, **WIREFRAME_MEDIA_TYPES}[fmt],
        headers={"Content-Disposition": f'attachment; filename="{stem}.{fmt}"'},
    )


def _write_wireframe(wire, fmt: str, path: Path, *, thickness_um: float, name: str,
                     notes: dict | None = None) -> None:
    """A mesh's edges, or ``(S, 2, 3)`` line segments, in one wireframe format.

    ``notes`` go where the format has room for them: OBJ and PLY comments,
    HDF5 attributes.
    """
    from sbfsem.export import mesh_formats

    if fmt == "obj":
        mesh_formats.write_wireframe_obj(wire, path, notes=notes)
    elif fmt == "ply":
        mesh_formats.write_wireframe_ply(wire, path, notes=notes)
    elif fmt == "stl":
        mesh_formats.write_wireframe_stl(wire, path, thickness_um=thickness_um)
    elif fmt in ("csv", "tsv"):
        mesh_formats.write_wireframe_table(
            wire, path, delimiter="," if fmt == "csv" else "\t")
    elif fmt == "npy":
        mesh_formats.write_wireframe_npy(wire, path)
    elif fmt == "npz":
        mesh_formats.write_wireframe_npz(wire, path)
    else:
        mesh_formats.write_wireframe_hdf5(wire, path, name=name, notes=notes)


#: Formats the annotation wireframe exports in: the mesh wireframe's, less
#: SWC, a tree of nodes with no place for a ring.
ANNOTATION_WIRE_FORMATS = tuple(f for f in WIREFRAME_FORMATS if f != "swc")


@router.get("/neurons/{source}/{neuron_id}/annotation-wire/export/{fmt}")
def export_annotation_wire(
    request: Request, source: str, neuron_id: int, fmt: str,
    options: dict = Depends(_annotation_wire_options),
    wireframe_thickness_um: float = Query(0.05, gt=0, le=1),
):
    """The annotation wireframe as a file: what the viewer draws with these settings.

    Rings, the lines along the chains and the ties, as line segments in
    microns; the settings are recorded where the format has room.
    """
    svc = service(request)
    src = _source(source)
    fmt = fmt.lower()
    if fmt == "hdf5":
        fmt = "h5"
    if fmt not in ANNOTATION_WIRE_FORMATS:
        raise HTTPException(
            status_code=400,
            detail=f"Annotation wireframe export supports {ANNOTATION_WIRE_FORMATS}, "
                   f"not {fmt!r}",
        )
    neuron = _neuron_or_404(svc, neuron_id, src)
    segments = svc.annotation_wire_segments(neuron_id, src, **options)
    if not len(segments):
        raise HTTPException(status_code=400,
                            detail="Neuron produced an empty annotation wireframe")
    stem = f"c{neuron_id}-{src}-annotation-wire"
    notes = {"source": src, "neuron_id": neuron_id, "units": "micron", **options}
    notes.update(_export_notes(svc, None, src, neuron) or {})
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / f"{stem}.{fmt}"
        _write_wireframe(segments, fmt, path, thickness_um=wireframe_thickness_um,
                         name=f"c{neuron_id}", notes=notes)
        data = path.read_bytes()
    return Response(
        content=data,
        media_type={**EXPORT_MEDIA_TYPES, **WIREFRAME_MEDIA_TYPES}[fmt],
        headers={"Content-Disposition": f'attachment; filename="{stem}.{fmt}"'},
    )


#: Structures in one archive.  Each is a Viking round trip when it is not
#: cached (RPC1 c192: 5 s), and the request holds a connection open meanwhile.
BULK_EXPORT_LIMIT = 200

#: Seconds an archive may spend starting structures.  nginx gives up on a
#: response at 300 s; past this the structures not yet reached are manifest
#: rows that say so, and the archive that was built is sent (a list of 200 cold
#: cells would otherwise end as a 504 with nothing).
BULK_EXPORT_BUDGET_S = 240.0


@router.get("/neurons/{source}/export-bulk/swc")
def export_swc_bulk(request: Request, source: str,
                    ids: str = Query(..., description="Structure IDs, comma or space separated"),
                    pattern: str = Query(
                        "c{id}", max_length=80,
                        description="File name without the extension; placeholders "
                                    "{id}, {volume}, {label}"),
                    swc_branch_types: bool = Query(
                        False,
                        description="Type branch points 5 and tips 6 as the MATLAB "
                                    "exporter did; false (default here) types every "
                                    "neurite node dendrite (3)"),
                    refresh: bool = Query(
                        False, description="Ask Viking again instead of the disk cache"),
                    swc_relax: float | None = Query(
                        None, ge=0, le=1,
                        description="Write relaxed positions (see the single export)"),
                    swc_relax_bound: str = Query("outline", pattern="^(outline|radius)$"),
                    bracket: bool = Query(
                        False,
                        description="Add length_floor_um and length_floor_by_radius_um to "
                                    "the manifest (seconds per large cell)"),
                    swc_lamellae: bool = Query(False, description="As the single export"),
                    swc_sampling: str = Query("annotations", pattern="^(annotations|sphere)$"),
                    swc_radius: str = Query("stored", pattern="^(stored|modal)$"),
                    live_registration: bool | None = Query(
                        None,
                        description="Draw every cell through its volume's current section "
                                    "transforms (true) or at its stored positions (false); "
                                    "absent: the server's default"),
                    section_corrections: str | None = Query(
                        None,
                        description="Viking's section correction for every cell: off or "
                                    "neighbor (the retired curvefit and all are read as "
                                    "neighbor); absent: the server's default")):
    """A zip of one SWC per structure plus ``manifest.csv``: a population in
    one request, every file carrying its own provenance header, every cell
    drawn the same way."""
    svc = service(request)
    src = _source(source)
    try:
        wanted = [int(token) for token in re.split(r"[\s,;]+", ids.strip()) if token]
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="ids must be integers") from exc
    if not wanted:
        raise HTTPException(status_code=400, detail="No structure IDs given")
    if len(wanted) > BULK_EXPORT_LIMIT:
        raise HTTPException(
            status_code=400,
            detail=f"At most {BULK_EXPORT_LIMIT} structures per archive, not {len(wanted)}")
    try:
        mode = None if section_corrections is None else correction_mode(section_corrections)
        data = svc.swc_archive(wanted, src, pattern=pattern,
                               branch_types=swc_branch_types, refresh=refresh,
                               relax=swc_relax, relax_bound=swc_relax_bound, bracket=bracket,
                               lamellae=swc_lamellae, sampling=swc_sampling, radius=swc_radius,
                               section_corrections=mode, live_registration=live_registration,
                               time_budget_s=BULK_EXPORT_BUDGET_S)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return Response(
        content=data,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="{src}-swc.zip"',
            # A partial archive (the time budget ran out; a structure failed) is
            # a 200, and a client reads the response, not the zip: these say how
            # many structures it holds, so it can tell the person.
            "X-Archive-Asked": str(data.asked),
            "X-Archive-Written": str(data.written),
            "X-Archive-Failed": str(data.failed),
            "X-Archive-Not-Attempted": str(data.not_attempted),
        },
    )


@router.get("/neurons/{source}/{neuron_id}/mesh.glb")
def mesh_glb(request: Request, source: str, neuron_id: int,
             geometry: dict = Depends(_geometry_options),
             clip: dict = Depends(_export_clip)):
    """The mesh as binary glTF, for streaming straight into a WebGL loader."""
    from sbfsem.export.mesh_formats import mesh_to_glb_bytes

    svc = service(request)
    src = _source(source)
    neuron = _neuron_or_404(svc, neuron_id, src)
    mesh = _mesh_object_or_400(svc, neuron_id, src, geometry, clip)
    if mesh.is_empty:
        raise HTTPException(status_code=400, detail="Neuron produced an empty mesh")
    return Response(
        content=mesh_to_glb_bytes(mesh, f"c{neuron_id}", notes=_export_notes(svc, mesh, src, neuron)),
        media_type="model/gltf-binary",
    )

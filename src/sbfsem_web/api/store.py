"""Saved workspaces and Render compares on the server, in folders that nest (2.98.0).

The Save on server and Open on server windows, and Render compare's Save… and Open…,
use these; the one-level ``/api/saves`` routes stay for anything written against them.
A folder is named by its path from the top (``a/b/c``, at most
:data:`..saves.MAX_DEPTH` deep), a document by its folder, its name and its kind
(``workspace``, JSON; ``compare``, the file ``comparefile.js`` writes).

``GET /api/store?path=``
    A folder's folders and documents, each with when it was made (and by whom, since
    2.98.0), when it last changed and its size.
``POST /api/store/folders`` ``{"path", "name"}``
    A folder in a folder.
``DELETE /api/store/folders?path=``
    An empty folder.
``GET /api/store/file?path=&name=&kind=``
    A workspace as JSON, or a Render compare's bytes as they were saved.
``PUT /api/store/file?path=&name=&kind=``
    A workspace (JSON, at most 5 MB) or a Render compare (``application/octet-stream``,
    at most 256 MB; 20 GB of them in all, and none that would leave the server's disk
    under 10 GB free).  The compare streams to disk as it arrives; nginx lets 256 MB
    through for this one route.
``DELETE /api/store/file?path=&name=&kind=``
    A document.

These routes are outside the volume guard (``routes._volume_access_guard``), which
would otherwise read a 256 MB body to look for a volume in it: like ``/api/saves``,
the store is shared by everyone and names no volume of its own.  Every write is sent
as ``application/json`` or ``application/octet-stream``, which another site's page
cannot send without asking first.
"""

from __future__ import annotations

import contextlib
from typing import Any

from fastapi import Body, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse
from starlette.requests import ClientDisconnect

from ..json_response import SafeJSONRouter
from ..saves import QuotaError, SaveError, SaveStore

router = SafeJSONRouter(prefix="/api")

_BODY = Body(default=None)
_PATH = Query("", max_length=600)
_KIND = Query("workspace", pattern="^(workspace|compare)$")


def _store(request: Request) -> SaveStore:
    return request.app.state.saves


def _by(request: Request) -> str | None:
    user = getattr(request.state, "user", None)
    return user if isinstance(user, str) else None


def _guard(fn):
    """Store errors as the right status, never a 500."""
    try:
        return fn()
    except QuotaError as exc:
        raise HTTPException(status_code=507, detail=str(exc)) from exc
    except SaveError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def _declared(request: Request) -> str:
    return request.headers.get("content-type", "").split(";", 1)[0].strip().lower()


def _need_json(request: Request) -> None:
    if _declared(request) != "application/json":
        raise HTTPException(status_code=400, detail="send it as application/json")


def _listing(store: SaveStore, path: str) -> dict[str, Any]:
    out = store.listing(path)
    return {"path": out["path"], "folders": [vars(i) for i in out["folders"]],
            "files": [vars(i) for i in out["files"]]}


@router.get("/store")
def store_listing(request: Request, path: str = _PATH):
    """One folder's folders and documents (the top: ``path`` empty)."""
    return _guard(lambda: _listing(_store(request), path))


@router.post("/store/folders", status_code=201)
def store_create_folder(request: Request, body: Any = _BODY):
    _need_json(request)
    if not isinstance(body, dict):
        raise HTTPException(status_code=400, detail='send {"path": ..., "name": ...}')
    path, name = str(body.get("path") or ""), str(body.get("name") or "")
    return _guard(lambda: vars(_store(request).create_folder_at(path, name, by=_by(request))))


@router.delete("/store/folders", status_code=204)
def store_delete_folder(request: Request, path: str = _PATH):
    _guard(lambda: _store(request).delete_folder_at(path))
    return Response(status_code=204)


@router.get("/store/file")
def store_read(request: Request, name: str = Query(..., max_length=80), path: str = _PATH,
               kind: str = _KIND):
    store = _store(request)
    if kind == "workspace":
        return _guard(lambda: store.read_doc(path, name))
    target = _guard(lambda: store.compare_path(path, name))
    return FileResponse(target, media_type="application/octet-stream",
                        headers={"Cache-Control": "no-store"})


async def _drain(request: Request) -> None:
    """Read the rest of a refused body and drop it: answering while the client is still
    sending resets the connection under it, and it sees a broken pipe instead of why."""
    with contextlib.suppress(ClientDisconnect):
        async for _chunk in request.stream():
            pass


@router.put("/store/file")
async def store_write(request: Request, name: str = Query(..., max_length=80), path: str = _PATH,
                      kind: str = _KIND):
    store = _store(request)
    by = _by(request)
    if kind == "workspace":
        _need_json(request)
        try:
            body = await request.json()
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"not JSON ({exc})") from exc
        if not isinstance(body, dict):
            raise HTTPException(status_code=400, detail="a workspace is a JSON object")
        return _guard(lambda: vars(store.write_doc(path, name, body, by=by)))
    if _declared(request) != "application/octet-stream":
        await _drain(request)
        raise HTTPException(status_code=400, detail="send a Render compare as application/octet-stream")
    declared = request.headers.get("content-length", "")
    try:
        store.compare_room(path, name, int(declared) if declared.isdigit() else None)
    except SaveError as exc:
        await _drain(request)
        raise HTTPException(status_code=507 if isinstance(exc, QuotaError) else 400, detail=str(exc)) from exc
    try:
        item = await store.put_compare_stream(path, name, request.stream(), by=by)
    except QuotaError as exc:
        await _drain(request)
        raise HTTPException(status_code=507, detail=str(exc)) from exc
    except SaveError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ClientDisconnect as exc:
        raise HTTPException(status_code=400, detail="the upload stopped before it ended") from exc
    return vars(item)


@router.delete("/store/file", status_code=204)
def store_delete(request: Request, name: str = Query(..., max_length=80), path: str = _PATH,
                 kind: str = _KIND):
    _guard(lambda: _store(request).delete_doc(path, name, kind))
    return Response(status_code=204)

"""Send a saved workspace or Render compare to someone, and what others sent you (2.98.0).

``GET /api/inbox``
    What was sent to the person asking, newest first; the page asks at each start and
    offers what is new.  Asking also puts the person in the Send window's list.
``GET /api/inbox/people``
    The names the Send window offers: everyone who has opened the site since 2.98.0,
    and the built-in accounts.  Any other name may be typed (a Viking user who has
    not yet opened it).
``POST /api/inbox/send`` ``{"path", "name", "kind", "to": [...], "note"}``
    Send a saved document to each name in ``to``.  The sender must be signed in.
``GET /api/inbox/{id}/file``
    The item, as it was saved: a workspace's JSON or a Render compare's bytes.
``POST /api/inbox/{id}/opened``
    Mark it opened.
``DELETE /api/inbox/{id}``
    Let it go.

A person is who the sign-in says.  With no sign-in configured (a checkout on one's own
machine) everyone is "local"; on a server with sign-in, a caller with none (the
server's own loopback) has no inbox.  Writes are ``application/json`` only, as the
store's are.  Like ``/api/store``, these name no volume and sit outside the volume
guard.
"""

from __future__ import annotations

from typing import Any

from fastapi import Body, HTTPException, Request, Response
from fastapi.responses import FileResponse

from ..inbox import Inbox
from ..json_response import SafeJSONRouter
from ..saves import QuotaError, SaveError
from .admin import _login_configured

router = SafeJSONRouter(prefix="/api")

_BODY = Body(default=None)

#: Who everyone is on a checkout with no sign-in configured.
LOCAL = "local"


def _inbox(request: Request) -> Inbox:
    return request.app.state.inbox


def me(request: Request) -> str | None:
    user = getattr(request.state, "user", None)
    if isinstance(user, str) and user.strip():
        return user.strip()
    return None if _login_configured(request) else LOCAL


def _need_me(request: Request) -> str:
    who = me(request)
    if who is None:
        raise HTTPException(status_code=403, detail="Sign in to send and receive saves")
    return who


def _need_json(request: Request) -> None:
    declared = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if declared != "application/json":
        raise HTTPException(status_code=400, detail="send it as application/json")


def _guard(fn):
    try:
        return fn()
    except QuotaError as exc:
        raise HTTPException(status_code=507, detail=str(exc)) from exc
    except SaveError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/inbox")
def inbox_items(request: Request):
    who = me(request)
    if who is None:
        return {"me": None, "items": []}
    inbox = _inbox(request)
    _guard(lambda: inbox.seen(who))
    return {"me": who, "items": [vars(r) for r in _guard(lambda: inbox.items(who))]}


@router.get("/inbox/people")
def inbox_people(request: Request):
    auth = request.app.state.auth
    built_in = auth.users.names() if auth.enabled else []
    return {"me": me(request), "people": _inbox(request).people(built_in)}


@router.post("/inbox/send")
def inbox_send(request: Request, body: Any = _BODY):
    who = _need_me(request)
    _need_json(request)
    if not isinstance(body, dict) or not isinstance(body.get("to"), list):
        raise HTTPException(status_code=400, detail='send {"path", "name", "kind", "to": [names], "note"}')
    return _guard(lambda: _inbox(request).send(
        who, body["to"], str(body.get("path") or ""), str(body.get("name") or ""),
        str(body.get("kind") or "workspace"), str(body.get("note") or "")))


@router.get("/inbox/{item_id}/file")
def inbox_file(request: Request, item_id: str):
    who = _need_me(request)
    path, item = _guard(lambda: _inbox(request).payload(who, item_id))
    media = "application/json" if item.kind == "workspace" else "application/octet-stream"
    return FileResponse(path, media_type=media, headers={"Cache-Control": "no-store"})


@router.post("/inbox/{item_id}/opened")
def inbox_opened(request: Request, item_id: str):
    who = _need_me(request)
    _need_json(request)
    return vars(_guard(lambda: _inbox(request).mark_opened(who, item_id)))


@router.delete("/inbox/{item_id}", status_code=204)
def inbox_dismiss(request: Request, item_id: str):
    who = _need_me(request)
    _guard(lambda: _inbox(request).dismiss(who, item_id))
    return Response(status_code=204)

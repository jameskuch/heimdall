"""Named renders, saved Looks and Remembered renders kept on the server under the person's
sign-in (2.119.0; Remembered renders since 2.125.0).

``GET /api/personal``
    ``{"me", "items": {kind: {"value", "rev", "updated"}}}``: everything the person
    asking keeps, one document per kind (``personal.KINDS``).  With nobody signed in on
    a server that has sign-in, ``{"me": null, "items": {}}``, and the page keeps them in
    the browser alone, as before.
``PUT /api/personal/{kind}`` ``{"value", "rev"}``
    Keep ``value``, made on revision ``rev``: ``{"rev", "updated"}``.  When another page
    has written since, 409 with ``current`` (``{"value", "rev", "updated"}``), on which the
    page makes its change again.

Who a person is follows the inbox (``api/inbox.me``): the sign-in's name, or "local" on a
checkout with no sign-in.  Writes are ``application/json`` only, as the store's are.
Like ``/api/store``, these name no volume and sit outside the volume guard.
"""

from __future__ import annotations

from typing import Any

from fastapi import Body, HTTPException, Request
from fastapi.responses import JSONResponse

from ..json_response import SafeJSONRouter
from ..personal import Conflict, Kept, PersonalStore
from ..saves import QuotaError, SaveError
from .inbox import _need_json, _need_me, me

router = SafeJSONRouter(prefix="/api")

_BODY = Body(default=None)


def _store(request: Request) -> PersonalStore:
    return request.app.state.personal


def _kept(kept: Kept) -> dict:
    return {"value": kept.value, "rev": kept.rev, "updated": kept.updated}


@router.get("/personal")
def personal_items(request: Request):
    who = me(request)
    if who is None:
        return {"me": None, "items": {}}
    try:
        items = _store(request).read_all(who)
    except SaveError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return {"me": who, "items": {kind: _kept(kept) for kind, kept in items.items()}}


@router.put("/personal/{kind}")
def personal_write(request: Request, kind: str, body: Any = _BODY):
    who = _need_me(request)
    _need_json(request)
    if not isinstance(body, dict) or "value" not in body:
        raise HTTPException(status_code=400, detail='send {"value", "rev"}')
    try:
        kept = _store(request).write(who, kind, body["value"], body.get("rev"))
    except Conflict as exc:
        return JSONResponse(status_code=409, content={"detail": str(exc), "current": _kept(exc.current)},
                            headers={"Cache-Control": "no-store"})
    except QuotaError as exc:
        raise HTTPException(status_code=507, detail=str(exc)) from exc
    except SaveError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"rev": kept.rev, "updated": kept.updated}

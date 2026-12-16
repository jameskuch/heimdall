"""The render speeds for each kind of cell: what is in force, who may change them, and the changes.

``GET /api/render-speeds``
    Everyone's: for each kind of cell (discs only, discs and traced outlines,
    traced outlines only) the options Fast, Recommended and Best set, which were
    changed from the tiers' own (by whom, when), whether this caller may change
    them, and the last changes, newest first.  The page reads it once at start.

``PUT /api/render-speeds/{kind}/{tier}``
    A site admin's (:func:`.admin.is_admin`): ``{"set": {"method": ..., ...}}`` sets
    that speed for every cell of that kind, for everyone; ``{"set": null}`` puts the
    tier's own back.  Sent as ``application/json`` only, as the admin tools are, so a
    page elsewhere cannot press it for a signed-in admin.  Kept and logged by
    :class:`sbfsem.service.speed_table.SpeedTableStore`.
"""

from __future__ import annotations

import logging
from typing import Any

from fastapi import Body, HTTPException, Query, Request

from sbfsem.service.render_schema import SPEED_KINDS, SPEED_TIERS, speed_set
from sbfsem.service.speed_table import SpeedTableError, SpeedTableStore

from ..json_response import SafeJSONRouter
from .admin import _login_configured, _loopback, is_admin

log = logging.getLogger(__name__)

router = SafeJSONRouter(prefix="/api")

_BODY = Body(default=None)


def _store(request: Request) -> SpeedTableStore | None:
    return getattr(request.app.state, "speed_table", None)


def edit_right(request: Request) -> str | None:
    """What lets this caller change the speeds, or ``None``: a site admin only."""
    if not is_admin(request):
        return None
    if not _login_configured(request):
        return "no sign-in"
    if _loopback(request):
        return "this machine"
    return "site admin"


def _state(request: Request, limit: int) -> dict[str, Any]:
    store = _store(request)
    overrides = store.overrides() if store is not None else {}
    right = edit_right(request)
    return {
        "kinds": [{"id": k, "label": label, "help": help} for k, label, help in SPEED_KINDS],
        "tiers": [{"id": t.id, "label": t.label} for t in SPEED_TIERS],
        "builtin": {t.id: speed_set(t.id) for t in SPEED_TIERS},
        "table": store.table() if store is not None else {
            k: {t.id: speed_set(t.id) for t in SPEED_TIERS} for k, _, _ in SPEED_KINDS},
        "changed": {kind: {tier: {"by": e.get("by"), "at": e.get("at")} for tier, e in tiers.items()}
                    for kind, tiers in overrides.items()},
        "kept": store is not None,
        "editable": right is not None and store is not None,
        "right": right,
        "history": store.history(limit=limit) if store is not None and limit else [],
    }


@router.get("/render-speeds")
def render_speeds(request: Request, limit: int = Query(100, ge=0, le=2000)):
    """Each kind of cell's Fast, Recommended and Best as they stand, and who may change them."""
    return _state(request, limit)


@router.put("/render-speeds/{kind}/{tier}")
def change_render_speed(request: Request, kind: str, tier: str, body: Any = _BODY):
    """Set one speed for one kind of cell, for everyone: a site admin's."""
    declared = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if declared != "application/json" or not isinstance(body, dict) or "set" not in body:
        raise HTTPException(status_code=400, detail='send {"set": {...}} or {"set": null} as application/json')
    store = _store(request)
    if store is None:
        raise HTTPException(status_code=409, detail="This server keeps no render speeds")
    right = edit_right(request)
    user = getattr(request.state, "user", None)
    if right is None:
        raise HTTPException(status_code=403, detail=(
            f"Changing the render speeds needs a site admin; {user or 'this account'} is not one"))
    session = getattr(request.state, "viking_session", None)
    try:
        entry = store.change(kind, tier, body["set"], user=user if isinstance(user, str) else right,
                             user_id=getattr(session, "user_id", "") or "", right=right)
    except SpeedTableError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if entry is not None:
        log.info("render speed: %s set %s %s %r -> %r (%s)", entry["user"], kind, tier,
                 entry["old"], entry["new"], right)
    return {"change": entry, **_state(request, 100)}

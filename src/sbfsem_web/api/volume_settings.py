"""The Volumes card's settings: who may change a volume's defaults, the changes, and the parameter list.

``GET /api/volumes/parameters``
    Open without sign-in, like ``/api/build``: every parameter the Volumes card
    shows, with its type, unit, meaning, source and whether it may be changed
    here (``?format=csv`` for a table).  It names no volume's values and no
    person, so it is the list James Anderson parses to choose the parameters he
    wants exposed (#ai-requests 1793414193.734589).

``GET /api/volumes/settings``
    Everyone's: for each volume the caller may open, the values in force, the
    built-in ones, which were changed (by whom, when) and whether this caller
    may change them; and the last changes, newest first.

``PUT /api/volumes/{source}/settings``
    A Reviewer's on that volume, or a site admin's (``placement``, ``flatten`` and
    ``flatten_grid`` a site admin's only, :data:`~sbfsem.service.volume_settings.ADMIN_KEYS`):
    ``{"changes": {"flip_z":
    true, "note": "..."}}`` (``null`` puts the built-in value back).  Sent as
    ``application/json`` only, as the admin tools are, so a page elsewhere cannot
    press it for a signed-in reviewer.  Each change is kept for everyone and
    logged (:class:`sbfsem.service.volume_settings.VolumeSettingsStore`).

``PUT /api/volumes/{source}/private`` (2.188.0)
    A site admin's alone: ``{"values": {"placement", "flatten", "flatten_grid"}}``
    (a key left out keeps everyone's value) kept as the caller's own placement of the
    volume (*Save for me only*), checked as a change for everyone is.  From then on every
    answer to that person, and every job they start, draws the volume with it
    (``app.private_placements``); everyone else keeps everyone's.  Not in the history:
    only what everyone sees is.  ``application/json`` only.
``DELETE /api/volumes/{source}/private``
    The caller's own placement of the volume dropped (*Back to everyone's*).  A save
    for everyone (``PUT .../settings`` with ``placement``, ``flatten`` or ``flatten_grid``)
    drops it too (*Publish for everyone*).

Who may change a volume's settings: a Viking user whose permissions on it include
``Review`` (or ``Admin``/``Administrator``, which production has not shown), and a
site admin (``SBFSEM_ADMIN_USERS``, a request from the machine itself, or anyone
when no sign-in is configured: :func:`.admin.is_admin`).  A built-in account that is
not an admin may look, not change.  Where a volume is drawn (``placement``) and how
its IPL is laid flat (``flatten``, 2.124.0) are a site admin's alone (:func:`place_right`,
2.113.0), for a webKnossos volume too.
"""

from __future__ import annotations

import logging
from typing import Any

from fastapi import Body, Depends, HTTPException, Query, Request
from fastapi.responses import Response

from sbfsem import __version__
from sbfsem.core.external import ExternalVolume
from sbfsem.core.volumes import Volumes
from sbfsem.service.volume_settings import (
    ADMIN_KEYS,
    EDIT_PERMISSIONS,
    EDITABLE,
    NOTE_MAX,
    VolumeSettingsError,
    parameters_csv,
    parameters_json,
)

from ..json_response import SafeJSONRouter
from .admin import _login_configured, _loopback, is_admin
from .inbox import me
from .routes import _require_volume, _source, _volume_access_guard, service

log = logging.getLogger(__name__)

router = SafeJSONRouter(prefix="/api", dependencies=[Depends(_volume_access_guard)])

_BODY = Body(default=None)


def edit_right(request: Request, source: str) -> str | None:
    """What lets this caller change ``source``'s settings, or ``None`` when nothing does.

    ``Review`` (the permission as the identity server spells it) on the volume,
    else ``site admin``, ``this machine`` or ``no sign-in`` (:func:`.admin.is_admin`).
    """
    session = getattr(request.state, "viking_session", None)
    if session is not None:
        held = session.volumes.get(Volumes.from_str(source).source, [])
        for permission in held:
            if permission.strip().casefold() in EDIT_PERMISSIONS:
                return permission.strip()
    return place_right(request)


def place_right(request: Request) -> str | None:
    """What lets this caller place volumes (2.113.0): ``site admin``, ``this machine`` or
    ``no sign-in`` (:func:`.admin.is_admin`), or ``None``.  Placing a volume, for their own
    view or for everyone (:data:`~sbfsem.service.volume_settings.ADMIN_KEYS`), is a site
    admin's alone: a volume's Reviewers keep its other settings."""
    if not is_admin(request):
        return None
    if not _login_configured(request):
        return "no sign-in"
    if _loopback(request):
        return "this machine"
    return "site admin"


def private_viewer_of(request: Request) -> str | None:
    """Whose private placements an answer to ``request`` draws (2.188.0): the caller's
    sign-in name (``local`` with no sign-in configured, as the personal store names it)
    while they may place volumes (:func:`place_right`), else ``None``.  A site admin who
    stops being one sees everyone's again; their kept placements wait unused."""
    who = me(request)
    if who is None or place_right(request) is None:
        return None
    return who


def _private_state(request: Request, volume: Volumes | ExternalVolume) -> dict[str, Any] | None:
    """The caller's own placement of ``volume``: ``{"values", "at"}``, or ``None``."""
    store = service(request).volume_settings
    who = private_viewer_of(request)
    if store is None or who is None:
        return None
    return store.private_of(who).get(volume.source)


def _readable(request: Request) -> list[Volumes]:
    """The volumes this caller may open (``GET /volumes``'s list): the gate's, when one applies."""
    session = getattr(request.state, "viking_session", None)
    if session is None or not request.app.state.viking.config.gate_volumes:
        return [v for v in Volumes if v.is_odata]
    return [v for v in Volumes if v.is_odata and session.may_read(v.source)]


def _volume_state(request: Request, volume: Volumes | ExternalVolume) -> dict[str, Any]:
    svc = service(request)
    builtin = svc.builtin_volume_settings(volume)
    store = svc.volume_settings
    changed = store.overrides().get(volume.source, {}) if store is not None else {}
    right = edit_right(request, volume.source)
    return {
        # Everyone's, whoever asks: the caller's own placement is under "private".
        "values": svc.volume_settings_in_force(volume, private=False),
        "private": _private_state(request, volume),
        "builtin": builtin,
        "changed": changed,
        "editable": right is not None and store is not None,
        "right": right,
        # A key that does nothing on this volume, and why: the card shows it, greyed.
        "inert": ({} if volume.vikingxml_url is not None else {
            "default_registration": "Its section transforms are not read here"}),
    }


@router.get("/volumes/parameters")
def volume_parameters(fmt: str = Query("json", alias="format", pattern="^(json|csv)$")):
    """Every parameter of a volume the Volumes card shows, for anyone (no sign-in)."""
    if fmt == "csv":
        return Response(parameters_csv(), media_type="text/csv; charset=utf-8", headers={
            "Content-Disposition": 'attachment; filename="sbfsem-volume-parameters.csv"'})
    return parameters_json(__version__)


@router.get("/volumes/settings")
def volume_settings(request: Request, limit: int = Query(200, ge=0, le=2000)):
    """Each volume's settings as they stand, who may change them, and the last changes."""
    readable = _readable(request)
    store = service(request).volume_settings
    history = (store.history(volumes={v.source for v in readable}, limit=limit)
               if store is not None and limit else [])
    user = getattr(request.state, "user", None)
    return {
        "editable_keys": list(EDITABLE),
        "note_max": NOTE_MAX,
        "kept": store is not None,
        "user": user if isinstance(user, str) else None,
        "volumes": {v.source: _volume_state(request, v) for v in readable},
        "history": history,
    }


@router.put("/volumes/{source}/settings")
def change_volume_settings(request: Request, source: str, body: Any = _BODY):
    """Change a volume's settings for everyone: a Reviewer's on it, or a site admin's."""
    found = Volumes.from_str(_source(source))
    _require_volume(request, found.source)
    declared = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    changes = body.get("changes") if isinstance(body, dict) else None
    if declared != "application/json" or not isinstance(changes, dict) or not changes:
        raise HTTPException(status_code=400, detail='send {"changes": {"key": value}} as application/json')
    # A volume from outside Viking keeps only where it is drawn (2.113.0).
    if isinstance(found, ExternalVolume) and set(changes) - set(ADMIN_KEYS):
        raise HTTPException(status_code=404, detail=(
            f"{found.display_name} has no settings to change here but where it is drawn "
            f"({', '.join(ADMIN_KEYS)})"))
    volume = found
    svc = service(request)
    store = svc.volume_settings
    if store is None:
        raise HTTPException(status_code=409, detail="This server keeps no volume settings")
    user = getattr(request.state, "user", None)
    admin_keys = sorted(set(changes) & set(ADMIN_KEYS))
    right = place_right(request) if admin_keys else edit_right(request, volume.source)
    if right is None and admin_keys:
        raise HTTPException(
            status_code=403,
            detail=(f"Where {volume.display_name} is drawn ({', '.join(admin_keys)}) is a site admin's to "
                    f"set; {user or 'this account'} is not one"))
    if right is None:
        raise HTTPException(
            status_code=403,
            detail=(f"Changing {volume.display_name}'s settings needs Review on it in Viking, or a "
                    f"site admin; {user or 'this account'} has neither"))
    # A grid is checked against the flat sheets it moves, which the store does not know.
    if changes.get("flatten_grid") is not None and getattr(volume, "has_boundary", False):
        try:
            svc.check_flatten_grid(volume.source, changes["flatten_grid"])
        except (ValueError, FileNotFoundError) as exc:  # a FlatGridError, or no sheets to measure
            raise HTTPException(status_code=400, detail=f"flatten_grid: {exc}") from exc
    session = getattr(request.state, "viking_session", None)
    try:
        entries = store.change(
            volume.source, changes, builtin=svc.builtin_volume_settings(volume),
            user=user if isinstance(user, str) else right, user_id=getattr(session, "user_id", "") or "",
            right=right, viking_name=getattr(volume, "viking_name", None),
            has_transforms=getattr(volume, "vikingxml_url", None) is not None,
            has_boundary=bool(getattr(volume, "has_boundary", False)))
    except VolumeSettingsError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    for entry in entries:
        log.info("volume setting: %s set %s %s %r -> %r (%s)", entry["user"], volume.source,
                 entry["key"], entry["old"], entry["new"], right)
    # Published for everyone: the caller's own placement of the volume, if any, is everyone's
    # now (*Publish for everyone*, 2.188.0), so it is dropped.
    cleared = bool(admin_keys) and store.clear_private(me(request), volume.source)
    if cleared:
        log.info("private placement: %s published %s for everyone; theirs dropped", user or right,
                 volume.source)
    return {"volume": volume.source, "changes": entries, "private_cleared": cleared,
            **_volume_state(request, volume)}


def _placeable(request: Request, source: str) -> tuple[Volumes | ExternalVolume, str]:
    """The volume ``source`` names and the caller's name, for a private placement: 403 unless
    a site admin with a name (a request from this machine with a sign-in configured has none)."""
    volume = Volumes.from_str(_source(source))
    _require_volume(request, volume.source)
    user = getattr(request.state, "user", None)
    if place_right(request) is None:
        raise HTTPException(status_code=403, detail=(
            f"Placing {volume.display_name} for yourself is a site admin's; {user or 'this account'} is not one"))
    who = me(request)
    if who is None:
        raise HTTPException(status_code=403, detail="Sign in to keep a placement for yourself")
    return volume, who


@router.put("/volumes/{source}/private")
def keep_private_placement(request: Request, source: str, body: Any = _BODY):
    """Keep a volume's placement, Flatten IPL and grid for the caller alone (a site admin's)."""
    volume, who = _placeable(request, source)
    declared = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    values = body.get("values") if isinstance(body, dict) else None
    if declared != "application/json" or not isinstance(values, dict):
        raise HTTPException(status_code=400, detail='send {"values": {"placement", "flatten", "flatten_grid"}} '
                                                    "as application/json")
    svc = service(request)
    store = svc.volume_settings
    if store is None:
        raise HTTPException(status_code=409, detail="This server keeps no volume settings")
    unknown = sorted(set(values) - set(ADMIN_KEYS))
    if unknown:
        raise HTTPException(status_code=400, detail=(
            f"{', '.join(unknown)} cannot be kept for yourself; these can: {', '.join(ADMIN_KEYS)}"))
    everyone = svc.volume_settings_in_force(volume, private=False)
    full = {key: values[key] if key in values else everyone.get(key) for key in ADMIN_KEYS}
    has_boundary = bool(getattr(volume, "has_boundary", False))
    if full.get("flatten_grid") is not None and has_boundary:
        try:
            svc.check_flatten_grid(volume.source, full["flatten_grid"])
        except (ValueError, FileNotFoundError) as exc:
            raise HTTPException(status_code=400, detail=f"flatten_grid: {exc}") from exc
    try:
        kept = store.set_private(who, volume.source, full, has_boundary=has_boundary)
    except VolumeSettingsError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    log.info("private placement: %s keeps %s for themself", who, volume.source)
    return {"volume": volume.source, "private": kept, **_volume_state(request, volume)}


@router.delete("/volumes/{source}/private")
def drop_private_placement(request: Request, source: str):
    """Drop the caller's own placement of a volume: they see everyone's again."""
    volume = Volumes.from_str(_source(source))
    _require_volume(request, volume.source)
    store = service(request).volume_settings
    who = me(request)
    if who is None:
        raise HTTPException(status_code=403, detail="Sign in to keep a placement for yourself")
    cleared = store.clear_private(who, volume.source) if store is not None else False
    if cleared:
        log.info("private placement: %s dropped theirs of %s", who, volume.source)
    return {"volume": volume.source, "cleared": cleared, **_volume_state(request, volume)}

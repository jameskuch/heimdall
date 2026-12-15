"""Volumes from outside Viking in the web app: which are read, and who may open them.

The service reads the file ``SBFSEM_SOURCES_FILE`` names when it starts
(:func:`configure`) and registers its volumes (:mod:`sbfsem.core.external`).
Without the variable, or with no file there, there are none: the app is what
it was.  The file holds the sources' tokens, so it lives outside the
repository, readable by the service alone (``/etc/sbfsem/sources.json`` on the
server, ``~/.sbfsem/sources.json`` on a Mac).

Who may open one is decided here, and closed by default: an account the
volume's ``readers`` names, or a request from the machine itself when no one
is signed in (a dev server, a check over SSH), as the server's tools allow
(``api/admin.py``).  Nobody else sees it listed, and every route that names it
answers as if it did not exist.  Viking's own permissions say nothing about
these volumes; the plan joins the two later
(``docs/context/data-sources-plan-2026-12-15.md`` §5).
"""

from __future__ import annotations

import logging
import os
from pathlib import Path

from fastapi import Request

from sbfsem.core import external
from sbfsem.core.external import ExternalVolume

log = logging.getLogger(__name__)

#: The file the sources are read from.
SOURCES_ENV = "SBFSEM_SOURCES_FILE"


def configure(path: str | os.PathLike[str] | None = None) -> list[ExternalVolume]:
    """Register the volumes of the sources file (``path``, else ``$SBFSEM_SOURCES_FILE``),
    in place of any registered before.  A file that cannot be read registers
    none and is logged: the Viking volumes are served either way."""
    external.clear()
    raw = path if path is not None else os.environ.get(SOURCES_ENV, "").strip()
    if not raw:
        return []
    where = Path(raw).expanduser()
    if not where.is_file():
        log.info("no sources file at %s: no volumes from outside Viking", where)
        return []
    _warn_if_open(where)
    try:
        volumes = external.load_sources_file(where)
        for volume in volumes:
            external.register(volume)
    except (OSError, ValueError) as exc:
        external.clear()
        log.error("sources file %s not used: %s", where, exc)
        return []
    for volume in volumes:
        log.info("volume from %s: %s (%s, dataset %s, %d reader(s)%s)", volume.kind, volume.name,
                 volume.display_name, volume.dataset, len(volume.readers),
                 "" if volume.token else ", no token")
    return volumes


def _warn_if_open(path: Path) -> None:
    try:
        mode = path.stat().st_mode
    except OSError:
        return
    if mode & 0o004:
        log.warning("sources file %s can be read by any account on this machine; it holds tokens "
                    "(chmod 600, or 640 with the service's group)", path)


def may_read(request: Request, volume: ExternalVolume) -> bool:
    """Whether this request may open ``volume``: a signed-in account it names
    as a reader, or the machine itself when no one is signed in."""
    user = getattr(request.state, "user", None)
    if isinstance(user, str) and user.strip():
        wanted = user.strip().casefold()
        return any(reader.casefold() == wanted for reader in volume.readers)
    from .api.admin import _loopback  # the API package imports this module

    return _loopback(request)


def readable(request: Request, name: str) -> bool | None:
    """``None`` when ``name`` is no external volume; else whether this request may open it."""
    volume = external.lookup(name)
    if volume is None:
        return None
    return may_read(request, volume)


def close() -> None:
    """Forget the volumes and close their sources' connections (the service stopping)."""
    from sbfsem.sources.webknossos import close_clients

    close_clients()
    external.clear()

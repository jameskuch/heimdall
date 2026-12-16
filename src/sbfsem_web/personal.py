"""What one person keeps for themself on the server, under their sign-in (2.119.0).

Named renders (a cell's renders under names, ``namedrenders.js``), saved Looks
(``visualizations.js``) and, since 2.125.0, Remembered renders (the one render a cell loads
with, ``renderpanel.js``) were kept in each browser alone, so a person moved them between
computers by exporting a file and importing it (the user's report of 2026-12-16).  They
are kept here now, one document per person and kind, and each browser keeps a copy of
its own, which it takes from here at each start (``personalsync.js``).

``<saves>/.personal/<person>/<kind>.json`` holds ``{"person", "rev", "updated",
"value"}``; ``<person>`` is the hash the inbox uses (``inbox._key``: the name case-folded),
so any name a sign-in gives is a safe folder, and the store's listing and its totals pass
over it as they pass over ``.inbox``.  ``value`` is the browser's own document, as the
page keeps it in its ``localStorage``: an object of cells for named and Remembered renders,
a list for Looks.  The server checks only its type and size; the page reads it with the same rules
that read its own copy.

A write names the revision it was made on (``rev``).  Another page's write since then
(another computer, another tab) is a :class:`Conflict` that carries what is kept now, so
the page makes its change again on that, and nothing either page kept is lost.
"""

from __future__ import annotations

import json
import os
import shutil
import threading
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from .inbox import InboxError, _key, person
from .saves import MIN_FREE_BYTES, QuotaError, SaveError, SaveStore, _write_atomic

#: The folder inside the saves directory.
PERSONAL_NAME = ".personal"
#: The kinds kept, and the JSON type each one's value must be.
KINDS: dict[str, type] = {"named-renders": dict, "looks": list, "cell-renders": dict}
#: The most one person's document of one kind may hold, as the JSON the page sends.
MAX_DOC_BYTES = 4 * 1024 * 1024


class PersonalError(SaveError):
    """A read or write that cannot be done, said in words the page shows."""


class Conflict(PersonalError):
    """The document changed since the revision the write was made on."""

    def __init__(self, current: Kept):
        super().__init__("Changed on another page since this one read it")
        self.current = current


@dataclass(frozen=True)
class Kept:
    value: Any
    rev: int
    updated: str | None


def _kind(kind: str) -> str:
    if kind not in KINDS:
        raise PersonalError(f"{str(kind)[:40]!r} is not something kept per person "
                            f"({', '.join(sorted(KINDS))})")
    return kind


class PersonalStore:
    """Every person's own documents, one per kind."""

    def __init__(self, saves: SaveStore, base: str | os.PathLike[str] | None = None):
        self.base = Path(base).resolve() if base else saves.base / PERSONAL_NAME
        self._lock = threading.Lock()

    def _path(self, name: str, kind: str) -> Path:
        try:
            folder = _key(name)
        except InboxError as exc:
            raise PersonalError(str(exc)) from exc
        return self.base / folder / f"{_kind(kind)}.json"

    def read(self, name: str, kind: str) -> Kept:
        """``name``'s document of ``kind``: rev 0 and an empty value when there is none."""
        path = self._path(name, kind)
        try:
            doc = json.loads(path.read_text("utf-8"))
        except FileNotFoundError:
            return Kept(KINDS[kind](), 0, None)
        except (OSError, ValueError) as exc:
            raise PersonalError(f"The server could not read your {kind}") from exc
        value = doc.get("value") if isinstance(doc, dict) else None
        if not isinstance(value, KINDS[kind]):
            value = KINDS[kind]()
        rev = doc.get("rev") if isinstance(doc, dict) else 0
        return Kept(value, rev if isinstance(rev, int) and rev >= 0 else 0, doc.get("updated") or None)

    def read_all(self, name: str) -> dict[str, Kept]:
        return {kind: self.read(name, kind) for kind in KINDS}

    def write(self, name: str, kind: str, value: Any, rev: object, *, now: datetime | None = None) -> Kept:
        """Keep ``value`` as ``name``'s document of ``kind``, made on revision ``rev``.

        :class:`Conflict` (with what is kept) when the document is no longer at ``rev``;
        :class:`QuotaError` past :data:`MAX_DOC_BYTES` or when the disk is nearly full.
        """
        try:
            name = person(name)
        except InboxError as exc:
            raise PersonalError(str(exc)) from exc
        _kind(kind)
        if not isinstance(value, KINDS[kind]):
            raise PersonalError(f"Your {kind} must be a JSON {'object' if KINDS[kind] is dict else 'list'}")
        if not isinstance(rev, int) or isinstance(rev, bool) or rev < 0:
            raise PersonalError("Say which revision this was made on (rev, a whole number)")
        body_value = json.dumps(value, separators=(",", ":"), ensure_ascii=False)
        if len(body_value.encode("utf-8")) > MAX_DOC_BYTES:
            raise QuotaError(f"Your {kind} exceed the {MAX_DOC_BYTES // (1024 * 1024)} MB kept per person: "
                             "delete some first")
        with self._lock:
            kept = self.read(name, kind)
            if kept.rev != rev:
                raise Conflict(kept)
            path = self._path(name, kind)
            path.parent.mkdir(parents=True, exist_ok=True)
            if shutil.disk_usage(path.parent).free < MIN_FREE_BYTES:
                raise QuotaError("The server's disk is too full to keep this")
            updated = (now or datetime.now(UTC)).isoformat(timespec="seconds")
            out = Kept(value, kept.rev + 1, updated)
            _write_atomic(path, json.dumps({"person": name, "rev": out.rev, "updated": updated, "value": value},
                                           ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
            return out

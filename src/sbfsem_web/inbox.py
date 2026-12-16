"""What one person sends another from the server's saves (2.98.0).

A saved workspace or Render compare is sent to one or more people by name.  Each
recipient gets a copy of their own, which waits until they next open the site: the
page asks ``GET /api/inbox`` at each start and offers what arrived in a window of its
own, so it never takes the place of what that person's Restore would bring back.

The copies live under the saves' own directory (``<saves>/.inbox``, a name the store
never lists or counts), so a copy is a hard link to the saved file on the same mount:
sending a 200 MB Render compare to five people costs no space until the sender saves
over it or deletes it (an atomic save writes a new file, so the link keeps what was
sent).  Where a link cannot be made, the file is copied, and refused when that would
leave the disk under :data:`.saves.MIN_FREE_BYTES`.

``<inbox>/<person>/`` holds one person's items, ``<id>.json`` (who sent what, when,
the note, whether it was opened) beside ``<id>.payload``; ``<person>`` is a hash of
the name case-folded, so any name Viking gives is a safe folder.  ``people.json``
names everyone who has opened the site since 2.98.0, for the Send window's list.
An item is kept until its recipient dismisses it, or for :data:`KEEP_DAYS`.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import shutil
import threading
import uuid
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path

from .saves import KINDS, MIN_FREE_BYTES, QuotaError, SaveError, SaveStore, _write_atomic

log = logging.getLogger(__name__)

#: The inbox's folder inside the saves directory.
INBOX_NAME = ".inbox"
#: Items waiting for one person at once.
MAX_ITEMS_PER_PERSON = 100
#: People one send reaches.
MAX_RECIPIENTS = 20
#: Characters of the note that travels with an item.
MAX_NOTE = 500
#: Days an item waits before it is let go unopened or undismissed.
KEEP_DAYS = 90
#: The Send window's list stops growing here.
MAX_PEOPLE = 5000
#: A name as a sign-in gives it: printable, no slashes, at most 100 characters.
_PERSON = re.compile(r"^[^\x00-\x1f\x7f/\\]{1,100}$")
_ID = re.compile(r"^[0-9a-f]{32}$")
#: How often one person's last visit is written down, at most.
_SEEN_EVERY = timedelta(hours=1)


class InboxError(SaveError):
    """A send or a read that cannot be done, said in words the page shows."""


@dataclass(frozen=True)
class Received:
    id: str
    sender: str
    kind: str
    name: str
    note: str
    sent: str
    opened: str | None
    bytes: int


def person(name: object) -> str:
    """``name`` as a recipient, or :class:`InboxError`."""
    text = str(name or "").strip()
    if not _PERSON.match(text):
        raise InboxError(f"{text[:40]!r} is not a name a person signs in with")
    return text


def _key(name: str) -> str:
    return hashlib.sha256(person(name).casefold().encode("utf-8")).hexdigest()[:32]


def _now() -> datetime:
    return datetime.now(UTC)


class Inbox:
    """Every person's items, and the names of the people who have opened the site."""

    def __init__(self, saves: SaveStore, base: str | os.PathLike[str] | None = None):
        self.saves = saves
        self.base = Path(base).resolve() if base else saves.base / INBOX_NAME
        self._lock = threading.Lock()
        self._seen_at: dict[str, datetime] = {}

    def ensure_base(self) -> None:
        self.base.mkdir(parents=True, exist_ok=True)

    # -- people -------------------------------------------------------------
    def _people_path(self) -> Path:
        return self.base / "people.json"

    def _read_people(self) -> dict[str, dict]:
        try:
            data = json.loads(self._people_path().read_text("utf-8"))
        except (OSError, ValueError):
            return {}
        return {str(k): v for k, v in data.items() if isinstance(v, dict)} if isinstance(data, dict) else {}

    def seen(self, name: str, *, now: datetime | None = None) -> None:
        """Note that ``name`` opened the site (at most once an hour per person)."""
        name = person(name)
        folded = name.casefold()
        now = now or _now()
        last = self._seen_at.get(folded)
        if last is not None and now - last < _SEEN_EVERY:
            return
        with self._lock:
            people = self._read_people()
            if folded not in people and len(people) >= MAX_PEOPLE:
                return
            people[folded] = {"name": name, "seen": now.isoformat(timespec="seconds")}
            self.ensure_base()
            _write_atomic(self._people_path(), json.dumps(people, indent=1, sort_keys=True).encode("utf-8"))
            self._seen_at[folded] = now

    def people(self, also: Iterable[str] = ()) -> list[str]:
        """Everyone who has opened the site since 2.98.0, and ``also`` (the built-in accounts),
        each once, by name."""
        names = {v.get("name", k).casefold(): str(v.get("name", k)) for k, v in self._read_people().items()}
        for extra in also:
            names.setdefault(str(extra).casefold(), str(extra))
        return sorted(names.values(), key=str.casefold)

    # -- items --------------------------------------------------------------
    def _dir(self, name: str) -> Path:
        return self.base / _key(name)

    def _meta(self, name: str, item_id: str) -> tuple[Path, dict]:
        if not _ID.match(item_id or ""):
            raise InboxError("No such item")
        path = self._dir(name) / f"{item_id}.json"
        try:
            meta = json.loads(path.read_text("utf-8"))
        except (OSError, ValueError) as exc:
            raise InboxError("No such item: it was dismissed, or it was sent to someone else") from exc
        return path, meta

    @staticmethod
    def _received(item_id: str, meta: dict) -> Received:
        return Received(
            id=item_id, sender=str(meta.get("from") or ""), kind=str(meta.get("kind") or ""),
            name=str(meta.get("name") or ""), note=str(meta.get("note") or ""), sent=str(meta.get("sent") or ""),
            opened=meta.get("opened") or None, bytes=int(meta.get("bytes") or 0),
        )

    def items(self, name: str, *, now: datetime | None = None) -> list[Received]:
        """``name``'s items, newest first; those past :data:`KEEP_DAYS` are let go here."""
        folder = self._dir(name)
        if not folder.is_dir():
            return []
        cutoff = (now or _now()) - timedelta(days=KEEP_DAYS)
        out = []
        for path in folder.glob("*.json"):
            item_id = path.stem
            if not _ID.match(item_id):
                continue
            try:
                meta = json.loads(path.read_text("utf-8"))
                sent = datetime.fromisoformat(str(meta.get("sent")))
            except (OSError, ValueError):
                continue
            if sent < cutoff:
                self._remove(folder, item_id)
                continue
            out.append(self._received(item_id, meta))
        return sorted(out, key=lambda r: (r.sent, r.id), reverse=True)

    def send(self, sender: str, to: Iterable[str], path: str, name: str, kind: str, note: str = "",
             *, now: datetime | None = None) -> dict:
        """Send the saved document ``path``/``name`` of ``kind`` to each of ``to``: a copy each,
        made before any is kept, so a send that cannot reach everyone reaches nobody."""
        sender = person(sender)
        recipients: dict[str, str] = {}
        for raw in to:
            who = person(raw)
            recipients.setdefault(who.casefold(), who)
        if not recipients:
            raise InboxError("Name at least one person to send it to")
        if len(recipients) > MAX_RECIPIENTS:
            raise InboxError(f"At most {MAX_RECIPIENTS} people at once")
        if kind not in KINDS:
            raise InboxError(f"No kind of document named {kind!r}")
        note = str(note or "").strip()
        if len(note) > MAX_NOTE:
            raise InboxError(f"A note is at most {MAX_NOTE} characters")
        source = self.saves.copy_out(path, name, kind)
        size = source.stat().st_size
        for who in recipients.values():
            folder = self._dir(who)
            if folder.is_dir() and sum(1 for _ in folder.glob("*.json")) >= MAX_ITEMS_PER_PERSON:
                raise QuotaError(f"{who} has {MAX_ITEMS_PER_PERSON} items waiting already")
        stamp = (now or _now()).isoformat(timespec="seconds")
        made: list[tuple[Path, str]] = []
        try:
            for who in recipients.values():
                folder = self._dir(who)
                folder.mkdir(parents=True, exist_ok=True)
                item_id = uuid.uuid4().hex
                self._place(source, folder / f"{item_id}.payload", size)
                made.append((folder, item_id))
                meta = {"from": sender, "to": who, "kind": kind, "name": source.name.removesuffix(KINDS[kind]),
                        "path": path, "note": note, "sent": stamp, "opened": None, "bytes": size}
                _write_atomic(folder / f"{item_id}.json", json.dumps(meta, indent=1).encode("utf-8"))
        except BaseException:
            for folder, item_id in made:
                self._remove(folder, item_id)
            raise
        log.info("inbox: %s sent %s %r to %d people", sender, kind, name, len(made))
        return {"sent": sorted(recipients.values(), key=str.casefold), "bytes": size, "at": stamp}

    @staticmethod
    def _place(source: Path, target: Path, size: int) -> None:
        """A hard link to ``source`` where the mount allows one, else a copy (refused when
        the disk would drop under :data:`.saves.MIN_FREE_BYTES`)."""
        try:
            os.link(source, target)
            return
        except OSError:
            pass
        if shutil.disk_usage(target.parent).free - size < MIN_FREE_BYTES:
            raise QuotaError("The server's disk is too full to send this")
        tmp = target.with_name(f".{target.name}.{uuid.uuid4().hex}.tmp")
        try:
            shutil.copyfile(source, tmp)
            tmp.replace(target)
        finally:
            tmp.unlink(missing_ok=True)

    def payload(self, name: str, item_id: str) -> tuple[Path, Received]:
        """The file of ``name``'s item and what it is."""
        _, meta = self._meta(name, item_id)
        path = self._dir(name) / f"{item_id}.payload"
        if not path.is_file():
            raise InboxError("The item's file is gone")
        return path, self._received(item_id, meta)

    def mark_opened(self, name: str, item_id: str, *, now: datetime | None = None) -> Received:
        path, meta = self._meta(name, item_id)
        if not meta.get("opened"):
            meta["opened"] = (now or _now()).isoformat(timespec="seconds")
            _write_atomic(path, json.dumps(meta, indent=1).encode("utf-8"))
        return self._received(item_id, meta)

    def dismiss(self, name: str, item_id: str) -> None:
        self._meta(name, item_id)
        self._remove(self._dir(name), item_id)

    @staticmethod
    def _remove(folder: Path, item_id: str) -> None:
        (folder / f"{item_id}.payload").unlink(missing_ok=True)
        (folder / f"{item_id}.json").unlink(missing_ok=True)

"""Every label in a volume, kept on the server and brought up to date by what changed.

Asked for on 2026-12-16: Find pressed with nothing typed lists every label the
volume's structures carry.  The list is read from Viking once, kept on the
server's disk (``<cache>/labels/<volume>.json``), and after that only the
structures Viking wrote since the newest change already seen are read: a label
added, changed or taken away moves its structure's ``LastModified``.

A structure deleted in Viking moves nothing that can be asked about, so each
update also counts the labeled structures (one ``$count``, 0.04 s); when the
count is not the one kept, the whole list is read again.  So is it when the
person asks (*Read all again*), when the kept file is from another version of
this module, and when no file is kept.  The whole list is 3,000 to 14,000 rows,
0.3 to 3.7 s, on Inferior, Temporal, RC1 and RC2; what changed in a week is
about 100 rows, 0.04 s (2026-12-16).

Times are Viking's own (``LastModified``, UTC digits: :func:`~sbfsem.io.odata.odata_utc`),
never this server's clock, and each read starts :data:`OVERLAP_S` before the
newest change seen, so a row written in the same second is not missed.  A row
read twice is the same row: applying it again changes nothing.
"""

from __future__ import annotations

import json
import logging
import os
import re
import tempfile
import threading
import time
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from ..io.odata import ODataClient, ODataError, odata_utc

__all__ = ["LABELS_VERSION", "OVERLAP_S", "LabelIndex", "LabelState", "label_counts"]

log = logging.getLogger(__name__)

#: The kept file's layout; a file of another version is read again in full.
LABELS_VERSION = 1

#: Seconds before the newest change seen that the next read of changes starts:
#: an OData instant is to the second, and Viking may write two rows in one.
OVERLAP_S = 60.0

#: A structure as kept: its label exactly as Viking stores it, its type and its parent.
Row = tuple[str, int | None, int | None]


@dataclass
class LabelState:
    """One volume's labeled structures as last read, and when.

    ``rows`` holds every structure whose label is not null, a blank one included,
    so the count of them can be compared with Viking's; the list leaves blanks out.
    ``stamp`` is the newest ``LastModified`` seen (Viking's clock); ``full_at`` and
    ``checked_at`` are this server's (POSIX seconds) for the last whole read and
    the last update of any kind."""

    rows: dict[int, Row] = field(default_factory=dict)
    stamp: datetime | None = None
    full_at: float = 0.0
    checked_at: float = 0.0

    def to_json(self) -> dict[str, Any]:
        return {
            "version": LABELS_VERSION,
            "stamp": self.stamp.isoformat() if self.stamp else None,
            "full_at": self.full_at,
            "checked_at": self.checked_at,
            # [id, label, type, parent]: a list, as JSON keys are text.
            "rows": [[i, *row] for i, row in sorted(self.rows.items())],
        }

    @classmethod
    def from_json(cls, data: Mapping[str, Any]) -> LabelState | None:
        """The state a file holds, or ``None`` for a file of another version or one
        that does not read."""
        if not isinstance(data, Mapping) or data.get("version") != LABELS_VERSION:
            return None
        try:
            rows = {int(r[0]): (str(r[1]), _int(r[2]), _int(r[3])) for r in data.get("rows") or ()}
            stamp = odata_utc(data["stamp"]) if data.get("stamp") else None
            return cls(rows=rows, stamp=stamp, full_at=float(data.get("full_at") or 0.0),
                       checked_at=float(data.get("checked_at") or 0.0))
        except (TypeError, ValueError, IndexError, KeyError):
            return None


@dataclass
class LabelRead:
    """What one call of :meth:`LabelIndex.update` did: the state, how it was read
    (``full``, ``changes`` or ``kept``: Viking did not answer and the kept list
    stands), why a whole read was made, and how many rows it read."""

    state: LabelState
    read: str
    why: str = ""
    rows_read: int = 0
    note: str = ""


def _int(value: Any) -> int | None:
    return None if value is None else int(value)


def _row(raw: Mapping[str, Any]) -> tuple[int, Row | None, datetime | None] | None:
    """``(id, kept row or None for a structure with no label, its LastModified)``."""
    if raw.get("ID") is None:
        return None
    label = raw.get("Label")
    kept = None if label is None else (str(label), _int(raw.get("TypeID")), _int(raw.get("ParentID")))
    return int(raw["ID"]), kept, odata_utc(raw.get("LastModified"))


def _newest(stamps: Iterable[datetime | None], start: datetime | None) -> datetime | None:
    found = [s for s in stamps if s is not None]
    if start is not None:
        found.append(start)
    return max(found) if found else None


_UNSAFE = re.compile(r"[^A-Za-z0-9_.-]")


class LabelIndex:
    """Each volume's label list, kept in ``directory`` (in memory alone when it is
    ``None``), one update at a time per volume."""

    def __init__(self, directory: str | os.PathLike[str] | None, *,
                 clock: Callable[[], float] = time.time):
        self.directory = Path(directory) if directory is not None else None
        self.clock = clock
        self._lock = threading.Lock()
        self._locks: dict[str, threading.Lock] = {}
        self._memory: dict[str, LabelState] = {}

    def _volume_lock(self, source: str) -> threading.Lock:
        with self._lock:
            return self._locks.setdefault(source, threading.Lock())

    def path(self, source: str) -> Path | None:
        if self.directory is None:
            return None
        return self.directory / f"{_UNSAFE.sub('_', source)}.json"

    def kept(self, source: str) -> LabelState | None:
        """The state kept for ``source``, from memory or its file."""
        held = self._memory.get(source)
        if held is not None:
            return held
        path = self.path(source)
        if path is None or not path.is_file():
            return None
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            log.warning("label list %s not read (%s): read again from Viking", path, exc)
            return None
        state = LabelState.from_json(data)
        if state is not None:
            self._memory[source] = state
        return state

    def _keep(self, source: str, state: LabelState) -> None:
        self._memory[source] = state
        path = self.path(source)
        if path is None:
            return
        path.parent.mkdir(parents=True, exist_ok=True)
        # Written beside it and moved over it: a reader never sees half a file.
        fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{path.stem}.", suffix=".tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                json.dump(state.to_json(), fh, separators=(",", ":"))
            os.replace(tmp, path)
        except BaseException:
            Path(tmp).unlink(missing_ok=True)
            raise

    def update(self, client: ODataClient, source: str, *, full: bool = False) -> LabelRead:
        """Bring ``source``'s list up to date and keep it.  ``full`` reads it whole."""
        with self._volume_lock(source):
            kept = self.kept(source)
            try:
                if kept is None or full:
                    return self._read_all(client, source, "asked" if kept is not None else "first")
                return self._read_changes(client, source, kept)
            except ODataError as exc:
                if kept is None:
                    raise
                log.warning("labels of %s: Viking did not answer (%s); the list kept is used", source, exc)
                return LabelRead(kept, "kept", note=str(exc))

    def _read_all(self, client: ODataClient, source: str, why: str) -> LabelRead:
        # Viking's newest change before the rows: anything written while they are read
        # is at or after it, so the next read of changes finds it.
        newest = client.newest_structure_change()
        raw = client.labeled_structures()
        rows: dict[int, Row] = {}
        stamps = []
        for item in raw:
            parsed = _row(item)
            if parsed is None or parsed[1] is None:
                continue
            rows[parsed[0]] = parsed[1]
            stamps.append(parsed[2])
        now = self.clock()
        state = LabelState(rows=rows, stamp=_newest(stamps, newest), full_at=now, checked_at=now)
        self._keep(source, state)
        log.info("labels of %s read whole (%s): %d labeled structures", source, why, len(rows))
        return LabelRead(state, "full", why=why, rows_read=len(raw))

    def _read_changes(self, client: ODataClient, source: str, kept: LabelState) -> LabelRead:
        if kept.stamp is None:
            return self._read_all(client, source, "first")
        changed = client.structures_changed_since(kept.stamp - timedelta(seconds=OVERLAP_S))
        rows = dict(kept.rows)
        stamps = []
        for item in changed:
            parsed = _row(item)
            if parsed is None:
                continue
            sid, row, stamp = parsed
            stamps.append(stamp)
            if row is None:
                rows.pop(sid, None)
            else:
                rows[sid] = row
        # A structure deleted in Viking leaves no row to read: the count says so.
        viking = client.count(f"{client.base_url}Structures?$filter=Label ne null&$select=ID&$top=0")
        if viking != len(rows):
            log.info("labels of %s: %d labeled structures in Viking, %d kept after %d changes: read whole",
                     source, viking, len(rows), len(changed))
            return self._read_all(client, source, "count")
        state = LabelState(rows=rows, stamp=_newest(stamps, kept.stamp), full_at=kept.full_at,
                           checked_at=self.clock())
        self._keep(source, state)
        return LabelRead(state, "changes", rows_read=len(changed))


def label_counts(rows: Mapping[int, Row], type_name: Callable[[int | None], str]) -> list[dict[str, Any]]:
    """The list as the page shows it: each label once, with how many structures carry
    it, how many of those are cells (no parent), and how many of each type, most
    first.  Blank labels are left out.  Sorted by label, ignoring case.

    A label is taken without the spaces around it, as Find's table shows it: Viking
    holds "ON BP " beside "ON BP" (Temporal c87646), and two rows that look alike
    would each count only part.  Case still tells labels apart ("on bp" is its own
    row), as it tells people a label was typed differently."""
    by_label: dict[str, dict[str, Any]] = {}
    for raw, type_id, parent in rows.values():
        label = raw.strip()
        if not label:
            continue
        entry = by_label.setdefault(label, {"label": label, "structures": 0, "cells": 0, "types": {}})
        entry["structures"] += 1
        if parent is None:
            entry["cells"] += 1
        name = type_name(type_id)
        entry["types"][name] = entry["types"].get(name, 0) + 1
    out = []
    for entry in by_label.values():
        entry["types"] = sorted(entry["types"].items(), key=lambda kv: (-kv[1], kv[0]))
        out.append(entry)
    return sorted(out, key=lambda e: (e["label"].casefold(), e["label"]))

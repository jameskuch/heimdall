"""Cells marked Complete, Incomplete or Not one cell by the lab (Advanced Find's marks, 2.213.0).

James's request of 2026-12-21: "Build the calibrated confidence and let me mark cells".  A person who
may read a volume marks one of its cells **Complete** or **Incomplete**, or clears the mark.  The marks
are the labels :mod:`sbfsem.analysis.calibration` learns Advanced Find's *Confidence* from, so they are
kept for the volume, not for the person: everyone who may read the volume sees the same marks, each
with who made it and when.

Kept under the volume settings' own directory (``<SBFSEM_VOLUME_SETTINGS_DIR>/cell-marks``), which the
service may already write (CLAUDE.md ground rule 10: no new directory for the unit):

* ``marks.json``: ``{"volumes": {"RC1": {"476": {"mark": "complete", "by": "jkuchen", "at": UTC}}}}``,
  the volume as the server names it (an ID is numbered per volume, ground rule 11), replaced whole so
  a reader sees the old file or the new one.
* ``audit.jsonl``: one line per change, appended, never rewritten: ``at``, ``user``, ``volume``,
  ``id``, ``old`` and ``new`` (a mark or null).
* ``features.json``: each marked cell's measures as Advanced Find last saw them (``Likely_pct``,
  ``HasSoma``, ``Pieces`` ...), so a volume not searched now still lends its marks to its kind's fit.
  Not history: rewritten whenever a search sees the cell again.

Every read checks the file's size and modification time, so another process's change is seen; a
write holds a lock file, so two writers do not lose each other's change.
"""

from __future__ import annotations

import contextlib
import json
import math
import os
import threading
import uuid
from collections.abc import Iterable, Iterator, Mapping
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

try:  # POSIX; a Windows checkout runs one process and needs no file lock.
    import fcntl
except ImportError:  # pragma: no cover - not on the server
    fcntl = None  # type: ignore[assignment]

__all__ = ["FEATURE_KEYS", "MARKS", "MARK_WORDS", "CellMarkError", "CellMarkStore"]

#: The marks a cell may have.  ``not_one_cell`` (James, 2026-12-21: "Add the third mark"): a merge of cells or a
#: fragment of one, not a cell at all.  The calibration counts it as not complete; it is kept as its own mark so a
#: webKnossos cell survey can later learn its merges and fragments from it.
MARKS = ("complete", "incomplete", "not_one_cell")
MARK_WORDS = {"complete": "Complete", "incomplete": "Incomplete", "not_one_cell": "Not one cell"}
#: The row measures kept beside a mark (every kind's :data:`~sbfsem.analysis.calibration.FEATURES`).
FEATURE_KEYS = ("Likely_pct", "RankedBy", "HasSoma", "Pieces", "Annotations", "OffEdgeMarks", "Cut_pct",
                "CoreSpan_um")
#: The most IDs one request may ask the marks of.
MAX_ASK = 20_000


class CellMarkError(ValueError):
    """A mark that cannot be kept as sent."""


def _now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds").replace("+00:00", "Z")


def _write_atomic(path: Path, body: bytes) -> None:
    tmp = path.with_name(f"{path.name}.{uuid.uuid4().hex}.tmp")
    try:
        tmp.write_bytes(body)
        tmp.replace(path)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


def _clean_feature(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return float(value) if math.isfinite(float(value)) else None
    if hasattr(value, "item"):   # a NumPy scalar
        return _clean_feature(value.item())
    text = str(value)
    return text[:80] if text else None


class CellMarkStore:
    """The marks of every volume's cells (``marks.json``), their history (``audit.jsonl``) and the
    measures last seen of each marked cell (``features.json``)."""

    MARKS_FILE = "marks.json"
    AUDIT = "audit.jsonl"
    FEATURES = "features.json"
    LOCK = ".lock"

    def __init__(self, base: str | os.PathLike[str]) -> None:
        self.base = Path(base)
        self._lock = threading.Lock()
        self._seen: dict[str, tuple[int, int] | None] = {}
        self._cache: dict[str, dict[str, dict[str, dict[str, Any]]]] = {}

    def ensure_base(self) -> None:
        self.base.mkdir(parents=True, exist_ok=True)

    @contextlib.contextmanager
    def _locked(self) -> Iterator[None]:
        with self._lock:
            self.ensure_base()
            with open(self.base / self.LOCK, "a+", encoding="utf-8") as handle:
                if fcntl is not None:
                    fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
                try:
                    yield
                finally:
                    if fcntl is not None:
                        fcntl.flock(handle.fileno(), fcntl.LOCK_UN)

    def _read(self, name: str) -> dict[str, dict[str, dict[str, Any]]]:
        """``volume -> id (text) -> entry`` from ``name``, re-read only when the file changed."""
        path = self.base / name
        try:
            stat = path.stat()
        except FileNotFoundError:
            self._seen[name], self._cache[name] = None, {}
            return {}
        seen = (stat.st_mtime_ns, stat.st_size)
        if seen != self._seen.get(name):
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
            except ValueError:
                data = {}
            volumes = data.get("volumes") if isinstance(data, dict) else None
            clean: dict[str, dict[str, dict[str, Any]]] = {}
            for volume, cells in (volumes or {}).items():
                if isinstance(cells, dict):
                    kept = {str(i): dict(e) for i, e in cells.items() if isinstance(e, dict)}
                    if name == self.MARKS_FILE:
                        kept = {i: e for i, e in kept.items() if e.get("mark") in MARKS}
                    if kept:
                        clean[str(volume)] = kept
            self._seen[name], self._cache[name] = seen, clean
        return self._cache[name]

    def _write(self, name: str, volumes: Mapping[str, Any]) -> None:
        body = json.dumps({"volumes": volumes}, indent=1, sort_keys=True, ensure_ascii=False)
        _write_atomic(self.base / name, (body + "\n").encode("utf-8"))
        self._seen[name] = None

    # -- reading ---------------------------------------------------------------------------

    def marks(self, volume: str, ids: Iterable[int] | None = None) -> dict[int, dict[str, Any]]:
        """``id -> {"mark", "by", "at"}`` of ``volume``'s marked cells (only ``ids`` when given)."""
        with self._lock:
            cells = self._read(self.MARKS_FILE).get(str(volume), {})
            wanted = None if ids is None else {str(int(i)) for i in ids}
            return {int(i): dict(e) for i, e in cells.items() if wanted is None or i in wanted}

    def volumes(self) -> list[str]:
        """Every volume with at least one mark."""
        with self._lock:
            return sorted(self._read(self.MARKS_FILE))

    def features(self, volume: str) -> dict[int, dict[str, Any]]:
        """``id -> measures`` last seen of ``volume``'s marked cells."""
        with self._lock:
            return {int(i): dict(e) for i, e in self._read(self.FEATURES).get(str(volume), {}).items()}

    def revision(self) -> tuple[Any, ...]:
        """Changes whenever a mark or a kept measure does (what a fit is good for)."""
        out: list[Any] = []
        for name in (self.MARKS_FILE, self.FEATURES):
            try:
                stat = (self.base / name).stat()
                out.append((stat.st_mtime_ns, stat.st_size))
            except FileNotFoundError:
                out.append(None)
        return tuple(out)

    # -- writing ---------------------------------------------------------------------------

    def set_mark(self, volume: str, structure_id: int, mark: str | None, *, user: str,
                 features: Mapping[str, Any] | None = None, viking_name: str | None = None) -> dict[str, Any]:
        """Mark ``structure_id`` of ``volume`` (``None`` clears it), as ``user``; ``features``, the cell's
        measures when the server has them.  Returns the audit entry (``changed`` false when the mark was
        already so; nothing is then written)."""
        volume = str(volume).strip()
        if not volume:
            raise CellMarkError("A mark needs its volume: an ID is numbered per volume")
        try:
            structure_id = int(structure_id)
        except (TypeError, ValueError):
            raise CellMarkError("A cell's ID is a whole number") from None
        if structure_id <= 0:
            raise CellMarkError("A cell's ID is a whole number above 0")
        if mark is not None and mark not in MARKS:
            raise CellMarkError(f"A mark is one of {', '.join(MARKS)}, or none to clear it")
        user = str(user or "").strip() or "local"
        key = str(structure_id)
        with self._locked():
            all_marks = {v: {i: dict(e) for i, e in c.items()} for v, c in self._read(self.MARKS_FILE).items()}
            cells = all_marks.setdefault(volume, {})
            old = cells.get(key, {}).get("mark")
            entry = {"at": _now(), "user": user, "volume": volume, "id": structure_id, "old": old, "new": mark,
                     "changed": old != mark}
            if viking_name:
                entry["viking_name"] = viking_name
            if old == mark:
                return entry
            if mark is None:
                cells.pop(key, None)
            else:
                cells[key] = {"mark": mark, "by": user, "at": entry["at"]}
            if not cells:
                all_marks.pop(volume, None)
            self._write(self.MARKS_FILE, all_marks)
            line = {k: v for k, v in entry.items() if k != "changed"}
            with open(self.base / self.AUDIT, "a", encoding="utf-8") as handle:
                handle.write(json.dumps(line, ensure_ascii=False) + "\n")
            if mark is None:   # its measures go with the mark
                self._keep_features(volume, {})
            elif features:
                self._keep_features(volume, {structure_id: features})
        return entry

    def _keep_features(self, volume: str, rows: Mapping[int, Mapping[str, Any]]) -> bool:
        """Keep the measures of ``rows`` (marked cells only); the lock held.  Whether anything changed."""
        marked = self._read(self.MARKS_FILE).get(volume, {})
        held = {v: {i: dict(e) for i, e in c.items()} for v, c in self._read(self.FEATURES).items()}
        cells = held.setdefault(volume, {})
        changed = False
        for i, values in rows.items():
            key = str(int(i))
            if key not in marked:
                continue
            clean = {k: _clean_feature(values.get(k)) for k in FEATURE_KEYS if k in values}
            if cells.get(key, {}).get("values") != clean:
                cells[key] = {"values": clean, "seen": _now()}
                changed = True
        for key in [k for k in cells if k not in marked]:   # a mark cleared: its measures go too
            cells.pop(key)
            changed = True
        if not cells:
            held.pop(volume, None)
        if changed:
            self._write(self.FEATURES, held)
        return changed

    def keep_features(self, volume: str, rows: Mapping[int, Mapping[str, Any]]) -> bool:
        """Keep what a search saw of ``volume``'s marked cells, for the next fit of their kind."""
        with self._locked():
            return self._keep_features(str(volume), rows)

    def audit(self, volume: str | None = None, *, limit: int = 500) -> list[dict[str, Any]]:
        """The newest changes first (only ``volume``'s when given)."""
        path = self.base / self.AUDIT
        try:
            lines = path.read_text(encoding="utf-8").splitlines()
        except FileNotFoundError:
            return []
        out = []
        for line in reversed(lines):
            try:
                entry = json.loads(line)
            except ValueError:
                continue
            if volume is None or entry.get("volume") == volume:
                out.append(entry)
                if len(out) >= limit:
                    break
        return out

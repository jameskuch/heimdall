"""The render speeds a site admin set for each kind of cell, and who set them.

The More menus' render speeds (Fast, Recommended and Best, 2.79.0:
:data:`.render_schema.SPEED_TIERS`) set one render whatever a cell was annotated
with.  Since 2.97.0 each is chosen by the cell's annotations too
(:data:`.render_schema.SPEED_KINDS`: discs only, discs and traced outlines, traced
outlines only), the user's request of 2026-12-15, and a site admin sets the nine
for everyone from the Settings tab (the user's decision the same day: "Site
admins, for all").  Every kind starts with the tier's own set, so nothing changes
until one is set.

:class:`SpeedTableStore` keeps the sets that differ from the tier's own
(``speed-table.json``, replaced whole so a reader sees the old file or the new
one) and every change (``speed-table-audit.jsonl``, one line each, appended).  It
lives in the site settings directory beside the volumes' settings
(``SBFSEM_VOLUME_SETTINGS_DIR``), which the service may already write
(CLAUDE.md ground rule 10).

A speed is a render the app builds, nothing else: :func:`clean_speed_set` keeps
the options that make the surface (the view's, such as Clip IPL, are each
page's own), each in the range the render panel allows, and a technique the app
offers.  The library, the bare API and ``sbfsem-measure`` keep the tiers' own
sets (CLAUDE.md ground rule 1): only the web app reads this table.
"""

from __future__ import annotations

import contextlib
import json
import math
import os
import threading
from collections.abc import Iterator, Mapping
from pathlib import Path
from typing import Any

from .render_schema import FIELDS, SPEED_KIND_IDS, SPEED_TIERS, speed_set
from .volume_settings import _utc_now, _write_atomic

try:  # POSIX; a Windows checkout runs one process and needs no file lock.
    import fcntl
except ImportError:  # pragma: no cover - not on the server
    fcntl = None  # type: ignore[assignment]

__all__ = ["SPEED_KEYS", "SpeedTableError", "SpeedTableStore", "clean_speed_set", "builtin_table"]

#: The options a speed may set: every one that makes the surface.
SPEED_KEYS: tuple[str, ...] = tuple(f.key for f in FIELDS if f.scope != "view" and f.in_render)
_FIELD = {f.key: f for f in FIELDS}
_TIER_IDS = tuple(t.id for t in SPEED_TIERS)


class SpeedTableError(ValueError):
    """A speed that cannot be kept, and why."""


def _number(key: str, value: Any, *, integer: bool = False) -> float | int:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise SpeedTableError(f"{key} takes a number, not {value!r}")
    f = _FIELD[key]
    if f.min is not None and value < f.min or f.max is not None and value > f.max:
        raise SpeedTableError(f"{key} takes {f.min} to {f.max}, not {value!r}")
    if integer:
        if float(value) != int(value):
            raise SpeedTableError(f"{key} takes a whole number, not {value!r}")
        return int(value)
    return float(value)


def clean_speed_set(value: Any) -> dict[str, Any]:
    """``value`` as a speed's options, or :class:`SpeedTableError` saying what is wrong.

    Only the options that make the surface (:data:`SPEED_KEYS`), each as the render
    panel bounds it; the technique (``method``) must be named and be one the app
    builds (not a retired pathway, 2.57.0).  The options a set leaves out are the
    app's defaults when it is used, as with the tiers' own.
    """
    if not isinstance(value, Mapping) or not value:
        raise SpeedTableError("A speed is a set of render options: {\"method\": ..., ...}")
    unknown = sorted(k for k in value if k not in SPEED_KEYS)
    if unknown:
        raise SpeedTableError(
            f"A speed sets the options that make the surface; not {', '.join(map(str, unknown))}")
    if "method" not in value:
        raise SpeedTableError("A speed names its technique (method)")
    out: dict[str, Any] = {}
    for key in SPEED_KEYS:  # in the schema's order, so two equal sets read the same
        if key not in value:
            continue
        f, v = _FIELD[key], value[key]
        if f.kind == "enum":
            allowed = [c[0] for c in f.choices if c[0] not in f.retired_choices]
            if v not in allowed:
                raise SpeedTableError(f"{key} takes {', '.join(map(str, allowed))}, not {v!r}")
            out[key] = v
        elif f.kind == "bool":
            if not isinstance(v, bool):
                raise SpeedTableError(f"{key} takes true or false, not {v!r}")
            out[key] = v
        elif f.kind == "optfloat":
            out[key] = None if v is None else _number(key, v)
        else:  # int, float, percent, numchoice
            out[key] = _number(key, v, integer=f.kind == "int")
    return out


def builtin_table() -> dict[str, dict[str, dict[str, Any]]]:
    """Every kind's speeds as the schema ships them: the tiers' own sets."""
    return {kind: {tier: speed_set(tier) for tier in _TIER_IDS} for kind in SPEED_KIND_IDS}


def _check_slot(kind: str, tier: str) -> None:
    if kind not in SPEED_KIND_IDS:
        raise SpeedTableError(f"No kind of cell named {kind!r}; the kinds are {', '.join(SPEED_KIND_IDS)}")
    if tier not in _TIER_IDS:
        raise SpeedTableError(f"No render speed named {tier!r}; the speeds are {', '.join(_TIER_IDS)}")


class SpeedTableStore:
    """The speeds set for a kind of cell (``speed-table.json``) and every change (``speed-table-audit.jsonl``).

    ``speed-table.json`` is ``{"speeds": {"traced": {"fast": {"set": {...}, "by":
    "jkuchen", "at": "2026-12-15T19:00:00Z"}}}}``: only the sets that differ from the
    tier's own.  A change back to the tier's own removes its entry, and is logged like
    any other.  Each line of the log: ``at`` (UTC), ``user``, ``user_id``, ``right``,
    ``kind``, ``tier``, ``old`` and ``new`` (the sets in force before and after) and
    ``builtin`` (the tier's own).

    Every read checks the file's size and modification time, so a change made by
    another process is seen; a write holds a lock file, so two writers do not lose
    each other's change.
    """

    FILE = "speed-table.json"
    AUDIT = "speed-table-audit.jsonl"
    LOCK = ".speed-table.lock"

    def __init__(self, base: str | os.PathLike[str]) -> None:
        self.base = Path(base)
        self._lock = threading.Lock()
        self._seen: tuple[int, int] | None = None
        self._cache: dict[str, dict[str, dict[str, Any]]] = {}

    def ensure_base(self) -> None:
        self.base.mkdir(parents=True, exist_ok=True)

    @property
    def path(self) -> Path:
        return self.base / self.FILE

    @property
    def audit_path(self) -> Path:
        return self.base / self.AUDIT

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

    def _read(self) -> dict[str, dict[str, dict[str, Any]]]:
        try:
            stat = self.path.stat()
        except FileNotFoundError:
            self._seen, self._cache = None, {}
            return {}
        seen = (stat.st_mtime_ns, stat.st_size)
        if seen != self._seen:
            data = json.loads(self.path.read_text(encoding="utf-8"))
            speeds = data.get("speeds") if isinstance(data, dict) else None
            clean: dict[str, dict[str, dict[str, Any]]] = {}
            for kind, tiers in (speeds or {}).items():
                if kind not in SPEED_KIND_IDS or not isinstance(tiers, dict):
                    continue
                for tier, entry in tiers.items():
                    if tier not in _TIER_IDS or not isinstance(entry, dict):
                        continue
                    try:  # A file edited by hand, or written by a later release's schema.
                        entry = {**entry, "set": clean_speed_set(entry.get("set"))}
                    except SpeedTableError:
                        continue
                    clean.setdefault(kind, {})[tier] = entry
            self._seen, self._cache = seen, clean
        return self._cache

    def overrides(self) -> dict[str, dict[str, dict[str, Any]]]:
        """Kind -> tier -> ``{"set", "by", "at"}``, for the sets that differ from the tier's own."""
        with self._lock:
            return {kind: {tier: {**entry, "set": dict(entry["set"])} for tier, entry in tiers.items()}
                    for kind, tiers in self._read().items()}

    def table(self) -> dict[str, dict[str, dict[str, Any]]]:
        """Every kind's speeds in force: kind -> tier -> the options it sets."""
        out = builtin_table()
        for kind, tiers in self.overrides().items():
            for tier, entry in tiers.items():
                out[kind][tier] = entry["set"]
        return out

    def change(self, kind: str, tier: str, value: Mapping[str, Any] | None, *, user: str,
               user_id: str = "", right: str = "") -> dict[str, Any] | None:
        """Set ``kind``'s ``tier`` to ``value`` (``None`` puts the tier's own back).

        Returns the audit entry written, or ``None`` when that set was already in force.
        """
        _check_slot(kind, tier)
        builtin = speed_set(tier)
        new = dict(builtin) if value is None else clean_speed_set(value)
        with self._locked():
            current = {k: {t: dict(e) for t, e in tiers.items()} for k, tiers in self._read().items()}
            mine = current.setdefault(kind, {})
            old = mine[tier]["set"] if tier in mine else builtin
            if old == new:
                return None
            now = _utc_now()
            if new == builtin:
                mine.pop(tier, None)
            else:
                mine[tier] = {"set": new, "by": user, "at": now}
            if not mine:
                current.pop(kind, None)
            entry = {"at": now, "user": user, "user_id": user_id, "right": right, "kind": kind,
                     "tier": tier, "old": old, "new": new, "builtin": builtin}
            body = json.dumps({"speeds": current}, indent=1, sort_keys=True, ensure_ascii=False)
            # The log first: a change is never in force without its line.
            with open(self.audit_path, "a", encoding="utf-8") as log:
                log.write(json.dumps(entry, ensure_ascii=False, sort_keys=True) + "\n")
                log.flush()
                os.fsync(log.fileno())
            _write_atomic(self.path, (body + "\n").encode("utf-8"))
            self._seen = None
        return entry

    def history(self, *, limit: int = 200) -> list[dict[str, Any]]:
        """The last ``limit`` changes, newest first."""
        try:
            lines = self.audit_path.read_text(encoding="utf-8").splitlines()
        except FileNotFoundError:
            return []
        out: list[dict[str, Any]] = []
        for line in reversed(lines):
            try:
                entry = json.loads(line)
            except json.JSONDecodeError:
                continue
            if isinstance(entry, dict):
                out.append(entry)
            if len(out) >= limit:
                break
        return out

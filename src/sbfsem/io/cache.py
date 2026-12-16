"""Disk cache for OData responses.

Replaces ``lib/cachedcall.m``.  Keyed on the full query URL, stored as JSON
under one directory (the default, ``~/.cache/sbfsem``, holds every volume's
answers together) so a cache can be shipped alongside an offline dataset.

An entry never expires unless it is asked for with an age limit
(:meth:`DiskCache.get`'s ``max_age``, or the cache's own ``ttl``).  The client
asks its ``live`` questions every time and keeps their answers only for when
Viking cannot be reached; a cell's own rows are kept and checked against Viking
before use (``sbfsem.io.odata.QUERY_POLICIES``).

A cache may be given a size (``budget_mb``): past it, the answers used longest
ago are deleted, every :attr:`DiskCache.PRUNE_EVERY` writes.  Nothing is
bounded unless one is given, so a cache shipped alongside an offline dataset
(or the tests' recorded answers) is never thinned; the web app gives its cache
4 GB (``SBFSEM_ODATA_CACHE_MB``).  Unbounded, production's held 3.2 GB in
22,622 files on 2026-12-16, its two largest answers RC2's Structure 1 at
330 MB each; the development machine's, 3.0 GB in 5,952 files on 2026-10-16.

When an answer was stored is the file's modification time (what ``max_age``
and :meth:`DiskCache.stored_at` read); when it was last used is its access
time, which a read sets once an hour, so pruning never makes an answer look
newer than it is.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import threading
import time
import uuid
from pathlib import Path

log = logging.getLogger(__name__)

__all__ = ["DiskCache", "default_cache_dir"]


def default_cache_dir() -> Path:
    """``$SBFSEM_CACHE_DIR`` if set, else a platform-appropriate user cache."""
    env = os.environ.get("SBFSEM_CACHE_DIR")
    if env:
        return Path(env).expanduser()
    base = os.environ.get("XDG_CACHE_HOME")
    if base:
        return Path(base) / "sbfsem"
    return Path.home() / ".cache" / "sbfsem"


#: The folders answers are stored in: two hex digits, the start of the URL's
#: digest.  Anything else under the directory (``meshes/``, ``outlines/``,
#: ``matplotlib/``, a dataset beside it) is not this cache's to count or delete.
_SHARD = re.compile(r"[0-9a-f]{2}")


class DiskCache:
    """A tiny JSON blob store keyed by URL, optionally held to a size."""

    #: A cache with a budget is pruned after this many of its writes.
    PRUNE_EVERY = 50

    #: An answer used this recently is never pruned, whatever the budget: a cell
    #: being loaded may still need the answers it has just stored.
    KEEP_RECENT_S = 3600.0

    #: A read marks its answer used only when the last mark is older than this,
    #: which is all the precision least-recently-used needs.
    MARK_USED_AFTER_S = 3600.0

    #: A temporary file this old belongs to a write that died (a killed process).
    TEMPORARY_MAX_AGE_S = 3600.0

    #: How long :meth:`stats` may answer from its last walk of the directory.
    STATS_MAX_AGE_S = 60.0

    def __init__(self, directory: str | Path | None = None, ttl: float | None = None,
                 enabled: bool = True, budget_mb: float | None = None):
        self.directory = Path(directory) if directory is not None else default_cache_dir()
        self.ttl = ttl
        self.enabled = enabled
        #: ``None``: unbounded (the default; a budget of 0 or less is the same).
        self.budget_bytes = (int(budget_mb * 1024 * 1024)
                             if budget_mb is not None and budget_mb > 0 else None)
        self._lock = threading.Lock()
        self._pruning = threading.Lock()
        self._writes_since_prune = 0
        self._stats: tuple[float, dict] | None = None

    def _path(self, url: str) -> Path:
        digest = hashlib.sha256(url.encode("utf-8")).hexdigest()
        return self.directory / digest[:2] / f"{digest}.json"

    def get(self, url: str, max_age: float | None = None):
        """The cached document, or ``None``: absent, unreadable, or older than
        ``max_age`` seconds (the cache's ``ttl`` when none is given)."""
        if not self.enabled:
            return None
        p = self._path(url)
        if not p.is_file():
            return None
        limit = max_age if max_age is not None else self.ttl
        try:
            if limit is not None and (time.time() - p.stat().st_mtime) > limit:
                return None
        except OSError:
            return None
        try:
            with p.open("r", encoding="utf-8") as fh:
                payload = json.load(fh)
                self._mark_used(fh.fileno())
        except (OSError, json.JSONDecodeError):
            return None
        return payload.get("data")

    def _mark_used(self, fd: int) -> None:
        """Set the access time of the file just read to now, its modification time
        (when it was stored) left as it was.  On the open file, so an answer stored
        over it meanwhile is not given the old one's time."""
        try:
            st = os.fstat(fd)
            now = time.time_ns()
            if now - st.st_atime_ns < self.MARK_USED_AFTER_S * 1e9:
                return
            if os.utime in os.supports_fd:
                os.utime(fd, ns=(now, st.st_mtime_ns))
        except OSError:
            pass                             # a read-only cache is still a cache

    def stored_at(self, url: str) -> float | None:
        """When the answer held for ``url`` was stored (POSIX seconds), or ``None``."""
        try:
            return self._path(url).stat().st_mtime
        except OSError:
            return None

    def set(self, url: str, data) -> None:
        if not self.enabled:
            return
        p = self._path(url)
        p.parent.mkdir(parents=True, exist_ok=True)
        # A name of its own per writer: two requests storing one URL at once
        # shared one temporary file, and the first to finish moved the second's
        # half-written bytes into place.
        tmp = p.with_name(f"{p.stem}.{uuid.uuid4().hex[:12]}.tmp")
        try:
            with tmp.open("w", encoding="utf-8") as fh:
                json.dump({"url": url, "data": data}, fh)
            tmp.replace(p)
        except OSError:  # pragma: no cover - best effort only
            tmp.unlink(missing_ok=True)
            return
        if self.budget_bytes is None:
            return
        with self._lock:
            self._writes_since_prune += 1
            due = self._writes_since_prune >= self.PRUNE_EVERY
            if due:
                self._writes_since_prune = 0
        if due:
            self.prune()

    def _answers(self):
        """``(path, stat)`` of every stored answer: the ``.json`` files in the
        two-hex-digit folders, nothing else under the directory."""
        try:
            shards = [d for d in self.directory.iterdir()
                      if _SHARD.fullmatch(d.name) and d.is_dir()]
        except OSError:
            return
        for shard in shards:
            try:
                names = list(shard.iterdir())
            except OSError:
                continue
            for path in names:
                if path.suffix != ".json":
                    continue
                try:
                    yield path, path.stat()
                except OSError:
                    continue                 # removed while walking

    def prune(self) -> int:
        """Delete the answers used longest ago until the cache is within its budget.

        Returns the bytes freed.  An answer used in the last
        :attr:`KEEP_RECENT_S` stays even past the budget, and one prune at a time
        runs per cache (another finds it busy and returns 0)."""
        if self.budget_bytes is None or not self._pruning.acquire(blocking=False):
            return 0
        try:
            return self._prune(self.budget_bytes)
        finally:
            self._pruning.release()

    def _prune(self, budget: int) -> int:
        self._sweep_temporaries()
        entries = []
        total = 0
        for path, st in self._answers():
            used = max(st.st_atime, st.st_mtime)
            entries.append((used, st.st_size, path))
            total += st.st_size
        freed = gone = 0
        if total > budget:
            keep_after = time.time() - self.KEEP_RECENT_S
            for used, size, path in sorted(entries):
                if total - freed <= budget or used > keep_after:
                    break
                try:
                    path.unlink()
                except OSError:
                    continue
                freed += size
                gone += 1
            if freed:
                log.info("pruned %d Viking answers, %.0f MB, from the disk cache (%.0f MB left)",
                         gone, freed / 1e6, (total - freed) / 1e6)
        self._stats = (time.monotonic(), self._report(len(entries) - gone, total - freed))
        return freed

    def _sweep_temporaries(self) -> None:
        """Delete the half-written files a killed writer left; no budget counts them."""
        cutoff = time.time() - self.TEMPORARY_MAX_AGE_S
        try:
            shards = [d for d in self.directory.iterdir()
                      if _SHARD.fullmatch(d.name) and d.is_dir()]
        except OSError:
            return
        for shard in shards:
            for path in shard.glob("*.tmp"):
                try:
                    if path.stat().st_mtime < cutoff:
                        path.unlink()
                except OSError:
                    continue

    def _report(self, files: int, total: int) -> dict:
        return {"files": files, "bytes": total, "budget_bytes": self.budget_bytes,
                "directory": str(self.directory)}

    def stats(self) -> dict:
        """The answers held: files, bytes, budget (``None``: unbounded), directory.

        From a walk of the directory at most :attr:`STATS_MAX_AGE_S` old: it holds
        tens of thousands of files on a server, and the Settings tab asks again
        while its server card is open."""
        kept = self._stats
        if kept is not None and time.monotonic() - kept[0] < self.STATS_MAX_AGE_S:
            return dict(kept[1])
        files = total = 0
        for _path, st in self._answers():
            files += 1
            total += st.st_size
        report = self._report(files, total)
        self._stats = (time.monotonic(), report)
        return dict(report)

    def clear(self) -> int:
        """Delete every cached response.  Returns the number of files removed.

        Only the answers: before 2.111.0 every ``.json`` under the directory went,
        a dataset's outlines and matplotlib's font list among them."""
        n = 0
        for p, _st in list(self._answers()):
            p.unlink(missing_ok=True)
            n += 1
        self._stats = None
        return n

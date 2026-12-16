"""Who is asking this server what, now and over past days: the Settings tab's
Activity section, an admin's (2.94.0; kept across restarts since 2.96.0).

The user's requests of 2026-12-15: as the site's admin, a live list of the requests
each person makes and the builds each one started, and then that it be kept across
restarts.  :class:`ActivityLog` keeps it, and :class:`ActivityMiddleware` feeds it
from every request.  The job store names who asked for each build
(``jobs.MeshJobStore``) and hands each ended one to :meth:`ActivityLog.record_job`.

In memory: a ring of the last :data:`KEEP_REQUESTS` requests, the last
:data:`ENDED_KEPT` builds to end, and a line per person.  On disk, once the app's
lifespan attaches a directory (:meth:`ActivityLog.attach`, ``SBFSEM_ACTIVITY_DIR``),
:class:`ActivityDisk` writes a JSON line per answered request and per ended build to
a file per UTC day (``activity-YYYY-MM-DD.jsonl``, by the day it was written; gzipped
once the day is over), keeps :data:`KEEP_DAYS` days (``SBFSEM_ACTIVITY_DAYS``; 0 keeps
nothing on disk), and saves the people's lines and the last builds to ``state.json``
every minute and at shutdown.  A start reads them back, with the last requests from
the end of the newest file, so the section carries on where it was.
:meth:`ActivityLog.history` answers a past span from the files, in the live report's
shape.  The admin's own polls (``/api/admin/*`` on a timer: the Settings tab's This
server and Activity, every 2 s while open) are kept in memory only, never written
(:func:`kept_on_disk`, 2.97.1): they were 39% of production's lines on its first day.

Per request it keeps when it came, who sent it, the method and path, the query
string of an ``/api/`` request (of every request of a guest's, 2.101.2) with any value
whose name says it is a secret replaced (:func:`redact_query`), the status, how long the server took to start
answering, and a kind (:func:`request_kind`): ``page``, ``poll`` (what a page asks
again on a timer: a job's progress, the build stamp, the Settings tab's own, a visible
tab's minute check of its cells, ``POST /api/neurons/freshness?timer=1``) or
``api``.  Static files are not kept.  Who sent it is the signed-in name, else
``None`` with an ``origin``: ``machine`` (the server's own machine: the deploy
scripts), ``guest`` (not signed in, where sign-in is on: the sign-in page, the
build stamp) or ``open`` (a server with no sign-in configured).

The middleware runs inside the sign-in's (``app.require_login``), so it sees the
name the sign-in found.  A path that needs no sign-in (``AUTH_EXEMPT_PATHS``: the
build stamp, the sign-in pages) is not checked or renewed, but since 2.101.2 the
sign-in still reads whose cookie it carries (``seen_user``), so a signed-in page's
build stamp is that person's, not a guest's.  A request the sign-in turns away (a
redirect to the sign-in page, or a 401) never reaches the middleware; the sign-in
hands it to :meth:`ActivityLog.turned_away` instead.

A guest's request also keeps the address it came from and its browser's
``User-Agent`` (2.101.2, the user's request of 2026-12-15: who is "not signed in"),
and the log keeps a line per such address (:class:`Visitor`): what it asked, how
often it was turned away, and its browser.  A signed-in person's address is not kept.
"""

from __future__ import annotations

import contextlib
import datetime as dt
import gzip
import json
import logging
import os
import queue
import re
import shutil
import threading
import time
from collections import OrderedDict, deque
from collections.abc import Callable, Iterator
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from urllib.parse import parse_qsl

log = logging.getLogger(__name__)

__all__ = ["ENDED_KEPT", "KEEP_DAYS", "KEEP_REQUESTS", "ActivityDisk", "ActivityLog",
           "ActivityMiddleware", "Visitor", "kept_on_disk", "redact_query", "request_kind"]

#: How many requests the ring keeps, everyone's together, polls included.
KEEP_REQUESTS = 3000
#: How many of the latest cells a person's line names.
CELLS_KEPT = 12
#: How far back a person's "last minutes" count reaches, seconds.
RECENT_WINDOW_S = 300.0
#: The longest query string kept, after redaction.
QUERY_MAX = 240
#: The longest ``User-Agent`` kept, of a guest's request.
AGENT_MAX = 200
#: How many addresses that asked without signing in are kept (the latest seen).
VISITORS_KEPT = 200
#: How many of them the live report lists.
VISITORS_SHOWN = 50
#: How many of an address's distinct requests its line names.
VISITOR_PATHS = 8
#: How many ended builds are kept in memory and read back at a start.
ENDED_KEPT = 100
#: How many days of files are kept on disk, by default (``SBFSEM_ACTIVITY_DAYS``).
KEEP_DAYS = 90
#: How often the people's lines and the last builds are saved, seconds (and at shutdown).
PEOPLE_EVERY_S = 60.0
#: How much of the end of today's file a start reads back, per request it wants.
TAIL_BYTES_PER_REQUEST = 700
#: The longest span one history request reads, seconds.
HISTORY_MAX_S = 7 * 86400.0
#: How many builds one history answer lists.
HISTORY_JOBS = 500

#: The paths a page asks again on a timer: kept, but hidden unless asked for.
_POLL_PATHS = frozenset({"/api/build", "/api/health", "/api/admin/status", "/api/admin/activity",
                         "/api/admin/whoami"})
_POLL_PREFIXES = ("/api/mesh-jobs/",)
#: A visible tab's minute check of its cells (2.158.0): Check Viking's own request, marked
#: ``timer=1`` when the page sends it on its timer rather than on a press.
_POLL_POSTS = frozenset({"/api/neurons/freshness"})
#: A query value whose name says it is a secret, compared without case.
_SECRET = re.compile(r"token|secret|passw|key|code|state|session|auth|cookie", re.IGNORECASE)
#: A cell named in a path: /api/neurons/{source}/{id}/...
_CELL = re.compile(r"^/api/neurons/([^/]+)/(\d+)(?:/|$)")


def request_kind(method: str, path: str, query: str = "") -> str:
    """``page``, ``poll`` or ``api`` (see the module docstring)."""
    if not path.startswith("/api/"):
        return "page"
    if method == "GET" and (path in _POLL_PATHS or path.startswith(_POLL_PREFIXES)):
        return "poll"
    if method == "POST" and path in _POLL_POSTS and "timer=1" in query.split("&"):
        return "poll"
    return "api"


def kept_on_disk(kind: str, path: str) -> bool:
    """Whether a request is written to the day's file: all but the admin's own polls
    (the user's decision of 2026-12-15).  They stay in memory, so the live view shows
    them under *Show polls* and the person's poll count includes them; a past day and
    its download leave them out.  An admin's other requests (a past day asked, a
    download, a restart) are written like anyone's."""
    return not (kind == "poll" and path.startswith("/api/admin/"))


def tracked(path: str) -> bool:
    """Whether a request is kept: not a static file, and not the browser's icon."""
    return not (path.startswith("/static/") or path == "/favicon.ico")


def user_agent(headers: list) -> str:
    """The ``User-Agent`` of an ASGI scope's headers, cut to :data:`AGENT_MAX`."""
    for name, value in headers:
        if name.lower() == b"user-agent":
            return value.decode("latin-1")[:AGENT_MAX]
    return ""


def redact_query(query: str) -> str:
    """A query string as kept, decoded to be read (``method=voxel2&copy=neighbor.1``):
    any value whose name says it is a secret is ``(hidden)``, and it is cut at
    :data:`QUERY_MAX` characters."""
    if not query:
        return ""
    pairs = parse_qsl(query, keep_blank_values=True)
    kept = "&".join(f"{name}={'(hidden)' if _SECRET.search(name) else value}" for name, value in pairs)
    return kept if len(kept) <= QUERY_MAX else kept[: QUERY_MAX - 1] + "…"


@dataclass
class Entry:
    """One request, in flight while ``ms`` is None."""

    id: int
    at: float
    user: str | None
    origin: str  # "user", "machine", "guest" or "open"
    method: str
    path: str
    query: str
    kind: str
    status: int = 0
    ms: float | None = None
    # A guest's only (2.101.2): the address it came from and its browser.
    addr: str = ""
    agent: str = ""
    # Turned away by the sign-in (a redirect to it, or a 401), not answered by a route.
    away: bool = False

    def as_dict(self) -> dict:
        d = {"id": self.id, "at": round(self.at, 3), "user": self.user, "origin": self.origin,
             "method": self.method, "path": self.path, "query": self.query, "kind": self.kind,
             "status": self.status or None, "ms": None if self.ms is None else round(self.ms, 1)}
        if self.addr:
            d["addr"] = self.addr
        if self.agent:
            d["agent"] = self.agent
        if self.away:
            d["away"] = True
        return d

    @classmethod
    def from_record(cls, r: dict) -> Entry:
        """A request read back from a file (``as_dict`` with ``"t": "req"``)."""
        return cls(id=int(r.get("id") or 0), at=float(r["at"]), user=r.get("user"),
                   origin=str(r.get("origin") or "open"), method=str(r.get("method") or "GET"),
                   path=str(r.get("path") or ""), query=str(r.get("query") or ""),
                   kind=str(r.get("kind") or "api"), status=int(r.get("status") or 0),
                   ms=None if r.get("ms") is None else float(r["ms"]),
                   addr=str(r.get("addr") or ""), agent=str(r.get("agent") or ""), away=bool(r.get("away")))


@dataclass
class Person:
    """A line per person (``key`` is the name, or ``origin`` for none)."""

    key: str
    user: str | None
    origin: str
    first_seen: float
    last_seen: float = 0.0
    requests: int = 0
    polls: int = 0
    failed: int = 0  # answered 500 or more
    refused: int = 0  # answered 400 to 499
    last: str = ""
    recent: deque = field(default_factory=lambda: deque(maxlen=2000))
    cells: OrderedDict = field(default_factory=OrderedDict)

    def as_dict(self, now: float, in_flight: int | None) -> dict:
        while self.recent and now - self.recent[0] > RECENT_WINDOW_S:
            self.recent.popleft()
        return {"user": self.user, "origin": self.origin, "first_seen": round(self.first_seen, 3),
                "last_seen": round(self.last_seen, 3), "requests": self.requests, "polls": self.polls,
                "recent": len(self.recent), "failed": self.failed, "refused": self.refused,
                "in_flight": in_flight, "last": self.last,
                "cells": list(reversed(self.cells.keys()))}

    def saved(self) -> dict:
        """As ``state.json`` keeps it: all but the last minutes, which the requests read back give."""
        return {"key": self.key, "user": self.user, "origin": self.origin,
                "first_seen": self.first_seen, "last_seen": self.last_seen, "requests": self.requests,
                "polls": self.polls, "failed": self.failed, "refused": self.refused, "last": self.last,
                "cells": [[name, at] for name, at in self.cells.items()]}

    @classmethod
    def from_saved(cls, d: dict) -> Person:
        person = cls(key=str(d["key"]), user=d.get("user"), origin=str(d.get("origin") or "open"),
                     first_seen=float(d.get("first_seen") or 0.0), last_seen=float(d.get("last_seen") or 0.0),
                     requests=int(d.get("requests") or 0), polls=int(d.get("polls") or 0),
                     failed=int(d.get("failed") or 0), refused=int(d.get("refused") or 0),
                     last=str(d.get("last") or ""))
        for name, at in d.get("cells") or []:
            person.cells[str(name)] = float(at)
        return person

    def count(self, kind: str, at: float, method: str, path: str) -> None:
        """One more request of theirs, begun at ``at``."""
        self.last_seen = max(self.last_seen, at)
        self.first_seen = min(self.first_seen, at)
        if kind == "poll":
            self.polls += 1
        else:
            self.requests += 1
            self.recent.append(at)
            self.last = f"{method} {path}"
        cell = _CELL.match(path)
        if cell:
            name = f"{cell.group(1)} c{cell.group(2)}"
            self.cells.pop(name, None)
            self.cells[name] = at
            while len(self.cells) > CELLS_KEPT:
                self.cells.popitem(last=False)

    def answered(self, status: int) -> None:
        if status >= 500:
            self.failed += 1
        elif status >= 400:
            self.refused += 1


@dataclass
class Visitor:
    """An address that asked without signing in (2.101.2): how much, what, and with
    which browser (the last ``User-Agent`` it sent)."""

    addr: str
    first_seen: float
    last_seen: float = 0.0
    requests: int = 0
    polls: int = 0
    away: int = 0  # turned away by the sign-in
    refused: int = 0  # answered 400 to 499 (a wrong password is a 401)
    failed: int = 0  # answered 500 or more
    agent: str = ""
    asked: OrderedDict = field(default_factory=OrderedDict)  # "GET /.env" -> when, latest last

    def count(self, e: Entry) -> None:
        self.last_seen = max(self.last_seen, e.at)
        self.first_seen = min(self.first_seen, e.at)
        if e.agent:
            self.agent = e.agent
        if e.away:
            self.away += 1
        if e.kind == "poll":
            self.polls += 1
            return
        self.requests += 1
        what = f"{e.method} {e.path}{f'?{e.query}' if e.query else ''}"
        self.asked.pop(what, None)
        self.asked[what] = e.at
        while len(self.asked) > VISITOR_PATHS:
            self.asked.popitem(last=False)

    def answered(self, status: int) -> None:
        if status >= 500:
            self.failed += 1
        elif status >= 400:
            self.refused += 1

    def as_dict(self) -> dict:
        return {"addr": self.addr, "first_seen": round(self.first_seen, 3), "last_seen": round(self.last_seen, 3),
                "requests": self.requests, "polls": self.polls, "away": self.away, "refused": self.refused,
                "failed": self.failed, "agent": self.agent, "asked": list(reversed(self.asked.keys()))}

    def saved(self) -> dict:
        return {**self.as_dict(), "first_seen": self.first_seen, "last_seen": self.last_seen,
                "asked": [[what, at] for what, at in self.asked.items()]}

    @classmethod
    def from_saved(cls, d: dict) -> Visitor:
        v = cls(addr=str(d["addr"]), first_seen=float(d.get("first_seen") or 0.0),
                last_seen=float(d.get("last_seen") or 0.0), requests=int(d.get("requests") or 0),
                polls=int(d.get("polls") or 0), away=int(d.get("away") or 0), refused=int(d.get("refused") or 0),
                failed=int(d.get("failed") or 0), agent=str(d.get("agent") or ""))
        for what, at in d.get("asked") or []:
            v.asked[str(what)] = float(at)
        return v


def _visitors(entries: Iterator[Entry] | list[Entry]) -> dict[str, Visitor]:
    """The addresses' lines made from a guest's requests, in the order given."""
    out: dict[str, Visitor] = {}
    for e in entries:
        if e.origin == "guest" and e.addr:
            v = out.get(e.addr)
            if v is None:
                v = out[e.addr] = Visitor(addr=e.addr, first_seen=e.at, last_seen=e.at)
            v.count(e)
            v.answered(e.status)
    return out


def utc_day(epoch_s: float) -> str:
    """"2026-12-16": the UTC day of a time, as the files are named."""
    return dt.datetime.fromtimestamp(epoch_s, dt.UTC).strftime("%Y-%m-%d")


_DAY_FILE = re.compile(r"^activity-(\d{4}-\d{2}-\d{2})\.jsonl(\.gz)?$")
_STOP = object()


class ActivityDisk:
    """The activity's files under ``base``: ``activity-YYYY-MM-DD.jsonl`` per UTC day it
    was written (gzipped once the day is over), and ``state.json`` (the people's lines
    and the last builds, as the log hands them over).  Lines are written
    by a thread of its own, a batch at a time, so a request never waits for the disk;
    a failed write is logged and dropped, never raised."""

    def __init__(self, base: Path | str, keep_days: int = KEEP_DAYS,
                 state: Callable[[], dict] | None = None, clock: Callable[[], float] = time.time) -> None:
        self.base = Path(base)
        self.base.mkdir(parents=True, exist_ok=True)
        self.keep_days = max(1, int(keep_days))
        self._state = state
        self._clock = clock
        self._queue: queue.SimpleQueue = queue.SimpleQueue()
        self._thread: threading.Thread | None = None
        self._file: Any = None
        self._day: str | None = None
        self._warned = False
        self.written = 0
        self.dropped = 0
        self.tidy()

    # -- writing ----------------------------------------------------------------

    def start(self) -> None:
        if self._thread is None:
            self._thread = threading.Thread(target=self._run, name="activity-disk", daemon=True)
            self._thread.start()

    def put(self, record: dict) -> None:
        self._queue.put(record)

    def close(self, timeout: float = 5.0) -> None:
        """Write what is queued and the people's lines, then stop."""
        if self._thread is not None:
            self._queue.put(_STOP)
            self._thread.join(timeout)
            self._thread = None
        else:
            self._drain_now()

    def _drain_now(self) -> None:
        batch = []
        with contextlib.suppress(queue.Empty):
            while True:
                item = self._queue.get_nowait()
                if item is not _STOP:
                    batch.append(item)
        if batch:
            self._write(batch)
        self.save_state()
        self._close_file()

    def _run(self) -> None:
        saved = self._clock()
        while True:
            try:
                item = self._queue.get(timeout=1.0)
            except queue.Empty:
                item = None
            stop = item is _STOP
            batch = [] if item is None or stop else [item]
            with contextlib.suppress(queue.Empty):
                while True:
                    more = self._queue.get_nowait()
                    if more is _STOP:
                        stop = True
                    else:
                        batch.append(more)
            if batch:
                self._write(batch)
            if stop or self._clock() - saved >= PEOPLE_EVERY_S:
                self.save_state()
                saved = self._clock()
            if stop:
                self._close_file()
                return

    def _write(self, batch: list[dict]) -> None:
        try:
            day = utc_day(self._clock())
            if day != self._day:
                self._close_file()
                self._day = day
                self.tidy()
                self._file = open(self.base / f"activity-{day}.jsonl", "a", encoding="utf-8")  # noqa: SIM115
            self._file.write("".join(json.dumps(r, separators=(",", ":"), ensure_ascii=False) + "\n"
                                     for r in batch))
            self._file.flush()
            self.written += len(batch)
        except (OSError, TypeError, ValueError) as exc:
            self.dropped += len(batch)
            if not self._warned:
                self._warned = True
                log.warning("activity: %d lines not written to %s: %s", len(batch), self.base, exc)

    def _close_file(self) -> None:
        if self._file is not None:
            with contextlib.suppress(OSError):
                self._file.close()
            self._file = None

    def save_state(self) -> None:
        """``state.json``, replaced whole (never half written)."""
        if self._state is None:
            return
        try:
            data = self._state()
            tmp = self.base / "state.json.tmp"
            tmp.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
            os.replace(tmp, self.base / "state.json")
        except (OSError, TypeError, ValueError) as exc:
            log.warning("activity: state not saved to %s: %s", self.base, exc)

    def load_state(self) -> dict:
        try:
            data = json.loads((self.base / "state.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}
        return data if isinstance(data, dict) else {}

    # -- the files ----------------------------------------------------------------

    def files(self) -> list[tuple[str, Path]]:
        """``(day, path)`` for every day's file, oldest first (a day's gzip before its plain file)."""
        found = []
        with contextlib.suppress(OSError):
            for path in self.base.iterdir():
                m = _DAY_FILE.match(path.name)
                if m:
                    found.append((m.group(1), 0 if m.group(2) else 1, path))
        return [(day, path) for day, _, path in sorted(found)]

    def days(self) -> list[dict]:
        """Each day on disk, oldest first: ``{day, bytes}``."""
        out: dict[str, int] = {}
        for day, path in self.files():
            with contextlib.suppress(OSError):
                out[day] = out.get(day, 0) + path.stat().st_size
        return [{"day": day, "bytes": size} for day, size in out.items()]

    def tidy(self) -> None:
        """Gzip every day's file but today's, and remove the days past :attr:`keep_days`."""
        today = utc_day(self._clock())
        oldest = utc_day(self._clock() - self.keep_days * 86400.0)
        for day, path in self.files():
            try:
                if day < oldest:
                    path.unlink()
                elif day < today and path.suffix == ".jsonl":
                    self._compress(path)
            except OSError as exc:
                log.warning("activity: could not tidy %s: %s", path, exc)

    @staticmethod
    def _compress(plain: Path) -> None:
        """``activity-D.jsonl`` into ``activity-D.jsonl.gz``, after what that already holds."""
        packed = plain.with_name(plain.name + ".gz")
        tmp = plain.with_name(plain.name + ".gz.tmp")
        with gzip.open(tmp, "wb") as out:
            if packed.exists():
                with gzip.open(packed, "rb") as old:
                    shutil.copyfileobj(old, out)
            with open(plain, "rb") as src:
                shutil.copyfileobj(src, out)
        os.replace(tmp, packed)
        plain.unlink()

    @staticmethod
    def _lines(path: Path, last_bytes: int | None = None) -> Iterator[dict]:
        """The records of one file; a line that does not read (cut by a crash, or by
        where ``last_bytes`` starts reading a plain file) is skipped."""
        try:
            if path.suffix == ".gz":
                with gzip.open(path, "rt", encoding="utf-8") as fh:
                    lines: Any = list(fh)
            else:
                with open(path, "rb") as raw:
                    size = raw.seek(0, os.SEEK_END)
                    raw.seek(max(0, size - last_bytes) if last_bytes else 0)
                    lines = raw.read().decode("utf-8", errors="replace").splitlines()
        except (OSError, EOFError) as exc:
            log.warning("activity: could not read %s: %s", path, exc)
            return
        for line in lines:
            with contextlib.suppress(ValueError):
                record = json.loads(line)
                if isinstance(record, dict):
                    yield record

    def records(self, start: float, end: float) -> Iterator[dict]:
        """Every record that began in ``[start, end)``, in the order written.  A request
        is in the file of the day it ended, so the day after ``end`` is read too."""
        first, last = utc_day(start), utc_day(end + 86400.0)
        for day, path in self.files():
            if first <= day <= last:
                for r in self._lines(path):
                    at = r.get("at") if r.get("t") == "req" else r.get("finished")
                    if isinstance(at, int | float) and start <= at < end:
                        yield r

    def tail(self, n_requests: int) -> tuple[list[dict], list[dict]]:
        """The last ``n_requests`` requests, oldest first, read from the end of the
        newest files (a plain file only its last bytes), and the builds among them."""
        requests: list[dict] = []
        jobs: list[dict] = []
        for _, path in reversed(self.files()):
            got = list(self._lines(path, last_bytes=n_requests * TAIL_BYTES_PER_REQUEST))
            want = n_requests - len(requests)
            requests = [r for r in got if r.get("t") == "req"][-want:] + requests
            jobs = [r for r in got if r.get("t") == "job"] + jobs
            if len(requests) >= n_requests:
                break
        return requests, jobs


class ActivityLog:
    """The requests everyone made, the latest :data:`KEEP_REQUESTS`, a line per person,
    and the last builds to end; on disk too once :meth:`attach` names a directory."""

    def __init__(self, keep: int = KEEP_REQUESTS, clock: Any = time.time) -> None:
        self._clock = clock
        self._lock = threading.Lock()
        self._ring: deque[Entry] = deque(maxlen=max(1, int(keep)))
        self._open: dict[int, Entry] = {}
        self._people: dict[str, Person] = {}
        # The addresses that asked without signing in, the latest seen last (2.101.2).
        self._visitors: OrderedDict[str, Visitor] = OrderedDict()
        self._ended: deque[dict] = deque(maxlen=ENDED_KEPT)
        self._next = 0
        self._disk: ActivityDisk | None = None
        self._attached = 0
        self.started = clock()

    # -- the disk -------------------------------------------------------------------

    def attach(self, base: Path | str, keep_days: int = KEEP_DAYS) -> None:
        """Keep the activity in ``base`` from now on, after reading back what it holds:
        the people and the last builds (``state.json``), and the last requests.  Called by the app's
        lifespan; a second call (a second lifespan of the same app) only counts."""
        with self._lock:
            if self._disk is not None:
                self._attached += 1
                return
        disk = ActivityDisk(base, keep_days, state=self._state_saved, clock=self._clock)
        requests, jobs = disk.tail(self._ring.maxlen or KEEP_REQUESTS)
        saved = disk.load_state()
        now = self._clock()
        with self._lock:
            saved_at = float(saved.get("saved_at") or 0.0)
            for d in saved.get("people") or []:
                with contextlib.suppress(KeyError, TypeError, ValueError):
                    person = Person.from_saved(d)
                    if person.key not in self._people:
                        self._people[person.key] = person
            visitors = []
            for d in saved.get("visitors") or []:
                with contextlib.suppress(KeyError, TypeError, ValueError):
                    visitors.append(Visitor.from_saved(d))
            for v in sorted(visitors, key=lambda v: v.last_seen):
                self._visitors.setdefault(v.addr, v)
            old = [Entry.from_record(r) for r in requests if "at" in r]
            for e in old:
                self._next = max(self._next, e.id)
                if e.at > saved_at:
                    # Counted after the last save (a crash, or the minute before it).
                    person = self._person(e.user, e.origin, e.at)
                    person.count(e.kind, e.at, e.method, e.path)
                    person.answered(e.status)
                    visitor = self._visit(e)
                    if visitor is not None:
                        visitor.answered(e.status)
            for person in self._people.values():
                person.recent.clear()
            for e in old:
                if e.kind != "poll" and now - e.at <= RECENT_WINDOW_S:
                    self._person(e.user, e.origin, e.at).recent.append(e.at)
            # Read back before anything this process saw (none, in a lifespan).  The ids go
            # on from the last one read back; one seen before (a test) keeps its own.
            live = list(self._ring)
            self._ring.clear()
            self._ring.extend(old + live)
            self._next = max([self._next, *(e.id for e in live)])
            # The builds saved, then those that ended after the save (a crash).
            saved_jobs = [j for j in saved.get("ended") or [] if isinstance(j, dict)]
            later = [{k: v for k, v in j.items() if k != "t"} for j in jobs
                     if (j.get("finished") or 0) > saved_at]
            ended = list(self._ended)
            self._ended.clear()
            self._ended.extend(saved_jobs + later + ended)
            self._disk = disk
            self._attached = 1
        disk.start()
        log.info("activity kept in %s for %d days: read back %d requests, %d builds, %d people",
                 disk.base, disk.keep_days, len(old), len(self._ended), len(self._people))

    def detach(self) -> None:
        """The lifespan is ending: write what is queued and the people, then stop writing."""
        with self._lock:
            if self._disk is None:
                return
            self._attached -= 1
            if self._attached > 0:
                return
            disk, self._disk = self._disk, None
        disk.close()

    def disk_info(self) -> dict:
        disk = self._disk
        if disk is None:
            return {"on": False}
        files = disk.files()
        return {"on": True, "keep_days": disk.keep_days, "first_day": files[0][0] if files else None,
                "written": disk.written, "dropped": disk.dropped}

    def _state_saved(self) -> dict:
        """What ``state.json`` keeps: the people's lines, the addresses' and the last builds to end."""
        with self._lock:
            return {"saved_at": self._clock(), "people": [p.saved() for p in self._people.values()],
                    "visitors": [v.saved() for v in self._visitors.values()], "ended": list(self._ended)}

    def _person(self, user: str | None, origin: str, at: float) -> Person:
        """Their line, made at ``at`` if new.  Called under the lock."""
        key = user or origin
        person = self._people.get(key)
        if person is None:
            person = self._people[key] = Person(key=key, user=user, origin=origin, first_seen=at, last_seen=at)
        return person

    def _visit(self, e: Entry) -> Visitor | None:
        """Count a guest's request on its address's line.  Called under the lock."""
        if e.origin != "guest" or not e.addr:
            return None
        visitor = self._visitors.pop(e.addr, None) or Visitor(addr=e.addr, first_seen=e.at, last_seen=e.at)
        self._visitors[e.addr] = visitor
        visitor.count(e)
        while len(self._visitors) > VISITORS_KEPT:
            self._visitors.popitem(last=False)
        return visitor

    # -- requests ---------------------------------------------------------------------

    def begin(self, method: str, path: str, query: str, user: str | None, origin: str, *,
              addr: str = "", agent: str = "", away: bool = False) -> Entry:
        """A request begins.  ``addr`` and ``agent`` are kept for a guest's only."""
        now = self._clock()
        kind = request_kind(method, path, query)
        guest = origin == "guest"
        with self._lock:
            self._next += 1
            entry = Entry(id=self._next, at=now, user=user, origin=origin, method=method, path=path,
                          query=redact_query(query) if guest or path.startswith("/api/") else "", kind=kind,
                          addr=addr if guest else "", agent=agent[:AGENT_MAX] if guest else "", away=away)
            self._open[entry.id] = entry
            self._ring.append(entry)
            self._person(user, origin, now).count(kind, now, method, path)
            self._visit(entry)
        return entry

    def turned_away(self, method: str, path: str, query: str, addr: str, agent: str, status: int) -> None:
        """A request the sign-in turned away (sent to the sign-in page, or answered 401):
        a guest's, answered at once.  Static files are left out, as the middleware leaves them."""
        if not tracked(path):
            return
        self.end(self.begin(method, path, query, None, "guest", addr=addr, agent=agent, away=True), status)

    def end(self, entry: Entry, status: int) -> None:
        with self._lock:
            entry.status = int(status or 0)
            entry.ms = (self._clock() - entry.at) * 1000.0
            self._open.pop(entry.id, None)
            person = self._people.get(entry.user or entry.origin)
            if person is not None:
                person.answered(entry.status)
            visitor = self._visitors.get(entry.addr) if entry.addr else None
            if visitor is not None:
                visitor.answered(entry.status)
            disk = self._disk
        if disk is not None and kept_on_disk(entry.kind, entry.path):
            disk.put({"t": "req", **entry.as_dict()})

    # -- builds -----------------------------------------------------------------------

    def record_job(self, line: dict) -> None:
        """An ended build (``jobs._job_line``), from the job store as it ends."""
        with self._lock:
            self._ended.append(dict(line))
            disk = self._disk
        if disk is not None:
            disk.put({"t": "job", **line})

    def ended_jobs(self) -> list[dict]:
        """The last builds to end, newest first."""
        with self._lock:
            return list(reversed(self._ended))

    # -- reports ----------------------------------------------------------------------

    def report(self, *, polls: bool = False, limit: int = 300, user: str | None = None,
               skip: int | None = None) -> dict:
        """What the Activity section draws: the people, the requests in flight (oldest
        first) and the latest ones (newest first, at most ``limit``), polls only when
        ``polls``.  ``user`` keeps one person's: a name, or an origin for the requests
        with none (``machine``, ``guest``, ``open``), or the address of a guest's.  ``skip``
        leaves out one request (the one asking).  ``visitors``: the addresses that asked
        without signing in, the latest seen first (at most :data:`VISITORS_SHOWN`)."""
        now = self._clock()

        def keep(e: Entry) -> bool:
            if e.id == skip or (e.kind == "poll" and not polls):
                return False
            return user is None or (e.user or e.origin) == user or (bool(e.addr) and e.addr == user)

        with self._lock:
            flying: dict[str, int] = {}
            for e in self._open.values():
                if e.id != skip and e.kind != "poll":
                    k = e.user or e.origin
                    flying[k] = flying.get(k, 0) + 1
            in_flight = [e.as_dict() for e in sorted(self._open.values(), key=lambda e: e.at) if keep(e)]
            recent: list[dict] = []
            for e in reversed(self._ring):
                if len(recent) >= limit:
                    break
                if e.ms is not None and keep(e):
                    recent.append(e.as_dict())
            people = [p.as_dict(now, flying.get(p.key, 0))
                      for p in sorted(self._people.values(), key=lambda p: -p.last_seen)]
            visitors = [v.as_dict() for v in reversed(self._visitors.values())][:VISITORS_SHOWN]
            visitors_total = len(self._visitors)
            oldest = self._ring[0].at if self._ring else None
        return {"now": round(now, 3), "since": round(self.started, 3),
                "ring_from": None if oldest is None else round(oldest, 3), "kept": self._ring.maxlen,
                "people": people, "visitors": visitors, "visitors_total": visitors_total,
                "in_flight": in_flight, "recent": recent, "history": self.disk_info()}

    def _span(self, start: float, end: float) -> Iterator[dict]:
        """Every record that began in ``[start, end)``: from the files, or the memory
        when nothing is on disk."""
        disk = self._disk
        if disk is not None:
            yield from disk.records(start, end)
            return
        with self._lock:
            # As the files would have them, so a span reads the same with or without a disk.
            entries = [e.as_dict() for e in self._ring
                       if e.ms is not None and start <= e.at < end and kept_on_disk(e.kind, e.path)]
            jobs = [j for j in self._ended if start <= (j.get("finished") or 0) < end]
        for r in entries:
            yield {"t": "req", **r}
        for j in jobs:
            yield {"t": "job", **j}

    def history(self, start: float, end: float, *, polls: bool = False, limit: int = 2000,
                user: str | None = None) -> dict:
        """A past span, ``[start, end)`` in seconds since 1970 (at most
        :data:`HISTORY_MAX_S`), in :meth:`report`'s shape: the people seen in it (with
        their counts in it), its requests (newest first, at most ``limit``, filtered as
        ``report`` filters), and the builds that ended in it.  ``total`` counts the
        requests that matched before ``limit``."""
        end = min(end, start + HISTORY_MAX_S)
        people: dict[str, Person] = {}
        shown: deque[dict] = deque(maxlen=max(1, limit))
        jobs: deque[dict] = deque(maxlen=HISTORY_JOBS)
        guests: list[Entry] = []
        total = 0
        for r in self._span(start, end):
            if r.get("t") == "job":
                jobs.append({k: v for k, v in r.items() if k != "t"})
                continue
            try:
                e = Entry.from_record(r)
            except (KeyError, TypeError, ValueError):
                continue
            key = e.user or e.origin
            person = people.get(key)
            if person is None:
                person = people[key] = Person(key=key, user=e.user, origin=e.origin, first_seen=e.at, last_seen=e.at)
            person.count(e.kind, e.at, e.method, e.path)
            person.answered(e.status)
            if e.origin == "guest" and e.addr:
                guests.append(e)
            if (e.kind != "poll" or polls) and (user is None or key == user or (bool(e.addr) and e.addr == user)):
                total += 1
                shown.append(e.as_dict())
        rows = []
        for p in sorted(people.values(), key=lambda p: -p.last_seen):
            row = p.as_dict(end, None)
            row["recent"] = None
            rows.append(row)
        recent = sorted(shown, key=lambda r: -r["at"])
        visitors = sorted(_visitors(guests).values(), key=lambda v: -v.last_seen)
        return {"now": round(self._clock(), 3), "since": round(self.started, 3), "range": [start, end],
                "people": rows, "visitors": [v.as_dict() for v in visitors[:VISITORS_KEPT]],
                "visitors_total": len(visitors), "in_flight": [], "recent": recent, "total": total,
                "builds": {"active": [], "ended": sorted(jobs, key=lambda j: -(j.get("finished") or 0))},
                "history": self.disk_info()}

    def export(self, start: float, end: float, *, polls: bool = True, user: str | None = None) -> Iterator[str]:
        """The span's records as JSON lines, in the order written, for a download."""
        end = min(end, start + HISTORY_MAX_S)
        for r in self._span(start, end):
            if r.get("t") == "req":
                if (r.get("kind") == "poll" and not polls) or (
                        user is not None and (r.get("user") or r.get("origin")) != user and r.get("addr") != user):
                    continue
            elif user is not None and user not in (r.get("users") or []):
                continue
            yield json.dumps(r, separators=(",", ":"), ensure_ascii=False) + "\n"


class ActivityMiddleware:
    """Feeds :class:`ActivityLog` from every request but a static file (pure ASGI, so a
    streamed answer is not held up).  ``ms`` is the time to the answer's first line."""

    def __init__(self, app: Any, log: ActivityLog, loopback: frozenset[str] = frozenset(),
                 login_on: Any = lambda: False) -> None:
        self.app = app
        self.log = log
        self.loopback = loopback
        # Whether a sign-in is configured: a request with no name is a guest's, else open.
        self.login_on = login_on

    async def __call__(self, scope: Any, receive: Any, send: Any) -> None:
        path = scope.get("path", "") if scope.get("type") == "http" else ""
        if not path or not tracked(path):
            await self.app(scope, receive, send)
            return
        state = scope.setdefault("state", {})
        # The name the sign-in found, or on a path that needs none, the name the
        # browser's cookie carries (``seen_user``, 2.101.2).
        user = state.get("user") or state.get("seen_user")
        user = user if isinstance(user, str) and user else None
        client = scope.get("client")
        addr = agent = ""
        if user:
            origin = "user"
        elif client and client[0] in self.loopback:
            origin = "machine"
        else:
            origin = "guest" if self.login_on() else "open"
            if origin == "guest":
                addr = str(client[0]) if client else ""
                agent = user_agent(scope.get("headers") or [])
        query = scope.get("query_string", b"").decode("latin-1")
        entry = self.log.begin(scope.get("method", "GET"), path, query, user, origin, addr=addr, agent=agent)
        state["activity_id"] = entry.id
        status = 0
        ended = False

        async def watch(message: Any) -> None:
            nonlocal status, ended
            if message.get("type") == "http.response.start":
                status = int(message.get("status", 0))
                if not ended:
                    ended = True
                    self.log.end(entry, status)
            await send(message)

        try:
            await self.app(scope, receive, watch)
        finally:
            if not ended:
                self.log.end(entry, status or 500)

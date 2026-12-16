"""Who is asking this server what, now and over the last minutes: the Settings tab's
Activity section, an admin's (2.94.0).

The user's request of 2026-12-15: as the site's admin, a live list of the requests
each person makes and the builds each one started.  :class:`ActivityLog` keeps it,
and :class:`ActivityMiddleware` feeds it from every request.  The builds are the job
store's (``jobs.MeshJobStore.report``), which names who asked for each one.

Held in memory only: a ring of the last :data:`KEEP_REQUESTS` requests and a line
per person, started again by a restart.  Nothing is written to disk; nginx's access
log stays the lasting record.

Per request it keeps when it came, who sent it, the method and path, the query
string of an ``/api/`` request with any value whose name says it is a secret
replaced (:func:`redact_query`), the status, how long the server took to start
answering, and a kind (:func:`request_kind`): ``page``, ``poll`` (what a page asks
again on a timer: a job's progress, the build stamp, the Settings tab's own) or
``api``.  Static files are not kept.  Who sent it is the signed-in name, else
``None`` with an ``origin``: ``machine`` (the server's own machine: the deploy
scripts), ``guest`` (not signed in, where sign-in is on: the sign-in page, the
build stamp) or ``open`` (a server with no sign-in configured).

The middleware runs inside the sign-in's (``app.require_login``), so it sees the
name the sign-in found, and never a request the sign-in turned away.  A path that
needs no sign-in (``AUTH_EXEMPT_PATHS``: the build stamp, the sign-in pages) is not
looked up, so it is a guest's even from a signed-in page.
"""

from __future__ import annotations

import re
import threading
import time
from collections import OrderedDict, deque
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import parse_qsl

__all__ = ["KEEP_REQUESTS", "ActivityLog", "ActivityMiddleware", "redact_query", "request_kind"]

#: How many requests the ring keeps, everyone's together, polls included.
KEEP_REQUESTS = 3000
#: How many of the latest cells a person's line names.
CELLS_KEPT = 12
#: How far back a person's "last minutes" count reaches, seconds.
RECENT_WINDOW_S = 300.0
#: The longest query string kept, after redaction.
QUERY_MAX = 240

#: The paths a page asks again on a timer: kept, but hidden unless asked for.
_POLL_PATHS = frozenset({"/api/build", "/api/health", "/api/admin/status", "/api/admin/activity",
                         "/api/admin/whoami"})
_POLL_PREFIXES = ("/api/mesh-jobs/",)
#: A query value whose name says it is a secret, compared without case.
_SECRET = re.compile(r"token|secret|passw|key|code|state|session|auth|cookie", re.IGNORECASE)
#: A cell named in a path: /api/neurons/{source}/{id}/...
_CELL = re.compile(r"^/api/neurons/([^/]+)/(\d+)(?:/|$)")


def request_kind(method: str, path: str) -> str:
    """``page``, ``poll`` or ``api`` (see the module docstring)."""
    if not path.startswith("/api/"):
        return "page"
    if method == "GET" and (path in _POLL_PATHS or path.startswith(_POLL_PREFIXES)):
        return "poll"
    return "api"


def tracked(path: str) -> bool:
    """Whether a request is kept: not a static file, and not the browser's icon."""
    return not (path.startswith("/static/") or path == "/favicon.ico")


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

    def as_dict(self) -> dict:
        return {"id": self.id, "at": round(self.at, 3), "user": self.user, "origin": self.origin,
                "method": self.method, "path": self.path, "query": self.query, "kind": self.kind,
                "status": self.status or None, "ms": None if self.ms is None else round(self.ms, 1)}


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

    def as_dict(self, now: float, in_flight: int) -> dict:
        while self.recent and now - self.recent[0] > RECENT_WINDOW_S:
            self.recent.popleft()
        return {"user": self.user, "origin": self.origin, "first_seen": round(self.first_seen, 3),
                "last_seen": round(self.last_seen, 3), "requests": self.requests, "polls": self.polls,
                "recent": len(self.recent), "failed": self.failed, "refused": self.refused,
                "in_flight": in_flight, "last": self.last,
                "cells": list(reversed(self.cells.keys()))}


class ActivityLog:
    """The requests everyone made, the latest :data:`KEEP_REQUESTS`, and a line per person."""

    def __init__(self, keep: int = KEEP_REQUESTS, clock: Any = time.time) -> None:
        self._clock = clock
        self._lock = threading.Lock()
        self._ring: deque[Entry] = deque(maxlen=max(1, int(keep)))
        self._open: dict[int, Entry] = {}
        self._people: dict[str, Person] = {}
        self._next = 0
        self.started = clock()

    def begin(self, method: str, path: str, query: str, user: str | None, origin: str) -> Entry:
        now = self._clock()
        kind = request_kind(method, path)
        with self._lock:
            self._next += 1
            entry = Entry(id=self._next, at=now, user=user, origin=origin, method=method, path=path,
                          query=redact_query(query) if path.startswith("/api/") else "", kind=kind)
            self._open[entry.id] = entry
            self._ring.append(entry)
            key = user or origin
            person = self._people.get(key)
            if person is None:
                person = self._people[key] = Person(key=key, user=user, origin=origin, first_seen=now)
            person.last_seen = now
            if kind == "poll":
                person.polls += 1
            else:
                person.requests += 1
                person.recent.append(now)
                person.last = f"{method} {path}"
            cell = _CELL.match(path)
            if cell:
                name = f"{cell.group(1)} c{cell.group(2)}"
                person.cells.pop(name, None)
                person.cells[name] = now
                while len(person.cells) > CELLS_KEPT:
                    person.cells.popitem(last=False)
        return entry

    def end(self, entry: Entry, status: int) -> None:
        with self._lock:
            entry.status = int(status or 0)
            entry.ms = (self._clock() - entry.at) * 1000.0
            self._open.pop(entry.id, None)
            person = self._people.get(entry.user or entry.origin)
            if person is not None:
                if entry.status >= 500:
                    person.failed += 1
                elif entry.status >= 400:
                    person.refused += 1

    def report(self, *, polls: bool = False, limit: int = 300, user: str | None = None,
               skip: int | None = None) -> dict:
        """What the Activity section draws: the people, the requests in flight (oldest
        first) and the latest ones (newest first, at most ``limit``), polls only when
        ``polls``.  ``user`` keeps one person's: a name, or an origin for the requests
        with none (``machine``, ``guest``, ``open``).  ``skip`` leaves out one request
        (the one asking)."""
        now = self._clock()

        def keep(e: Entry) -> bool:
            if e.id == skip or (e.kind == "poll" and not polls):
                return False
            return user is None or (e.user or e.origin) == user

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
            oldest = self._ring[0].at if self._ring else None
        return {"now": round(now, 3), "since": round(self.started, 3),
                "ring_from": None if oldest is None else round(oldest, 3), "kept": self._ring.maxlen,
                "people": people, "in_flight": in_flight, "recent": recent}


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
        user = state.get("user")
        user = user if isinstance(user, str) and user else None
        client = scope.get("client")
        if user:
            origin = "user"
        elif client and client[0] in self.loopback:
            origin = "machine"
        else:
            origin = "guest" if self.login_on() else "open"
        query = scope.get("query_string", b"").decode("latin-1")
        entry = self.log.begin(scope.get("method", "GET"), path, query, user, origin)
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

#!/usr/bin/env python3
"""Refuse a deploy that would put an older release over a newer one.

``redeploy.sh`` calls this after its tests and right before the upload, with the
server's ``/api/build`` reply and the version of the tree it is about to ship.
On 2026-12-16 a deploy whose tests began before another release shipped went
over it: production went from 2.132.0 back to 2.131.1. A fetch does not catch
that, because production can be ahead of ``origin/main``.

Exit 0: the server runs the same release or an older one (or cannot say).
Exit 3: the server runs a newer release; the message says which.
"""
from __future__ import annotations

import json
import re
import sys


def parse(version: str) -> tuple[int, ...] | None:
    """``"2.131.1"`` as ``(2, 131, 1)``; ``None`` for anything else."""
    if not re.fullmatch(r"\d+(\.\d+)*", version.strip()):
        return None
    return tuple(int(part) for part in version.strip().split("."))


def server_is_newer(build_reply: str, local_version: str) -> str | None:
    """The server's version when it is newer than ``local_version``, else ``None``.

    A reply that is not JSON, or has no readable version (a first deploy, a
    server that is down), is not a reason to refuse.
    """
    try:
        served = json.loads(build_reply or "{}").get("version", "")
    except (ValueError, AttributeError):
        return None
    theirs, ours = parse(str(served)), parse(local_version)
    if theirs is None or ours is None:
        return None
    return str(served) if theirs > ours else None


def main(argv: list[str]) -> int:
    if len(argv) != 3:
        print("usage: release_guard.py '<api/build reply>' <local version>", file=sys.stderr)
        return 2
    newer = server_is_newer(argv[1], argv[2])
    if newer is None:
        return 0
    print(
        f"The server runs {newer}, newer than this tree's {argv[2]}: another release shipped "
        "while this one was tested. Fetch, rebase onto it, test again and deploy that. "
        "(--over-newer deploys anyway, for a deliberate rollback.)",
        file=sys.stderr,
    )
    return 3


if __name__ == "__main__":
    sys.exit(main(sys.argv))

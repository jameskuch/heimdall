"""Straighten: manual moves that take a jagged stretch of a cell toward a smooth curve.

Asked for 2026-12-18 (James, on Nasal Monkey c8 in move mode: the skeleton zigzags
between neighboring annotations, and there was no way to fix "this zig zag example").
A person picks the annotations of the stretch in move mode (a box, ⌘-click, a scope)
and chooses **Straighten**: each picked annotation moves in X and Y toward a smooth
curve through its neighbors along the skeleton.  The result is a set of ordinary manual
moves (:mod:`sbfsem.core.moves`), never written to Viking, and nothing straightens
unless a person asks (decision "Nothing moves annotations by default").

The rule, for the picked annotations of one cell:

1. **Held.** A picked annotation with three or more links (a branch point) or none
   (an unlinked one) does not move; neither does the end of a run that is a tip of the
   skeleton (nothing beyond it to curve toward).  A picked loop with no way out is left
   as it is.
2. **Runs.** The rest fall into runs: chains of picked annotations linked one to the
   next.  A run's **anchors** are the unpicked (or held) annotations linked to its two
   ends, and up to :data:`CONTEXT` annotations beyond each anchor along the unbranched
   skeleton are its **context**.  Anchors and context never move.  (The context is data
   for the curve, not a direction it must leave the anchor in: fixed, a zigzagging context
   made the curve overshoot.)
3. **The curve.** Along the chain ``context, anchor, run..., anchor, context`` with ``t`` the distance
   along it, the chain's X and Y minimize

       sum_i  a_i s_i |p_i - q_i|^2 / L^4  +  sum_i  w_i |D_i|^2

   where ``q`` is where each annotation is drawn now, ``D_i`` the second derivative of
   the chain at ``i`` (a divided difference over its two links ``h1``, ``h2``),
   ``s_i = w_i = (h1 + h2) / 2``, ``a_i`` 1 for a picked annotation and
   :data:`ANCHOR_WEIGHT` for an anchor from the second solve on (the curve all but runs
   through it), 1 for the context, and ``L`` the
   **reach**: :data:`REACH_LINKS` times the chain's median link.  Bends shorter than the
   reach go (a zigzag is two links long); bends much longer stay, so a dendrite's own
   curve survives a long pick.  The curve is solved :data:`PASSES` times, the chain's
   distances measured again on the last each time (a zigzag lengthens the chain it is
   measured on).  A link longer than :data:`JUMP_LINKS` median links counts as that long,
   and from the second solve on each annotation's pull is weighed by how far the last
   curve left it (Tukey's biweight): a section misregistered by tens of microns is a sharp
   bend whose annotation moves back alone, its neighbors staying where they are; and an
   anchor on such a section is left out of the curve rather than followed.
4. **Intensity.** Each annotation moves ``intensity`` of the way to its target: 0 moves
   nothing, 1 all the way.  The target is the curve (``target="curve"``, the default), or
   (``target="line"``) the straight line through the run's two anchors, each annotation moved
   in X and Y on its own section.  Where the run's sections climb (or fall) one way from anchor to
   anchor, each goes to where the line crosses its section, so the run lies on the line exactly;
   otherwise (a run that lies in a section, or turns back in Z) each goes to the nearest point of
   the line seen from above.
   (James, 2026-12-18: "intensity of straighten ... 0 ... no movement ... 1 ... a perfectly
   straight line in that plane".  Seen from above alone was tried first: a process running in
   Z has its anchors at one place in X and Y, and no line.)  A run with its two anchors at one
   place has no line: it is held (``"no line"``).

**Guides.** :func:`onto_guide` moves picked annotations onto a guide a person drew in the 3D
view instead (James, 2026-12-18: "draw a vector arrow and a vector curve on which to straighten
the centers (or outside edges) of the annotations"): an arrow (two points, the straight line
through them) or a curve (a centripetal Catmull-Rom spline through the points clicked,
:func:`guide_path`), drawn on the screen's plane.  The guide holds as it is seen from where it
was drawn: each annotation moves in X and Y, at its own section, the least that puts its
center (or the edge chosen) on the guide as seen along that view.  See :func:`onto_guide`.

**Z never changes.**  An annotation is a disc (or an outline) in its section's plane
(CLAUDE.md ground rule 2); a section number is where Viking put it, not a coordinate a
smoother may round.  Z enters only as part of the distance along the chain.

The JavaScript twin is ``static/js/straighten.js``, held to this module by
``tests/fixtures/straighten_cases.json``.
"""

from __future__ import annotations

import math
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field

__all__ = [
    "ALIGNS", "ANCHOR_WEIGHT", "CONTEXT", "EDGE_ON", "GUIDE_SAMPLES", "INTENSITY_DEFAULT", "JUMP_LINKS", "PASSES",
    "REACH_LINKS", "TARGETS", "TUKEY", "MIN_LINK_UM", "Run", "Straightened",
    "straighten", "guide_path", "onto_guide", "jaggedness", "chain_length",
]

#: The reach ``L`` in links of the chain (its median link): a bend over fewer goes, one
#: over many more stays.  The c8 measurements in the module's tests and the move-straighten
#: session's record chose it.
REACH_LINKS = 2.0
#: How far toward the target by default: all the way.  The person asked for it.
INTENSITY_DEFAULT = 1.0
#: What a run is straightened toward: the smooth curve, or the straight line through its anchors.
TARGETS = ("curve", "line")
#: What of an annotation a guide lines up: its center, the edge facing the guide, or the edge on
#: the guide's left or right as it was drawn (from its first point to its last).
ALIGNS = ("center", "facing", "left", "right")
#: Points per span of a curved guide's spline.
GUIDE_SAMPLES = 16
#: A guide that crosses an annotation's section this nearly edge-on (|the guide's normal in
#: X and Y| under this, of 1) cannot be reached by a move in X and Y: the annotation is held.
EDGE_ON = 0.2
#: A link longer than this many times the chain's median link counts as that long in the
#: distance along the chain: a misregistered section's jump is a sharp bend to take out, not a
#: long stretch the curve may wander over.
JUMP_LINKS = 2.0
#: The curve is solved this many times: each time measured again along the last, and each
#: annotation's pull weighed by how far the last curve left it (Tukey's biweight, zero past
#: TUKEY robust sigmas).
PASSES = 4
TUKEY = 4.685
#: How much more an anchor (or an end held at a tip) holds the curve than a picked annotation:
#: the curve all but runs through it, unless it is far off the curve itself.
ANCHOR_WEIGHT = 10.0
#: How many annotations beyond each anchor the curve also follows (not moved): the skeleton
#: beyond the stretch, so an anchor on a misregistered section can be told from the stretch.
CONTEXT = 3
#: Two annotations closer than this along the chain count as this far apart (um), so two
#: discs at one place never divide by zero.
MIN_LINK_UM = 1e-3

Xyz = Sequence[float]


@dataclass
class Run:
    """One chain of picked annotations, as straightened."""

    #: The run's annotations in order along the skeleton; ``free`` the ones that moved.
    ids: list[int]
    free: list[int]
    #: The unpicked (or held) annotations at its two ends, ``None`` where the run ends at a tip.
    anchors: tuple[int | None, int | None]


@dataclass
class Straightened:
    """What :func:`straighten` did: the moves, the runs and what stayed put."""

    #: ``{id: (dx_um, dy_um)}``: each free annotation's move from where it is drawn now.
    moves: dict[int, tuple[float, float]] = field(default_factory=dict)
    runs: list[Run] = field(default_factory=list)
    #: ``{id: reason}`` for every picked annotation that did not move:
    #: ``"branch"``, ``"unlinked"``, ``"tip"``, ``"loop"`` or ``"unknown"`` (not in the cell).
    held: dict[int, str] = field(default_factory=dict)


def _dist(a: Xyz, b: Xyz) -> float:
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)


def _median(values: list[float]) -> float:
    s = sorted(values)
    n = len(s)
    return s[n // 2] if n % 2 else 0.5 * (s[n // 2 - 1] + s[n // 2])


def _solve_banded(d0: list[float], d1: list[float], d2: list[float], rhs: list[float]) -> list[float]:
    """``A x = rhs`` for a symmetric positive definite A of bandwidth 2: ``A[i,i] = d0[i]``,
    ``A[i,i+1] = d1[i]``, ``A[i,i+2] = d2[i]`` (banded Cholesky, as the JavaScript twin)."""
    n = len(d0)
    # L[i] = [L(i, i-2), L(i, i-1), L(i, i)]
    low = [[0.0, 0.0, 0.0] for _ in range(n)]
    for i in range(n):
        for j in range(max(0, i - 2), i + 1):
            a = d0[i] if j == i else d1[j] if j == i - 1 else d2[j]
            s = a
            for k in range(max(0, i - 2), j):
                s -= low[i][k - i + 2] * low[j][k - j + 2]
            if j == i:
                low[i][2] = math.sqrt(max(s, 1e-300))
            else:
                low[i][j - i + 2] = s / low[j][2]
    y = [0.0] * n
    for i in range(n):
        s = rhs[i]
        for k in range(max(0, i - 2), i):
            s -= low[i][k - i + 2] * y[k]
        y[i] = s / low[i][2]
    x = [0.0] * n
    for i in range(n - 1, -1, -1):
        s = y[i]
        for k in range(i + 1, min(n, i + 3)):
            s -= low[k][i - k + 2] * x[k]
        x[i] = s / low[i][2]
    return x


def _smooth_chain(points: list[list[float]], prior: list[float], reach_links: float) -> list[list[float]]:
    """The chain's points on the curve (step 3 of the module's rule), X and Y; every Z as it was.

    Every point of the chain is an unknown, pulled back to where it is with its ``prior``
    weight (1 for a picked annotation and the context, :data:`ANCHOR_WEIGHT` for an anchor or
    an end held at a tip, from the second solve on) times Tukey's weight, which leaves out a
    point far off the last curve (before the first solve, off the running median of three).
    The caller uses only the picked points' answers."""
    n = len(points)
    # The first curve to judge by: each point's running median of three along the chain (the
    # three nearest at the ends), which a lone point tens of microns off does not move.
    current = []
    for i in range(n):
        lo = min(max(i - 1, 0), max(n - 3, 0))
        window = points[lo:lo + 3]
        current.append([_median([p[0] for p in window]), _median([p[1] for p in window]), points[i][2]])
    for step in range(PASSES):
        raw = [max(_dist(points[i] if step == 0 else current[i], points[i + 1] if step == 0 else current[i + 1]),
                   MIN_LINK_UM) for i in range(n - 1)]
        cap = JUMP_LINKS * _median(raw)
        h = [min(v, cap) for v in raw]
        mu = 1.0 / (reach_links * _median(h)) ** 4
        # Tukey's weights: a point far off the last curve stops pulling it, so a misregistered
        # section's annotation alone moves back, its neighbors staying where they are.
        r = [math.hypot(current[i][0] - points[i][0], current[i][1] - points[i][1]) for i in range(n)]
        sigma = max(1.4826 * _median(r), 0.5 * _median(h))
        believe = [max((1.0 - (v / (TUKEY * sigma)) ** 2) ** 2, 1e-6) if v < TUKEY * sigma else 1e-6 for v in r]
        d0 = [0.0] * n
        d1 = [0.0] * n
        d2 = [0.0] * n
        bx = [0.0] * n
        by = [0.0] * n
        for i in range(n):
            s = 0.5 * ((h[i - 1] if i > 0 else 0.0) + (h[i] if i < n - 1 else 0.0))
            c = mu * s * (prior[i] if step else 1.0) * believe[i]
            d0[i] += c
            bx[i] += c * points[i][0]
            by[i] += c * points[i][1]
        for i in range(1, n - 1):
            h1, h2 = h[i - 1], h[i]
            w = 0.5 * (h1 + h2)
            k = 2.0 / (h1 + h2)
            coef = (k / h1, -k * (1.0 / h1 + 1.0 / h2), k / h2)   # on i-1, i, i+1
            for a in range(3):
                for b in range(a, 3):
                    v = w * coef[a] * coef[b]
                    j = i - 1 + a
                    if b == a:
                        d0[j] += v
                    elif b == a + 1:
                        d1[j] += v
                    else:
                        d2[j] += v
        xs = _solve_banded(d0, d1, d2, bx)
        ys = _solve_banded(d0, d1, d2, by)
        current = [[xs[i], ys[i], points[i][2]] for i in range(n)]
    return current


def _context(adj: Mapping[int, set[int]], anchor: int, came: int, taken: set[int]) -> list[int]:
    """Up to :data:`CONTEXT` annotations beyond ``anchor``, away from ``came``, while the skeleton
    does not branch: more of the curve to judge the anchor by, never moved."""
    out: list[int] = []
    prev, at = came, anchor
    while len(out) < CONTEXT:
        nxt = sorted(adj[at] - {prev})
        if len(nxt) != 1 or nxt[0] in taken or nxt[0] in out:
            break
        prev, at = at, nxt[0]
        out.append(at)
    return out


def straighten(
    xyz: Mapping[int, Xyz],
    links: Iterable[tuple[int, int]],
    picked: Iterable[int],
    intensity: float = INTENSITY_DEFAULT,
    *,
    target: str = "curve",
    reach_links: float = REACH_LINKS,
) -> Straightened:
    """Moves that take the picked annotations toward a smooth curve (the module's rule).

    ``xyz`` maps every annotation of the cell (Location ID) to where it is drawn now, um
    (its earlier manual moves included); ``links`` are the cell's links (Viking's
    ``LocationLinks``), each pair once or both ways; ``picked`` the IDs to straighten;
    ``intensity`` 0 to 1; ``target`` one of :data:`TARGETS`; ``reach_links`` the reach
    (:data:`REACH_LINKS`), more than 0.
    """
    if not reach_links > 0:
        raise ValueError(f"reach_links must be more than 0, not {reach_links}")
    if target not in TARGETS:
        raise ValueError(f"target must be one of {TARGETS}, not {target!r}")
    intensity = _unit(intensity)
    adj: dict[int, set[int]] = {i: set() for i in xyz}
    for a, b in links:
        if a != b and a in adj and b in adj:
            adj[a].add(b)
            adj[b].add(a)
    out = Straightened()
    picks = sorted({int(i) for i in picked})
    movable: set[int] = set()
    for i in picks:
        if i not in adj:
            out.held[i] = "unknown"
        elif len(adj[i]) >= 3:
            out.held[i] = "branch"
        elif not adj[i]:
            out.held[i] = "unlinked"
        else:
            movable.add(i)
    seen: set[int] = set()
    for start in sorted(movable):
        if start in seen:
            continue
        # The component of movable picks around `start`.
        comp, stack = [], [start]
        seen.add(start)
        while stack:
            v = stack.pop()
            comp.append(v)
            for u in adj[v]:
                if u in movable and u not in seen:
                    seen.add(u)
                    stack.append(u)
        inside = {v: [u for u in adj[v] if u in movable] for v in comp}
        ends = sorted(v for v in comp if len(inside[v]) <= 1)
        if not ends:
            for v in comp:
                out.held[v] = "loop"
            continue
        # Walk the path from its lower end.
        order = [ends[0]]
        prev = None
        while True:
            nxt = [u for u in inside[order[-1]] if u != prev]
            if not nxt:
                break
            prev = order[-1]
            order.append(nxt[0])
        first, last = order[0], order[-1]
        if len(order) == 1:
            outside = sorted(adj[first] - movable)
            left = outside[0] if outside else None
            right = outside[1] if len(outside) > 1 else None
        else:
            lo = sorted(adj[first] - movable)
            hi = sorted(adj[last] - movable)
            left = lo[0] if lo else None
            right = hi[0] if hi else None
        chain = list(order)
        free_lo, free_hi = 0, len(chain)
        weight = [1.0] * len(chain)
        if left is None:
            out.held[first] = "tip"
            free_lo = 1
            weight[0] = ANCHOR_WEIGHT
        if right is None:
            out.held[last] = "tip"
            free_hi = len(chain) - 1
            weight[-1] = ANCHOR_WEIGHT
        if left is not None:
            ctx = _context(adj, left, first, set(chain))
            chain = [*ctx[::-1], left, *chain]
            weight = [*([1.0] * len(ctx)), ANCHOR_WEIGHT, *weight]
            free_lo += len(ctx) + 1
            free_hi += len(ctx) + 1
        if right is not None:
            ctx = _context(adj, right, last, set(chain))
            chain = [*chain, right, *ctx]
            weight = [*weight, ANCHOR_WEIGHT, *([1.0] * len(ctx))]
        run = Run(ids=order, free=[], anchors=(left, right))
        out.runs.append(run)
        if free_hi <= free_lo:
            continue
        points = [[float(xyz[i][0]), float(xyz[i][1]), float(xyz[i][2])] for i in chain]
        if target == "line":
            # The straight line through the run's two ends beyond it: the anchors, or a held tip.
            pa = xyz[left if left is not None else first]
            pb = xyz[right if right is not None else last]
            line = [pb[k] - pa[k] for k in range(3)]
            # The run's sections, anchor to anchor: climbing one way, each annotation goes where the
            # line crosses its section; else onto the line seen from above.
            zs = [pa[2], *(points[j][2] for j in range(free_lo, free_hi)), pb[2]]
            steps = [z1 - z0 for z0, z1 in zip(zs, zs[1:], strict=False)]
            crossing = all(d > 0 for d in steps) or all(d < 0 for d in steps)
            flat = line[0] * line[0] + line[1] * line[1]
            if not crossing and flat < MIN_LINK_UM * MIN_LINK_UM:
                for j in range(free_lo, free_hi):
                    out.held[chain[j]] = "no line"
                continue
            goal = []
            for p in points:
                if crossing:
                    t = (p[2] - pa[2]) / line[2]
                else:
                    t = ((p[0] - pa[0]) * line[0] + (p[1] - pa[1]) * line[1]) / flat
                goal.append([pa[0] + t * line[0], pa[1] + t * line[1]])
        else:
            goal = _smooth_chain(points, weight, reach_links)
        for j in range(free_lo, free_hi):
            i = chain[j]
            run.free.append(i)
            dx = intensity * (goal[j][0] - points[j][0])
            dy = intensity * (goal[j][1] - points[j][1])
            out.moves[i] = (dx + 0.0, dy + 0.0)
    return out


def _unit(value: float) -> float:
    """A fraction from 0 to 1; NaN is 0."""
    value = float(value)
    return min(1.0, max(0.0, value)) if math.isfinite(value) else 0.0


def guide_path(points: Sequence[Xyz], curved: bool, per_span: int = GUIDE_SAMPLES) -> list[list[float]]:
    """The guide's line through the points a person clicked, um.

    An arrow (``curved`` false) is its two ends.  A curve is a centripetal Catmull-Rom spline
    (alpha 0.5, which never loops or cusps between close points) through every point,
    ``per_span`` points to a span, the ends' phantom points mirrored.  Points closer than
    :data:`MIN_LINK_UM` to the one before are dropped.
    """
    pts: list[list[float]] = []
    for p in points:
        q = [float(p[0]), float(p[1]), float(p[2])]
        if not pts or _dist(pts[-1], q) >= MIN_LINK_UM:
            pts.append(q)
    if not curved or len(pts) < 3:
        return [pts[0], pts[-1]] if len(pts) >= 2 else pts
    ext = [[2 * pts[0][k] - pts[1][k] for k in range(3)], *pts,
           [2 * pts[-1][k] - pts[-2][k] for k in range(3)]]
    out = [pts[0]]
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        t0 = 0.0
        t1 = t0 + max(_dist(p0, p1), MIN_LINK_UM) ** 0.5
        t2 = t1 + max(_dist(p1, p2), MIN_LINK_UM) ** 0.5
        t3 = t2 + max(_dist(p2, p3), MIN_LINK_UM) ** 0.5
        for k in range(1, per_span + 1):
            t = t1 + (t2 - t1) * k / per_span

            def lerp(a: Sequence[float], b: Sequence[float], ta: float, tb: float, tt: float = t) -> list[float]:
                return [((tb - tt) * a[m] + (tt - ta) * b[m]) / (tb - ta) for m in range(3)]

            a1 = lerp(p0, p1, t0, t1)
            a2 = lerp(p1, p2, t1, t2)
            a3 = lerp(p2, p3, t2, t3)
            b1 = lerp(a1, a2, t0, t2)
            b2 = lerp(a2, a3, t1, t3)
            out.append(lerp(b1, b2, t1, t2))
    out[-1] = pts[-1]
    return out


def _nearest_on(path2: list[tuple[float, float]], x: float, y: float) -> tuple[float, float, float, float]:
    """The nearest point of a polyline (its two end spans going on without end) to (x, y),
    and the polyline's unit direction there: ``(qx, qy, tx, ty)``."""
    best = None
    n = len(path2)
    for i in range(n - 1):
        ax, ay = path2[i]
        bx, by = path2[i + 1]
        dx, dy = bx - ax, by - ay
        ll = dx * dx + dy * dy
        if ll <= 0:
            continue
        t = ((x - ax) * dx + (y - ay) * dy) / ll
        if i > 0:
            t = max(t, 0.0)
        if i < n - 2:
            t = min(t, 1.0)
        qx, qy = ax + t * dx, ay + t * dy
        d2 = (x - qx) ** 2 + (y - qy) ** 2
        if best is None or d2 < best[0]:
            ln = math.sqrt(ll)
            best = (d2, qx, qy, dx / ln, dy / ln)
    if best is None:
        raise ValueError("a guide needs two points apart")
    return best[1], best[2], best[3], best[4]


def onto_guide(
    xyz: Mapping[int, Xyz],
    radii: Mapping[int, float],
    picked: Iterable[int],
    path: Sequence[Xyz],
    right: Xyz,
    up: Xyz,
    align: str = "center",
    intensity: float = INTENSITY_DEFAULT,
) -> Straightened:
    """Moves that put the picked annotations on a drawn guide, as seen along the view it was drawn in.

    ``path`` is the guide (:func:`guide_path`), um in the volume's frame; ``right`` and ``up``
    the screen's directions when it was drawn, in the same frame (unit, at right angles): the
    guide is the line on that screen, seen along ``right x up``.  Seen so, an annotation's
    center at signed distance ``s`` from the guide (positive on the guide's left, from its first
    point to its last) must come to ``0`` (``align="center"``), ``-e`` (``"left"``: its left
    edge on the guide), ``+e`` (``"right"``) or ``sign(s) e`` (``"facing"``: the edge facing
    the guide on it, the annotation staying on its side), where ``e = r |n_xy|`` is how far its
    disc of radius ``r`` (``radii``, um) reaches across the guide and ``n_xy`` the X and Y of
    the guide's normal on the screen.  The least move in X and Y that does so is
    ``(goal - s) n_xy / |n_xy|^2``; it is found three times, the guide's nearest point
    measured again each time, and ``intensity`` of it is made.  An annotation the guide
    crosses nearly edge-on (``|n_xy| <`` :data:`EDGE_ON`) cannot be reached in X and Y and is
    held (``"edge-on"``); one not in ``xyz`` is ``"unknown"``.  Z never changes.
    """
    if align not in ALIGNS:
        raise ValueError(f"align must be one of {ALIGNS}, not {align!r}")
    intensity = _unit(intensity)
    path2 = [(_dot(p, right), _dot(p, up)) for p in path]
    out = Straightened()
    for i in sorted({int(v) for v in picked}):
        if i not in xyz:
            out.held[i] = "unknown"
            continue
        p0 = [float(xyz[i][0]), float(xyz[i][1]), float(xyz[i][2])]
        r = max(float(radii.get(i, 0.0) or 0.0), 0.0)
        p = list(p0)
        held = False
        for _ in range(3):
            x, y = _dot(p, right), _dot(p, up)
            qx, qy, tx, ty = _nearest_on(path2, x, y)
            nx2, ny2 = -ty, tx                       # the guide's left on the screen
            n = [nx2 * right[k] + ny2 * up[k] for k in range(3)]
            g2 = n[0] * n[0] + n[1] * n[1]
            if g2 < EDGE_ON * EDGE_ON:
                held = True
                break
            s = (x - qx) * nx2 + (y - qy) * ny2
            e = r * math.sqrt(g2)
            goal = {"center": 0.0, "left": -e, "right": e, "facing": math.copysign(e, s) if s else 0.0}[align]
            step = (goal - s) / g2
            p[0] += step * n[0]
            p[1] += step * n[1]
        if held:
            out.held[i] = "edge-on"
            continue
        out.moves[i] = (intensity * (p[0] - p0[0]) + 0.0, intensity * (p[1] - p0[1]) + 0.0)
    return out


def _dot(a: Xyz, b: Xyz) -> float:
    return float(a[0]) * float(b[0]) + float(a[1]) * float(b[1]) + float(a[2]) * float(b[2])


def jaggedness(xyz: Mapping[int, Xyz], chain: Sequence[int]) -> list[float]:
    """How far (um, in X and Y) each inner annotation of ``chain`` lies off the line between
    its two neighbors, at its own place along them: a zigzag's offsets."""
    out = []
    for a, b, c in zip(chain, chain[1:], chain[2:], strict=False):
        h1 = max(_dist(xyz[a], xyz[b]), MIN_LINK_UM)
        h2 = max(_dist(xyz[b], xyz[c]), MIN_LINK_UM)
        f = h1 / (h1 + h2)
        mx = xyz[a][0] + f * (xyz[c][0] - xyz[a][0])
        my = xyz[a][1] + f * (xyz[c][1] - xyz[a][1])
        out.append(math.hypot(xyz[b][0] - mx, xyz[b][1] - my))
    return out


def chain_length(xyz: Mapping[int, Xyz], chain: Sequence[int]) -> float:
    """The chain's length along its links, um (3-D)."""
    return sum(_dist(xyz[a], xyz[b]) for a, b in zip(chain, chain[1:], strict=False))

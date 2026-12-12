"""Read the render defaults sweep's results (``tools/render_sweep.py``) and
say, per technique and setting, what each costs and how close it holds.

For each technique and setting, over the cells it was built on:

* ``n``, ``failed`` -- builds, and how many did not render (any failure);
* ``p50 s`` / ``p95 s`` -- build seconds (the build alone, as ``sbfsem-measure``
  times it), the 95th percentile over the cells;
* ``err`` -- the error against the technique's default on the same cell: the
  geometric mean over the cells of ``dev_mean_um`` (the pooled mean distance,
  surface to annotations and back) divided by the default's.  1.00 is the
  default; 0.80 is a fifth closer.  ``dev`` is the median ``dev_mean_um``;
* ``big`` / ``small`` -- the mean share of the visible surface too big and too
  small against the annotated solid; ``bigµm`` / ``smallµm`` the median
  distance on each side;
* ``+bodies`` -- the mean, over the cells, of how many bodies more than the
  fewest any build of that cell made (a render that breaks a cell apart);
* ``creases`` -- the median crease density.

``--front`` prints, per technique, the settings no other beats on both p95
seconds and ``err`` (among those with no failure, built on every cell the
technique was, and ``+bodies`` within ``--bodies``): the Pareto front the three
sets are chosen from, by the plan's rules (``choose``):

* **Fast** -- the front's cheapest point whose ``err`` is within 25 % of the
  front's best;
* **Recommended** -- the knee: the point farthest from the straight line
  between the front's two ends, with p95 seconds on a log scale and both axes
  scaled to the front's span;
* **Best wireframe** -- the most faithful point whose p95 build is under
  ``--best-s`` seconds (60 on the server).
"""

from __future__ import annotations

import argparse
import gzip
import json
import math
import sys
from collections import defaultdict
from pathlib import Path
from statistics import median
from typing import Any


def load(paths: list[str]) -> list[dict[str, Any]]:
    rows = []
    for path in paths:
        # The records kept in the repository are gzipped (docs/context/render-sweep-*/runs).
        raw = Path(path).read_bytes()
        text = (gzip.decompress(raw) if path.endswith(".gz") else raw).decode("utf-8")
        for line in text.splitlines():
            if line.strip():
                rows.append(json.loads(line))
    # The last record of a build wins (a run resumed after a lost worker).
    last = {}
    for r in rows:
        last[(r["volume"], int(r["cell"]), r["setting"])] = r
    return list(last.values())


def pct(values: list[float], q: float) -> float:
    if not values:
        return math.nan
    v = sorted(values)
    k = (len(v) - 1) * q
    lo, hi = math.floor(k), math.ceil(k)
    return v[lo] + (v[hi] - v[lo]) * (k - lo)


def summarize(rows: list[dict[str, Any]], *, baseline: str = "default") -> list[dict[str, Any]]:
    by_setting: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for r in rows:
        by_setting[(r["technique"], r["setting"])].append(r)
    base = {(r["technique"], r["volume"], int(r["cell"])): r for r in rows
            if r["setting"].split("|", 1)[1] == baseline and not r.get("failed")}
    fewest: dict[tuple[str, int], int] = {}
    for r in rows:
        if not r.get("failed") and r.get("bodies"):
            key = (r["volume"], int(r["cell"]))
            fewest[key] = min(fewest.get(key, 1 << 30), int(r["bodies"]))
    out = []
    for (technique, setting), group in sorted(by_setting.items()):
        ok = [r for r in group if not r.get("failed")]
        ratios = []
        for r in ok:
            b = base.get((technique, r["volume"], int(r["cell"])))
            if b and b.get("dev_mean_um") and r.get("dev_mean_um"):
                ratios.append(math.log(r["dev_mean_um"] / b["dev_mean_um"]))
        extra = [int(r["bodies"]) - fewest[(r["volume"], int(r["cell"]))] for r in ok
                 if r.get("bodies") and (r["volume"], int(r["cell"])) in fewest]
        times = [float(r["build_s"]) for r in ok if r.get("build_s") is not None]
        out.append({
            "technique": technique,
            "setting": setting.split("|", 1)[1],
            "n": len(group),
            "failed": len(group) - len(ok),
            "p50_s": pct(times, 0.5),
            "p95_s": pct(times, 0.95),
            "err": math.exp(sum(ratios) / len(ratios)) if ratios else math.nan,
            "n_err": len(ratios),
            "dev": median([r["dev_mean_um"] for r in ok if r.get("dev_mean_um") is not None] or [math.nan]),
            "big": _mean([r.get("too_big_share") for r in ok]),
            "small": _mean([r.get("too_small_share") for r in ok]),
            "big_um": median([r["too_big_um"] for r in ok if r.get("too_big_um") is not None] or [math.nan]),
            "small_um": median([r["too_small_um"] for r in ok if r.get("too_small_um") is not None] or [math.nan]),
            "extra_bodies": _mean(extra),
            "creases": median([r["crease_um_per_um2"] for r in ok if r.get("crease_um_per_um2") is not None] or [math.nan]),
            "faces": median([r["faces"] for r in ok if r.get("faces") is not None] or [math.nan]),
            "peak_mb": pct([r["estimate_mb"] for r in ok if r.get("estimate_mb")], 0.95),
            "errors": sorted({str(r.get("fail_stage")) + ": " + str(r.get("error"))[:60]
                              for r in group if r.get("failed")}),
        })
    return out


def _mean(values) -> float:
    v = [float(x) for x in values if x is not None]
    return sum(v) / len(v) if v else math.nan


def front(summary: list[dict[str, Any]], *, bodies: float) -> dict[str, list[dict]]:
    """Per technique: the settings with no failure, ``+bodies`` within
    ``bodies`` and every cell the technique was built on measured, that no
    other such setting beats on both p95 seconds and ``err``, fastest first."""
    cells: dict[str, int] = defaultdict(int)
    for s in summary:
        cells[s["technique"]] = max(cells[s["technique"]], s["n"])
    by_tech: dict[str, list[dict]] = defaultdict(list)
    for s in summary:
        if s["failed"] == 0 and s["n"] >= cells[s["technique"]] and not math.isnan(s["err"]) \
                and (math.isnan(s["extra_bodies"]) or s["extra_bodies"] <= bodies):
            by_tech[s["technique"]].append(s)
    out = {}
    for technique, items in by_tech.items():
        kept = [a for a in items
                if not any((b["p95_s"] <= a["p95_s"] and b["err"] <= a["err"])
                           and (b["p95_s"] < a["p95_s"] or b["err"] < a["err"]) for b in items)]
        out[technique] = sorted(kept, key=lambda s: s["p95_s"])
    return out


def choose(items: list[dict[str, Any]], *, within: float = 0.25,
           best_s: float = 60.0) -> dict[str, dict[str, Any] | None]:
    """The three sets from one technique's front (fastest first)."""
    if not items:
        return {"fast": None, "recommended": None, "best": None}
    lowest = min(s["err"] for s in items)
    fast = next(s for s in items if s["err"] <= (1.0 + within) * lowest)
    if len(items) < 3:
        knee = items[-1]
    else:
        xs = [math.log(max(s["p95_s"], 1e-3)) for s in items]
        ys = [s["err"] for s in items]
        span_x = (max(xs) - min(xs)) or 1.0
        span_y = (max(ys) - min(ys)) or 1.0
        pts = [((x - xs[0]) / span_x, (y - ys[-1]) / span_y) for x, y in zip(xs, ys, strict=True)]
        (x0, y0), (x1, y1) = pts[0], pts[-1]
        length = math.hypot(x1 - x0, y1 - y0) or 1.0
        far = [abs((y1 - y0) * x - (x1 - x0) * y + x1 * y0 - y1 * x0) / length for x, y in pts]
        knee = items[max(range(len(items)), key=far.__getitem__)]
    quick = [s for s in items if s["p95_s"] < best_s]
    best = min(quick, key=lambda s: (s["err"], s["small"] if not math.isnan(s["small"]) else 1.0)) \
        if quick else None
    return {"fast": fast, "recommended": knee, "best": best}


HEAD = ("setting", "n", "fail", "p50 s", "p95 s", "err", "dev", "big", "small",
        "bigµm", "smallµm", "+bodies", "creases", "faces")


def row(s: dict[str, Any]) -> list[str]:
    def f(x, d=2):
        return "–" if x is None or (isinstance(x, float) and math.isnan(x)) else f"{x:.{d}f}"
    return [s["setting"], str(s["n"]), str(s["failed"]), f(s["p50_s"], 1), f(s["p95_s"], 1),
            f(s["err"]), f(s["dev"], 3), f(s["big"]), f(s["small"]), f(s["big_um"], 3),
            f(s["small_um"], 3), f(s["extra_bodies"], 1), f(s["creases"]),
            "–" if math.isnan(s["faces"]) else f"{int(s['faces']):,}"]


def table(items: list[dict[str, Any]]) -> str:
    lines = [list(HEAD)] + [row(s) for s in items]
    widths = [max(len(r[i]) for r in lines) for i in range(len(HEAD))]
    text = []
    for k, r in enumerate(lines):
        text.append("  ".join(c.ljust(widths[i]) if i == 0 else c.rjust(widths[i])
                              for i, c in enumerate(r)))
        if k == 0:
            text.append("  ".join("-" * w for w in widths))
    return "\n".join(text)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("results", nargs="+")
    parser.add_argument("--technique", nargs="*", default=None)
    parser.add_argument("--front", action="store_true")
    parser.add_argument("--bodies", type=float, default=0.5)
    parser.add_argument("--best-s", type=float, default=60.0,
                        help="the Best wireframe set's p95 build limit, seconds")
    parser.add_argument("--json", help="also write the summary as JSON")
    args = parser.parse_args(argv)
    rows = load(args.results)
    summary = summarize(rows)
    if args.technique:
        summary = [s for s in summary if s["technique"] in args.technique]
    for technique in sorted({s["technique"] for s in summary}):
        items = [s for s in summary if s["technique"] == technique]
        print(f"\n== {technique} ({len(items)} settings)")
        print(table(items))
        failed = [s for s in items if s["errors"]]
        for s in failed:
            print(f"  {s['setting']}: " + "; ".join(s["errors"]))
    if args.front:
        for technique, items in front(summary, bodies=args.bodies).items():
            print(f"\n== front: {technique}")
            print(table(items))
            for tier, s in choose(items, best_s=args.best_s).items():
                print(f"  {tier:12s} {s['setting'] if s else '(none)'}")
    if args.json:
        Path(args.json).write_text(json.dumps(summary, indent=1), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())

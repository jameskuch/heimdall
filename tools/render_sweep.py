"""The render defaults sweep's runner (2026-12-12): many cells, many settings,
the numbers ``sbfsem-measure`` reports for each build, one JSON line per build.

The plan is ``docs/context/render-sweep-plan-2026-12-12.md``; the cells come
from ``tools/sweep_panel.py``.  Each build starts from what the app builds: the
render options' app defaults (``render_schema.app_defaults``), the technique's
own (``sbfsem-measure``'s names), and the app's seeding of a cell -- a closed-curve
raster at 0.25 um, 1 um for a blood vessel, whose Hybrid sweeps its discs as
Adaptive tubes -- and then the setting's own values.

* **Stages.** ``stage1``: every technique at its defaults, then each knob it
  reads at a few values across its range, one at a time (``STAGE1``), and the
  user's favorite Screened Poisson settings of 2026-12-12 (``REFERENCES``).
  ``grid:<file>``: the settings a JSON file lists (``[{"technique", "id",
  "set"}]``), for the factorial and the validation of the chosen sets.
* **Workers.** One process per cell at a time (``--workers`` at once): the
  cell is loaded once and every pending build of it runs in that process.
  Builds wait for a share of ``--budget-mb`` (the build gate's own price for
  each, ``SbfsemService.estimate_peak_mb``), so the workers together stay under
  it, and with ``--yield-to`` (the service's ``/api/health``) a build waits
  while the service is building for someone.
* **Resumable.** Results are appended to ``--out``; a run skips every build
  the file already has, a failure included.  A worker that dies (out of
  memory) or overruns (past ``3 * --timeout + 120`` s, a step the build cannot
  stop at) is recorded as a failure for the build it was in, and the cell's
  other builds start again in a new worker.

Run from a checkout (``PYTHONPATH=src``), on a server: CLAUDE.md's "Keep the
Mac light".
"""

from __future__ import annotations

import argparse
import contextlib
import fcntl
import json
import os
import socket
import subprocess
import sys
import time
import urllib.request
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

#: Stage 1: the values each knob is set to, one at a time, per technique.  The
#: techniques are the app's six (2.57.0); a knob is listed for a technique only
#: when the technique reads it (``render_schema``'s show and inert rules).  Two
#: or three values a knob, on either side of the app's default: the pilot
#: (every technique's defaults on the 24 cells, 2026-12-12) put one setting of
#: all six at 1.6 CPU-hours, measuring included, so a full grid was 12 hours.
#: The averaging knobs (Smooth discs, Smooth outlines) move annotations, which
#: the app does not do by default (2026-10-17): they are measured only in the
#: user's favorite, not swept.
STAGE1: dict[str, dict[str, list[Any]]] = {
    "voxel2": {
        "voxel2_um": [0.06, 0.1, 0.15],
        "voxel2_faces": [200_000, 800_000, 1_600_000],
        "voxel_smooth_um": [0.0, 0.25, 1.0],
        "smooth_iterations": [0, 3],
        "tie_um": [0.0, 5.0],
        "voxel2_blend_um": [0.5],
        "exact_tube_deg": [30.0],
        "tube_depth_um": [0.66],
        "surface_smooth_um": [0.25],
        "meshlab": ["isotropic"],
    },
    "poisson": {
        "poisson_um": [0.06, 0.15],
        "poisson_weight": [1.0, 16.0, 32.0],
        "poisson_faces": [400_000, 0],
        "tube_depth_um": [0.66],
        "curve_links_um": [1.0],
        "curve_link_bridge_um": [15.0],
    },
    "closedcurve": {
        "pixel_size_um": [0.025, 0.05, 0.1, 0.15, 0.35, 0.5],
        # Outline blur (2.74.0): MATLAB's 3x3x3 box is the default; the box in
        # each section's plane, and none.
        "curve_blur": ["plane", "none"],
        "curve_tie_um": [0.0, 2.0, 10.0],
        "tube_depth_um": [0.33, 0.66],
        "surface_smooth_um": [0.1, 0.25],
        "curve_links_um": [1.0, 5.0],
        "curve_bridge_um": [0.0, 3.0],
        "curve_link_bridge_um": [2.0, 15.0],
    },
    "hybrid": {
        "pixel_size_um": [0.1, 0.15, 0.5],
        "voxel2_um": [0.06, 0.15],
        "voxel2_faces": [200_000, 800_000],
        "voxel_smooth_um": [0.0, 1.0],
        "tie_um": [0.0],
        "exact_tube_deg": [30.0],
        "tube_depth_um": [0.66],
        "surface_smooth_um": [0.25],
    },
    "original": {
        "smooth_iterations": [0, 2, 4],
        "reduce_fraction": [0.25, 0.5],
        "surface_smooth_um": [0.25],
    },
    "tube": {
        "reduce_fraction": [0.25, 0.5],
        "surface_smooth_um": [0.25],
    },
}

#: Settings measured by name beside stage 1: the screenshot the user liked on
#: 2026-12-12 (Screened Poisson with Smooth outlines 0.25, Curve links 1, Tube
#: depth 0.66), and the Expert level's Most accurate (2.68.0,
#: ``render_schema.MOST_ACCURATE``: Fit alpha 32, no Face cap).
REFERENCES: dict[str, dict[str, dict[str, Any]]] = {
    "poisson": {
        "screenshot": {"curve_avg_paths": 0.25, "curve_links_um": 1.0, "tube_depth_um": 0.66},
        "most-accurate": {"poisson_weight": 32.0, "poisson_faces": 0},
    },
}

#: The closed-curve raster the app seeds a cell with, and a blood vessel's
#: (``curvePixelFor`` in app.js).
SEED_PIXEL_UM = 0.25
VESSEL_PIXEL_UM = 1.0


@dataclass(frozen=True)
class Setting:
    technique: str
    id: str
    set: dict[str, Any] = field(default_factory=dict)

    @property
    def key(self) -> str:
        return f"{self.technique}|{self.id}"


def _fmt(value: Any) -> str:
    return f"{value:g}" if isinstance(value, float) else str(value)


def stage1() -> list[Setting]:
    out = []
    for technique, knobs in STAGE1.items():
        out.append(Setting(technique, "default"))
        for knob, values in knobs.items():
            out.extend(Setting(technique, f"{knob}={_fmt(v)}", {knob: v}) for v in values)
        for name, values in REFERENCES.get(technique, {}).items():
            out.append(Setting(technique, name, dict(values)))
    return out


def grid(path: str) -> list[Setting]:
    rows = json.loads(Path(path).read_text(encoding="utf-8"))
    return [Setting(r["technique"], r["id"], dict(r.get("set") or {})) for r in rows]


def applies(setting: Setting, cell: dict) -> bool:
    """Whether a build of ``cell`` under ``setting`` measures anything of its
    own: Hybrid on a cell without traced outlines is Voxel remesh, built the
    same way to the byte (the pilot's c4555: 400,000 faces, 0.177 um both)."""
    return not (setting.technique == "hybrid" and int(cell.get("curves", 0)) == 0)


def settings_for(stage: str) -> list[Setting]:
    if stage == "stage1":
        return stage1()
    if stage.startswith("grid:"):
        return grid(stage[5:])
    raise SystemExit(f"unknown stage {stage!r}: stage1 or grid:<file>")


def base_options(technique: str, cell: dict) -> dict[str, Any]:
    """What the app builds ``cell`` with under ``technique`` before any knob is
    turned: the app's defaults, the technique's, and the seeding."""
    from sbfsem.service.measure import technique_options
    from sbfsem.service.render_schema import FIELDS

    options = {f.key: f.app_value() for f in FIELDS
               if f.scope == "geometry" and f.in_render and f.key not in ("method", "pathway")}
    options.update(technique_options(technique))
    vessel = int(cell.get("type_id", 1)) == 3
    if options.get("method") in ("closedcurve", "hybrid"):
        options["pixel_size_um"] = VESSEL_PIXEL_UM if vessel else SEED_PIXEL_UM
    if options.get("method") == "hybrid" and vessel:
        options["pathway"] = "adaptive_taubin"
    return options


# -- the shared memory budget -------------------------------------------------
@contextlib.contextmanager
def _locked(path: Path) -> Iterator[None]:
    with open(path, "a+", encoding="utf-8") as fh:
        fcntl.flock(fh, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(fh, fcntl.LOCK_UN)


def _alive(pid: int) -> bool:
    try:
        os.kill(pid, 0)
    except OSError:
        return False
    return True


@contextlib.contextmanager
def budget_share(ledger: Path, mb: float, budget: float) -> Iterator[float]:
    """Wait until ``mb`` fits beside what the other workers hold (or nothing is
    held: a build over the whole budget runs alone), then hold it; yields the
    seconds waited."""
    lock = ledger.with_suffix(".lock")
    pid = os.getpid()
    t0 = time.monotonic()
    while True:
        with _locked(lock):
            held = json.loads(ledger.read_text(encoding="utf-8")) if ledger.exists() else {}
            held = {p: v for p, v in held.items() if _alive(int(p))}
            if not held or sum(held.values()) + mb <= budget:
                held[str(pid)] = mb
                ledger.write_text(json.dumps(held), encoding="utf-8")
                break
        time.sleep(1.0)
    waited = time.monotonic() - t0
    try:
        yield waited
    finally:
        with _locked(lock):
            held = json.loads(ledger.read_text(encoding="utf-8")) if ledger.exists() else {}
            held.pop(str(pid), None)
            ledger.write_text(json.dumps(held), encoding="utf-8")


def service_busy(url: str | None) -> int:
    """Builds the service is running or has queued for someone (0 without a URL)."""
    if not url:
        return 0
    try:
        with urllib.request.urlopen(url, timeout=5) as reply:
            builds = json.loads(reply.read().decode("utf-8")).get("builds", {})
        return int(builds.get("running", 0)) + int(builds.get("queued", 0))
    except (OSError, ValueError):
        return 0


# -- memory, per build ------------------------------------------------------------
def reset_peak() -> None:
    """Linux: start this process's peak resident memory over (``clear_refs`` 5)."""
    with contextlib.suppress(OSError):
        Path("/proc/self/clear_refs").write_text("5", encoding="utf-8")


def peak_mb() -> float | None:
    with contextlib.suppress(OSError):
        for line in Path("/proc/self/status").read_text(encoding="utf-8").splitlines():
            if line.startswith("VmHWM:"):
                return float(line.split()[1]) / 1024.0
    return None


def append(out: Path, row: dict) -> None:
    line = json.dumps(row, default=str) + "\n"
    with _locked(out.with_suffix(".lock")), open(out, "a", encoding="utf-8") as fh:
        fh.write(line)


def done_keys(out: Path, *, failures: bool = True) -> set[tuple[str, int, str]]:
    """The builds ``out`` has a record of; with ``failures`` false, only those
    that rendered (``--retry-failed``: the last record of a build is the one
    the report reads)."""
    keys: set[tuple[str, int, str]] = set()
    if not out.exists():
        return keys
    for line in out.read_text(encoding="utf-8").splitlines():
        try:
            row = json.loads(line)
        except ValueError:
            continue
        if failures or not row.get("failed"):
            keys.add((row["volume"], int(row["cell"]), row["setting"]))
    return keys


# -- one cell's builds, in a worker process -------------------------------------
def run_cell(job: dict) -> int:
    from sbfsem.service.facade import SbfsemService
    from sbfsem.service.measure import BuildTimeout, measure_render

    with contextlib.suppress(OSError):
        Path("/proc/self/oom_score_adj").write_text("1000", encoding="utf-8")
    out, cell, stage = Path(job["out"]), job["cell"], job["stage"]
    heartbeat = Path(job["heartbeat"])
    host = socket.gethostname()
    svc = SbfsemService(offline=False, cache_dir=job.get("cache_dir"))
    common = {"stage": stage, "volume": cell["volume"], "cell": int(cell["cell"]),
              "group": cell.get("group"), "role": cell.get("role"), "label": cell.get("label"),
              "host": host, "threads": os.environ.get("SBFSEM_POISSON_THREADS")}
    try:
        t0 = time.perf_counter()
        try:
            svc.load_neuron(int(cell["cell"]), cell["volume"], include_synapses=False)
            neuron = svc.neuron(int(cell["cell"]), cell["volume"])
        except Exception as exc:  # noqa: BLE001 - a cell that will not load is a record
            for s in job["settings"]:
                append(out, {**common, "setting": s["key"], "technique": s["technique"],
                             "set": s["set"], "failed": True, "fail_stage": "load",
                             "error": f"{type(exc).__name__}: {exc}",
                             "seconds": time.perf_counter() - t0})
            return 0
        memo: dict[str, dict[str, Any]] = {}
        for s in job["settings"]:
            options = {**base_options(s["technique"], cell), **s["set"]}
            technique = s["technique"]
            price = None
            with contextlib.suppress(Exception):
                from sbfsem.service.measure import _gate_price

                price = _gate_price(svc, neuron, {"method": technique, **options})
            waited_busy = 0.0
            if job.get("yield_to"):
                t_busy = time.monotonic()
                while service_busy(job["yield_to"]) and time.monotonic() - t_busy < 900:
                    time.sleep(10.0)
                waited_busy = time.monotonic() - t_busy
            share = min(float(price or job["default_mb"]), float(job["budget_mb"]))
            with budget_share(Path(job["ledger"]), share, float(job["budget_mb"])) as waited:
                heartbeat.write_text(json.dumps({"setting": s["key"], "started": time.time(),
                                                 "technique": technique, "set": s["set"]}),
                                     encoding="utf-8")
                busy_before = service_busy(job.get("yield_to"))
                reset_peak()
                started = time.time()
                row = {**common, "setting": s["key"], "technique": technique, "set": s["set"],
                       "started_at": started, "waited_s": waited, "waited_busy_s": waited_busy}
                try:
                    m = measure_render(neuron, technique, options, service=svc,
                                       timeout_s=float(job["timeout"]),
                                       signed_vertices=int(job["signed_vertices"]), memo=memo)
                except BuildTimeout as exc:
                    row.update(failed=True, fail_stage="timeout", error=str(exc),
                               seconds=time.time() - started)
                except Exception as exc:  # noqa: BLE001 - a failed build is a record
                    row.update(failed=True, fail_stage="build",
                               error=f"{type(exc).__name__}: {exc}"[:2000],
                               seconds=time.time() - started)
                else:
                    row.update(failed=False, **m.to_dict())
                row.update(hwm_mb=peak_mb(), wall_s=time.time() - started,
                           service_busy=max(busy_before, service_busy(job.get("yield_to"))))
                append(out, row)
                # Between builds there is nothing to overrun: the wait for the
                # service or the budget is not this build's.
                with contextlib.suppress(OSError):
                    heartbeat.unlink()
        return 0
    finally:
        with contextlib.suppress(OSError):
            heartbeat.unlink()
        svc.close()


# -- the parent ---------------------------------------------------------------
def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--panel", required=True)
    parser.add_argument("--cells", default="sweep", help="sweep, validation or both")
    parser.add_argument("--only", nargs="*", default=None,
                        help="volume:cell pairs to run (default: the whole panel set)")
    parser.add_argument("--skip", nargs="*", default=None,
                        help="volume:cell pairs to leave out (the RC2 vessel in stages 1 and 2)")
    parser.add_argument("--stage", default="stage1")
    parser.add_argument("--techniques", nargs="*", default=None)
    parser.add_argument("--settings", nargs="*", default=None, help="setting ids to keep")
    parser.add_argument("--out", required=True)
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--timeout", type=float, default=300.0)
    parser.add_argument("--budget-mb", type=float, default=7000.0)
    parser.add_argument("--default-mb", type=float, default=1500.0,
                        help="a build's share when the gate gives no price")
    parser.add_argument("--yield-to", default=None,
                        help="the service's /api/health: wait while it builds for someone")
    parser.add_argument("--cache-dir", default=None)
    parser.add_argument("--signed-vertices", type=int, default=30_000,
                        help="vertices the signed error samples (sbfsem-measure: 100,000)")
    parser.add_argument("--attempts", type=int, default=3,
                        help="workers a cell may lose before its remaining builds are left")
    parser.add_argument("--retry-failed", action="store_true",
                        help="build again what failed (a timeout while the site was busy)")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--_cell", dest="cell_job", default=None, help=argparse.SUPPRESS)
    args = parser.parse_args(argv)

    if args.cell_job:
        return run_cell(json.loads(Path(args.cell_job).read_text(encoding="utf-8")))

    panel = json.loads(Path(args.panel).read_text(encoding="utf-8"))
    cells = (panel["sweep"] if args.cells == "sweep" else panel["validation"]
             if args.cells == "validation" else panel["sweep"] + panel["validation"])
    if args.only:
        wanted = {tuple(x.split(":")) for x in args.only}
        cells = [c for c in cells if (c["volume"], str(c["cell"])) in wanted]
    if args.skip:
        unwanted = {tuple(x.split(":")) for x in args.skip}
        cells = [c for c in cells if (c["volume"], str(c["cell"])) not in unwanted]
    settings = settings_for(args.stage)
    if args.techniques:
        settings = [s for s in settings if s.technique in args.techniques]
    if args.settings:
        settings = [s for s in settings if s.id in args.settings]
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    done = done_keys(out, failures=not args.retry_failed)
    work = Path(str(out) + ".work")
    work.mkdir(exist_ok=True)
    jobs = []
    for cell in cells:
        pending = [s for s in settings if (cell["volume"], int(cell["cell"]), s.key) not in done
                   and applies(s, cell)]
        if pending:
            jobs.append((cell, pending))
    total = sum(len(p) for _, p in jobs)
    print(f"{len(cells)} cells x {len(settings)} settings: {total} builds to run "
          f"({len(done)} already in {out})", flush=True)
    if args.dry_run or not jobs:
        return 0
    # Largest cells first, so the long ones do not trail the run alone.
    jobs.sort(key=lambda j: -int(j[0].get("annotations", 0)))
    running: dict[int, tuple[subprocess.Popen, dict, Path, list[Setting]]] = {}
    queue = list(jobs)
    lost: dict[tuple[str, int], int] = {}
    serial = 0
    while queue or running:
        while queue and len(running) < args.workers:
            cell, pending = queue.pop(0)
            serial += 1
            job_file = work / f"job-{serial}.json"
            beat = work / f"beat-{serial}.json"
            job = {"out": str(out), "cell": cell, "stage": args.stage,
                   "settings": [{"key": s.key, "technique": s.technique, "set": s.set}
                                for s in pending],
                   "timeout": args.timeout, "budget_mb": args.budget_mb,
                   "default_mb": args.default_mb, "ledger": str(work / "ledger.json"),
                   "heartbeat": str(beat), "yield_to": args.yield_to,
                   "cache_dir": args.cache_dir, "signed_vertices": args.signed_vertices}
            job_file.write_text(json.dumps(job), encoding="utf-8")
            proc = subprocess.Popen([sys.executable, __file__, "--panel", args.panel,
                                     "--out", args.out, "--_cell", str(job_file)])
            running[proc.pid] = (proc, cell, beat, pending)
            print(f"start c{cell['cell']} {cell['volume']} ({len(pending)} builds)", flush=True)
        time.sleep(2.0)
        for pid, (proc, cell, beat, pending) in list(running.items()):
            code = proc.poll()
            now_beat = None
            with contextlib.suppress(OSError, ValueError):
                now_beat = json.loads(beat.read_text(encoding="utf-8"))
            overrun = (code is None and now_beat is not None
                       and time.time() - float(now_beat["started"]) > 3 * args.timeout + 120)
            if overrun:
                proc.kill()
                proc.wait()
                code = -9
            if code is None:
                continue
            del running[pid]
            if code == 0:
                print(f"done  c{cell['cell']} {cell['volume']}", flush=True)
                continue
            # Died in a build: that build is a failure; the rest start again.
            if now_beat is not None:
                append(out, {"stage": args.stage, "volume": cell["volume"],
                             "cell": int(cell["cell"]), "group": cell.get("group"),
                             "role": cell.get("role"), "setting": now_beat["setting"],
                             "technique": now_beat["technique"], "set": now_beat["set"],
                             "failed": True, "fail_stage": "overrun" if overrun else "exit",
                             "error": f"worker {'killed past the cap' if overrun else f'exit {code}'}",
                             "seconds": time.time() - float(now_beat["started"]),
                             "host": socket.gethostname()})
                with contextlib.suppress(OSError):
                    beat.unlink()
            done = done_keys(out)
            rest = [s for s in pending if (cell["volume"], int(cell["cell"]), s.key) not in done]
            key = (cell["volume"], int(cell["cell"]))
            lost[key] = lost.get(key, 0) + 1
            again = rest and lost[key] < args.attempts
            print(f"lost  c{cell['cell']} {cell['volume']} (exit {code}); "
                  f"{len(rest) if again else 0} builds again", flush=True)
            if again:
                queue.append((cell, rest))
    return 0


if __name__ == "__main__":
    sys.exit(main())

"""Measure a rendering in the numbers a claim about it must carry.

``sbfsem-measure`` (also ``python -m sbfsem.service.measure``) builds one or
more cells under one or more techniques and reports, per build:

* **bodies** -- how many separate visual bodies the mesh falls into
  (:func:`~sbfsem.geometry.meshdiff.visual_bodies`); a correct cell is 1.
* **faces / vertices** -- the mesh size.
* **build s** -- wall-clock seconds for the build alone.
* **peak MB** -- the process's peak resident memory after the build.  Each
  (cell, technique) runs in its own child process by default, so the number
  belongs to that build and not to whatever ran before it.
* **deviation** -- how far the surface strays from the annotations, in both
  directions (:func:`~sbfsem.geometry.meshdiff.annotation_deviation`):
  ``mean``, ``surface`` (unsupported surface), ``annot`` (unreached
  annotations), ``p95`` and ``max``, all in microns; then the exterior-only
  variants ``ext`` (surface the mesh does not enclose) and ``annext`` (rims
  the mesh does not enclose), and ``hidden``, the share of the surface area
  buried inside the render itself -- a piece-assembled render hides a
  quarter of its area inside its own soma and scores it ~0 in ``surface``.
* **creases** -- microns of edge sharper than 45 degrees per square micron
  of surface (:func:`~sbfsem.geometry.meshdiff.crease_density`): the
  staircase of a section-by-section raster is creases, and a smooth surface
  has few.  The number the Closed curve method's averaging
  (``--set curve_avg_discs=0.5``) is held to, beside the deviation.
* **too big / too small** -- the surface against the annotated solid, by side
  (:func:`~sbfsem.geometry.meshdiff.signed_error`, Render compare's red and
  blue, 2.63.0): the share of the visible surface outside the solid (the render
  too big there) and inside it (too small), and the mean distance on each side;
  surface buried inside the render is left out and counted as its hidden share.
  Columns ``big`` and ``small`` are the shares; ``--json`` has the rest.

A build that fails -- an exception, or past ``--timeout`` seconds -- is a
failure record (:class:`RenderFailure`) in ``--json``'s ``failures``, beside
the results: "always renders" is a failure count of 0.

Save a run with ``--json before.json``, change the code, and run again with
``--compare before.json`` to get a delta line under every row.  That pair is
what a before/after geometry claim should quote.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
import time
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from typing import Any

import numpy as np

from .. import progress
from ..core.structure import Neuron
from ..geometry.meshdiff import (
    SIGNED_SAMPLE,
    annotation_deviation,
    crease_density,
    signed_error,
    visual_bodies,
)
from .facade import SbfsemService, annotation_ground_truth, curve_averaging
from .render_schema import MOST_ACCURATE, SPEED_TIERS, technique_table

__all__ = [
    "TECHNIQUES",
    "RenderFailure",
    "RenderMeasurement",
    "main",
    "measure_render",
    "technique_options",
]

#: The app's named techniques, as render options: the render bar's picker and
#: every Render compare pane's picker are built from the same list
#: (``sbfsem.service.render_schema.PRESETS``), so a name here is a name there.
#: A measurement wants fixed values the app seeds per cell instead -- a tube
#: unsmoothed, closed-curve rasters at the app's 0.25 um (it uses 1 um for
#: blood vessels: pass ``--set pixel_size_um=1``) -- and the presets carry
#: those as ``measure_set``.  ``voxel2_iso``, ``voxel2_qem`` and
#: ``voxel2_poisson`` put the default technique through MeshLab.
TECHNIQUES: dict[str, dict[str, Any]] = technique_table()
#: The Expert level's Most accurate button (2.68.0): every option Screened Poisson
#: reads, set for the closest fit (``render_schema.MOST_ACCURATE``).
TECHNIQUES["accurate"] = dict(MOST_ACCURATE)
#: The More menus' render speeds (2.79.0): ``fast``, ``recommended`` and ``best``
#: (``render_schema.SPEED_TIERS``), each the options it sets over the app's defaults.
for _tier in SPEED_TIERS:
    TECHNIQUES[_tier.id] = dict(_tier.set)

_ALIASES = {
    "voxel_orig": "voxel",
    "adaptive_taubin": "adaptive",
    "curvemesh": "tube",
    "curve": "closedcurve",
    "volume": "closedcurve",
    "mixed": "hybrid",
}


def _parse_value(text: str) -> Any:
    """``--set`` values: numbers become numbers, true/false booleans."""
    low = text.strip().lower()
    if low in ("true", "false"):
        return low == "true"
    for cast in (int, float):
        try:
            return cast(text)
        except ValueError:
            continue
    return text


def technique_options(technique: str, overrides: dict[str, Any] | None = None) -> dict[str, Any]:
    """Render options for a named technique, with ``overrides`` applied.

    Unknown technique names raise; unknown option keys are left for
    :meth:`SbfsemService.build_mesh` to reject, so a typo never measures a
    default in silence.
    """
    key = _ALIASES.get(technique.lower(), technique.lower())
    try:
        options = dict(TECHNIQUES[key])
    except KeyError:
        raise ValueError(
            f"unknown technique {technique!r}; one of {', '.join(TECHNIQUES)}"
        ) from None
    options.update(overrides or {})
    return options


@dataclass(frozen=True)
class RenderMeasurement:
    """Everything ``sbfsem-measure`` reports for one build."""

    cell: int
    source: str
    technique: str
    options: dict[str, Any]
    bodies: int
    faces: int
    vertices: int
    surface_area_um2: float
    build_s: float
    peak_rss_mb: float
    deviation_s: float
    n_discs: int
    n_curves: int
    #: ``None`` when the cell has no annotations to measure against.
    dev_mean_um: float | None = None
    dev_surface_um: float | None = None
    dev_annotation_um: float | None = None
    dev_p95_um: float | None = None
    dev_max_um: float | None = None
    excess_volume_um3: float | None = None
    sample_spacing_um: float | None = None
    #: Exterior-only variants (2026-09-09): surface and rims the mesh does not
    #: enclose.  A render made of interpenetrating pieces hides part of its
    #: surface inside itself, where the raw metric scores it ~0.
    dev_exterior_um: float | None = None
    dev_annotation_exterior_um: float | None = None
    hidden_surface_fraction: float | None = None
    #: Microns of edge over 45 degrees per square micron of surface (2026-10-16;
    #: ``None`` in a file written before it).
    crease_um_per_um2: float | None = None
    #: The surface against the annotated solid, by side
    #: (:class:`~sbfsem.geometry.meshdiff.SignedError`, 2026-12-12; ``None`` in a
    #: file written before it): the shares of the visible surface too big and too
    #: small, the mean distance on each side, the signed mean, the share buried
    #: inside the render (not scored), the tolerance a vertex counts as on the
    #: solid within, and how many vertices were measured.
    too_big_share: float | None = None
    too_small_share: float | None = None
    too_big_um: float | None = None
    too_small_um: float | None = None
    signed_mean_um: float | None = None
    signed_hidden_share: float | None = None
    signed_tolerance_um: float | None = None
    signed_vertices: int | None = None
    signed_s: float | None = None
    #: What the build gate priced the build at, MB (``estimate_peak_mb``).
    estimate_mb: float | None = None
    #: The build's own record of what it chose, where it keeps one: Screened
    #: Poisson's detail and why, Voxel remesh's grid (``Mesh.meta``, numbers and
    #: words only).
    plan: dict[str, Any] | None = None
    #: The surface's fingerprint (SHA-1 of its vertices and faces): two settings
    #: with the same one built the same surface.
    mesh_sha1: str | None = None
    #: The numbers past the build were copied from an earlier build of the same
    #: surface (``memo``), not measured again.
    reused: bool = False

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> RenderMeasurement:
        known = set(cls.__dataclass_fields__)
        return cls(**{k: v for k, v in data.items() if k in known})

    @property
    def key(self) -> tuple[str, int, str]:
        return (self.source, self.cell, self.technique)


@dataclass(frozen=True)
class RenderFailure:
    """A build that did not render: ``stage`` is ``load`` (the cell), ``build``
    (an exception), ``timeout`` (past the time cap) or ``exit`` (the child
    process died: out of memory, a signal), with the error's text and the
    seconds spent."""

    cell: int
    source: str
    technique: str
    options: dict[str, Any]
    stage: str
    error: str
    seconds: float
    failed: bool = True

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> RenderFailure:
        known = set(cls.__dataclass_fields__)
        return cls(**{k: v for k, v in data.items() if k in known})


class BuildTimeout(Exception):
    """A build stopped at the time cap (:func:`measure_render`'s ``timeout_s``)."""


def _peak_rss_mb() -> float:
    import resource

    peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    # macOS reports bytes, Linux kilobytes.
    return peak / (1024 * 1024) if sys.platform == "darwin" else peak / 1024


def _gate_price(svc, neuron: Neuron, options: dict[str, Any]) -> float | None:
    """What the build gate prices ``options`` at, MB, as the mesh route asks it."""
    estimate = getattr(svc, "estimate_peak_mb", None)
    if estimate is None:
        return None
    try:
        return float(estimate(
            int(neuron.id), neuron.source, method=options.get("method", "cylinder"),
            pixel_size_um=float(options.get("pixel_size_um", 0.05)),
            pathway=options.get("pathway", "original"),
            meshlab=options.get("meshlab", "none"),
            meshlab_depth=int(options.get("meshlab_depth", 9)),
            curve_averaging=curve_averaging(options.get("method", "cylinder"), options),
            voxel2_faces=options.get("voxel2_faces"), voxel2_um=options.get("voxel2_um"),
            curve_options=options, field_options=options, neuron=neuron))
    except Exception:  # noqa: BLE001 - a price is a note beside the numbers, never a failure
        return None


def _plan(meta: dict[str, Any]) -> dict[str, Any] | None:
    kept = {k: v for k, v in (meta or {}).items()
            if isinstance(v, (bool, int, float, str)) and not k.startswith("_")}
    return kept or None


def measure_render(
    neuron: Neuron,
    technique: str = "voxel2",
    overrides: dict[str, Any] | None = None,
    *,
    samples: int = 60_000,
    service: SbfsemService | None = None,
    timeout_s: float | None = None,
    signed: bool = True,
    signed_vertices: int = SIGNED_SAMPLE,
    memo: dict[str, dict[str, Any]] | None = None,
) -> RenderMeasurement:
    """Build ``neuron`` under ``technique`` and measure the result.

    ``overrides`` are render option keys (``voxel_smooth_um=0.3``,
    ``tie_um=0`` ...) laid over the technique's own.  The build is uncached
    and timed on its own; the deviation is timed separately.  ``peak_rss_mb``
    is the *process* peak, so call this from a fresh process (the CLI does)
    when the number matters.  ``timeout_s`` stops the build at its next step
    past that many seconds (:class:`BuildTimeout`), MeshLab's solver with it.
    ``signed`` measures the surface by side too (the ``too_*`` fields), on
    ``signed_vertices`` of its vertices.  ``memo``, a dict kept across calls on
    the same cell, skips measuring a surface already measured: a setting that
    builds the same surface as another (a knob the build ignores, a cap above
    what it makes) gets that build's numbers, ``reused``.
    """
    options = technique_options(technique, overrides)
    svc = service or SbfsemService(offline=True)
    price = _gate_price(svc, neuron, options)
    t0 = time.perf_counter()
    if timeout_s:
        deadline = time.monotonic() + float(timeout_s)
        try:
            with progress.stoppable(lambda: time.monotonic() > deadline):
                mesh = svc.build_mesh(neuron, **options)
        except progress.Stopped:
            raise BuildTimeout(f"over {float(timeout_s):g} s") from None
    else:
        mesh = svc.build_mesh(neuron, **options)
    build_s = time.perf_counter() - t0
    peak = _peak_rss_mb()

    digest = hashlib.sha1(usedforsecurity=False)
    digest.update(np.ascontiguousarray(mesh.vertices).tobytes())
    digest.update(np.ascontiguousarray(mesh.faces).tobytes())
    sha1 = digest.hexdigest()
    key = f"{sha1}|{samples}|{signed}|{signed_vertices}"
    if memo is not None and key in memo:
        return RenderMeasurement(
            cell=int(neuron.id), source=str(neuron.source),
            technique=_ALIASES.get(technique.lower(), technique.lower()),
            options=options, build_s=build_s, peak_rss_mb=peak, estimate_mb=price,
            plan=_plan(getattr(mesh, "meta", {})), mesh_sha1=sha1, reused=True,
            **memo[key])

    t1 = time.perf_counter()
    centers, radii, polygons = annotation_ground_truth(neuron)
    dev = annotation_deviation(mesh, centers, radii, polygons, samples=samples)
    deviation_s = time.perf_counter() - t1
    t2 = time.perf_counter()
    side = signed_error(mesh, centers, radii, polygons, vertices=signed_vertices) \
        if signed else None
    signed_s = time.perf_counter() - t2 if signed else None

    measured: dict[str, Any] = {
        "bodies": visual_bodies(mesh),
        "faces": int(len(mesh.faces)),
        "vertices": int(mesh.n_vertices),
        "surface_area_um2": float(mesh.surface_area()) if not mesh.is_empty else 0.0,
        "deviation_s": deviation_s,
        "n_discs": int(len(centers)),
        "n_curves": int(len(polygons)),
        "dev_mean_um": dev.mean_um if dev else None,
        "dev_surface_um": dev.surface_um if dev else None,
        "dev_annotation_um": dev.annotation_um if dev else None,
        "dev_p95_um": dev.p95_um if dev else None,
        "dev_max_um": dev.max_um if dev else None,
        "excess_volume_um3": dev.excess_volume_um3 if dev else None,
        "sample_spacing_um": dev.sample_spacing_um if dev else None,
        "dev_exterior_um": dev.exterior_um if dev else None,
        "dev_annotation_exterior_um": dev.annotation_exterior_um if dev else None,
        "hidden_surface_fraction": dev.hidden_fraction if dev else None,
        "crease_um_per_um2": crease_density(mesh),
        "too_big_share": side.too_big_share if side else None,
        "too_small_share": side.too_small_share if side else None,
        "too_big_um": side.too_big_mean_um if side else None,
        "too_small_um": side.too_small_mean_um if side else None,
        "signed_mean_um": side.mean_signed_um if side else None,
        "signed_hidden_share": side.hidden_share if side else None,
        "signed_tolerance_um": side.tolerance_um if side else None,
        "signed_vertices": min(int(mesh.n_vertices), int(signed_vertices)) if side else None,
        "signed_s": signed_s,
    }
    if memo is not None:
        memo[key] = {**measured, "deviation_s": 0.0, "signed_s": 0.0 if signed else None}
    return RenderMeasurement(
        cell=int(neuron.id),
        source=str(neuron.source),
        technique=_ALIASES.get(technique.lower(), technique.lower()),
        options=options,
        build_s=build_s,
        peak_rss_mb=peak,
        mesh_sha1=sha1,
        **measured,
        estimate_mb=price,
        plan=_plan(getattr(mesh, "meta", {})),
    )


# -- command line -------------------------------------------------------------

_COLUMNS: list[tuple[str, str, int]] = [
    # (attribute, header, width)
    ("bodies", "bodies", 6),
    ("faces", "faces", 10),
    ("build_s", "build s", 8),
    ("peak_rss_mb", "peak MB", 8),
    ("dev_mean_um", "dev µm", 7),
    ("dev_surface_um", "surface", 7),
    ("dev_annotation_um", "annot", 7),
    ("dev_p95_um", "p95", 7),
    ("dev_max_um", "max", 7),
    ("dev_exterior_um", "ext", 7),
    ("dev_annotation_exterior_um", "annext", 7),
    ("hidden_surface_fraction", "hidden", 7),
    ("crease_um_per_um2", "creases", 7),
    ("too_big_share", "big", 6),
    ("too_small_share", "small", 6),
    ("n_discs", "discs", 6),
    ("n_curves", "curves", 6),
]


def _fmt(value: Any, width: int, *, delta: bool = False) -> str:
    if value is None:
        return "–".rjust(width)
    if isinstance(value, bool):
        return str(value).rjust(width)
    if isinstance(value, int):
        text = f"{value:+,}" if delta else f"{value:,}"
    else:
        text = f"{value:+.3f}" if delta else f"{value:.3f}"
        if abs(value) >= 100:
            text = f"{value:+.1f}" if delta else f"{value:.1f}"
    return text.rjust(width)


def _format_table(results: list[RenderMeasurement],
                  baseline: dict[tuple, RenderMeasurement] | None) -> str:
    label_w = max(24, *(len(f"c{r.cell} {r.technique}") + 2 for r in results))
    head = "cell / technique".ljust(label_w) + " ".join(h.rjust(w) for _, h, w in _COLUMNS)
    lines = [head, "-" * len(head)]
    for r in results:
        lines.append(
            f"c{r.cell} {r.technique}".ljust(label_w)
            + " ".join(_fmt(getattr(r, a), w) for a, _, w in _COLUMNS)
        )
        before = baseline.get(r.key) if baseline else None
        if before is not None:
            deltas = []
            for a, _, w in _COLUMNS:
                now, then = getattr(r, a), getattr(before, a)
                deltas.append(_fmt(None if now is None or then is None else now - then,
                                   w, delta=True))
            lines.append("  Δ vs baseline".ljust(label_w) + " ".join(deltas))
    return "\n".join(lines)


def _load_baseline(path: str) -> dict[tuple, RenderMeasurement]:
    with open(path, encoding="utf-8") as fh:
        payload = json.load(fh)
    out = {}
    for item in payload.get("results", []):
        m = RenderMeasurement.from_dict(item)
        out[m.key] = m
    return out


def _parse_sets(pairs: list[str]) -> dict[str, Any]:
    overrides: dict[str, Any] = {}
    for pair in pairs:
        if "=" not in pair:
            raise SystemExit(f"--set expects key=value, got {pair!r}")
        key, value = pair.split("=", 1)
        overrides[key.strip()] = _parse_value(value)
    return overrides


def _measure_one(args: argparse.Namespace) -> RenderMeasurement | RenderFailure:
    """Load one cell and measure it under one technique, in this process; a
    build that fails is a :class:`RenderFailure`."""
    overrides = _parse_sets(args.set)
    options = technique_options(args.technique, overrides)
    svc = SbfsemService(offline=args.offline, cache_dir=args.cache_dir)
    stage, t0 = "load", time.perf_counter()
    try:
        svc.load_neuron(args.cell, args.source, include_synapses=False)
        neuron = svc.neuron(args.cell, args.source)
        stage, t0 = "build", time.perf_counter()
        return measure_render(
            neuron, args.technique, overrides,
            samples=args.samples, service=svc, timeout_s=getattr(args, "timeout", None),
        )
    except BuildTimeout as exc:
        return RenderFailure(int(args.cell), str(args.source), _name(args.technique), options,
                             "timeout", str(exc), time.perf_counter() - t0)
    except (ValueError, TypeError, KeyError) as exc:
        if "unknown render option" in str(exc):
            raise
        return RenderFailure(int(args.cell), str(args.source), _name(args.technique), options,
                             stage, f"{type(exc).__name__}: {exc}", time.perf_counter() - t0)
    except Exception as exc:  # noqa: BLE001 - a failed build is a record, not a crash
        return RenderFailure(int(args.cell), str(args.source), _name(args.technique), options,
                             stage, f"{type(exc).__name__}: {exc}", time.perf_counter() - t0)
    finally:
        svc.close()


def _name(technique: str) -> str:
    return _ALIASES.get(technique.lower(), technique.lower())


def _child_command(cell: int, technique: str, args: argparse.Namespace) -> list[str]:
    cmd = [sys.executable, "-m", "sbfsem.service.measure", "--_one", str(cell),
           "--source", args.source, "--technique", technique,
           "--samples", str(args.samples)]
    if getattr(args, "timeout", None):
        cmd += ["--timeout", str(args.timeout)]
    for pair in args.set:
        cmd += ["--set", pair]
    if args.offline:
        cmd.append("--offline")
    if args.cache_dir:
        cmd += ["--cache-dir", args.cache_dir]
    return cmd


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="sbfsem-measure",
        description=(
            "Measure renders: visual bodies, size, build time, peak memory and "
            "deviation from the annotations. Numbers before claims."
        ),
        epilog=(
            "examples:\n"
            "  sbfsem-measure 1178 --technique voxel\n"
            "  sbfsem-measure 1178 118 --technique voxel wrap --set tie_um=0\n"
            "  sbfsem-measure 1178 --json before.json   # then change code, then\n"
            "  sbfsem-measure 1178 --compare before.json\n"
            "  sbfsem-measure 1178 --offline --cache-dir tests/cassettes   # the pinned cell\n"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("cells", nargs="*", type=int, metavar="cell",
                        help="structure IDs to measure")
    parser.add_argument("--source", default="i",
                        help="volume name or abbreviation (default: i, Inferior Monkey)")
    # Voxel remesh, the app's default (2.57.0; Voxel remesh orig until then).  The
    # techniques retired from the app are still measured by name.
    parser.add_argument("--technique", nargs="+", default=["voxel2"],
                        help=f"one or more of {', '.join(TECHNIQUES)} (default: voxel2)")
    parser.add_argument("--set", action="append", default=[], metavar="KEY=VALUE",
                        help="override a render option, e.g. --set voxel_smooth_um=0.3")
    parser.add_argument("--samples", type=int, default=60_000,
                        help="surface samples for the deviation metric (default: 60000)")
    parser.add_argument("--offline", action="store_true",
                        help="never contact Viking; fail on a cache miss")
    parser.add_argument("--cache-dir", default=None,
                        help="OData disk cache to read (default: $SBFSEM_CACHE_DIR or the user cache)")
    parser.add_argument("--json", metavar="PATH", help="also write the results as JSON")
    parser.add_argument("--compare", metavar="PATH",
                        help="a previous --json file; prints a delta line under each row")
    parser.add_argument("--in-process", action="store_true",
                        help="run every build in this process (peak MB then accumulates)")
    parser.add_argument("--timeout", type=float, default=None, metavar="S",
                        help="stop a build past S seconds and record it as failed")
    parser.add_argument("--list", action="store_true",
                        help="list techniques and option keys, then exit")
    parser.add_argument("--_one", type=int, dest="cell", help=argparse.SUPPRESS)
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)

    if args.list:
        print("techniques:")
        for name, opts in TECHNIQUES.items():
            print(f"  {name:12s} {opts}")
        print("option keys:")
        keys = sorted(set(SbfsemService.MESH_OPTION_DEFAULTS)
                      | {"method", "smooth_iterations", "reduce_fraction", "pixel_size_um"})
        print("  " + ", ".join(keys))
        return 0

    if args.cell is not None:
        # Child mode: one build, one JSON object on stdout, logs on stderr.
        args.technique = args.technique[0]
        print(json.dumps(_measure_one(args).to_dict()))
        return 0

    if not args.cells:
        parser.error("give at least one cell ID (or --list)")

    results: list[RenderMeasurement] = []
    failures: list[RenderFailure] = []
    for cell in args.cells:
        for technique in args.technique:
            options = technique_options(technique, _parse_sets(args.set))  # fail early on a typo
            if args.in_process:
                one = argparse.Namespace(**{**vars(args), "cell": cell, "technique": technique})
                outcome = _measure_one(one)
            else:
                t0 = time.perf_counter()
                # The child stops its own build at --timeout; this is the cap on
                # what it cannot stop (a step with no check, the measurement).
                cap = 3.0 * args.timeout + 120.0 if args.timeout else None
                try:
                    proc = subprocess.run(
                        _child_command(cell, technique, args), capture_output=True, text=True,
                        timeout=cap,
                    )
                except subprocess.TimeoutExpired:
                    outcome = RenderFailure(cell, args.source, _name(technique), options,
                                            "timeout", f"child over {cap:g} s",
                                            time.perf_counter() - t0)
                else:
                    sys.stderr.write(proc.stderr)
                    if proc.returncode != 0:
                        outcome = RenderFailure(cell, args.source, _name(technique), options,
                                                "exit", f"exit {proc.returncode}",
                                                time.perf_counter() - t0)
                    else:
                        data = json.loads(proc.stdout)
                        outcome = (RenderFailure.from_dict(data) if data.get("failed")
                                   else RenderMeasurement.from_dict(data))
            if isinstance(outcome, RenderFailure):
                failures.append(outcome)
                print(f"c{cell} {technique}: FAILED ({outcome.stage}: {outcome.error})",
                      file=sys.stderr)
            else:
                results.append(outcome)

    baseline = _load_baseline(args.compare) if args.compare else None
    if results:
        print(_format_table(results, baseline))
    if args.json:
        with open(args.json, "w", encoding="utf-8") as fh:
            json.dump({
                "measured_at": datetime.now(UTC).isoformat(timespec="seconds"),
                "results": [r.to_dict() for r in results],
                "failures": [f.to_dict() for f in failures],
            }, fh, indent=1)
        print(f"wrote {args.json}")
    return 1 if failures else 0


if __name__ == "__main__":  # pragma: no cover
    sys.exit(main())

"""sbfsem-measure: the numbers a geometry claim quotes."""

from __future__ import annotations

import json

import numpy as np
import pytest

from sbfsem.geometry.mesh import Mesh, concatenate
from sbfsem.geometry.meshdiff import visual_bodies
from sbfsem.geometry.primitives import sphere
from sbfsem.service import measure
from sbfsem.service.measure import (
    RenderMeasurement,
    main,
    measure_render,
    technique_options,
)


def test_visual_bodies_counts_touching_pieces_as_one():
    a = sphere(1.0)
    far = sphere(1.0).translate([5.0, 0.0, 0.0])
    near = sphere(1.0).translate([2.1, 0.0, 0.0])  # 0.1 um gap: reads as one
    assert visual_bodies(a) == 1
    assert visual_bodies(concatenate([a, far])) == 2
    assert visual_bodies(concatenate([a, near])) == 1
    assert visual_bodies(concatenate([a, near, far])) == 2
    assert visual_bodies(Mesh(np.zeros((0, 3)), np.zeros((0, 3)))) == 0


def test_visual_bodies_ignores_unreferenced_vertices():
    a = sphere(1.0)
    stray = Mesh(np.vstack([a.vertices, [[40.0, 40.0, 40.0]]]), a.faces)
    assert visual_bodies(stray) == 1


def test_technique_options_resolve_aliases_and_overrides():
    assert technique_options("voxel") == {"method": "cylinder", "pathway": "voxel"}
    assert technique_options("adaptive_taubin")["pathway"] == "adaptive_taubin"
    assert technique_options("tube")["smooth_iterations"] == 0
    assert technique_options("voxel", {"tie_um": 0})["tie_um"] == 0
    with pytest.raises(ValueError, match="unknown technique"):
        technique_options("balloon")


#: The names ``--technique`` took before they were derived from the app's
#: preset list, with what each meant, pinned: a measurement quoted last week
#: must still mean the same thing.
PINNED_TECHNIQUES = {
    "voxel": {"method": "cylinder", "pathway": "voxel"},
    "voxel2": {"method": "cylinder", "pathway": "voxel2"},
    "convolution": {"method": "cylinder", "pathway": "convolution"},
    "ultraliser": {"method": "cylinder", "pathway": "ultraliser"},
    "original": {"method": "cylinder", "pathway": "original"},
    "adaptive": {"method": "cylinder", "pathway": "adaptive_taubin"},
    "wrap": {"method": "cylinder", "pathway": "wrap"},
    "tube": {"method": "curvemesh", "pathway": "original", "smooth_iterations": 0},
    "closedcurve": {"method": "closedcurve", "pathway": "original", "pixel_size_um": 0.25},
    # Hybrid is one field since 2.57.0, as the app builds it; its old pieces are
    # `--technique voxel --set method=hybrid`.
    "hybrid": {"method": "hybrid", "pathway": "voxel2", "pixel_size_um": 0.25},
}


def test_techniques_are_the_apps_presets_and_keep_their_old_meanings():
    for name, options in PINNED_TECHNIQUES.items():
        assert measure.TECHNIQUES[name] == options, name
        assert technique_options(name) == options, name
    assert technique_options("adaptive_taubin") == PINNED_TECHNIQUES["adaptive"]
    # The three MeshLab entries of the app's pickers are names here too.
    for name, mode in (("voxel2_iso", "isotropic"), ("voxel2_qem", "qem"),
                       ("voxel2_poisson", "poisson")):
        assert technique_options(name) == {
            "method": "cylinder", "pathway": "voxel2", "meshlab": mode}
    # Screened Poisson from the annotations (2.55.0) reads no pathway.
    assert technique_options("poisson") == {"method": "poisson", "pathway": "original"}
    # The Expert level's Most accurate button (2.68.0), every option it sets.
    assert technique_options("accurate")["poisson_weight"] == 32
    # The More menus' render speeds (2.79.0).
    assert technique_options("fast")["pixel_size_um"] == 0.25
    assert set(measure.TECHNIQUES) == set(PINNED_TECHNIQUES) | {
        "voxel2_iso", "voxel2_qem", "voxel2_poisson", "poisson", "accurate",
        "fast", "recommended", "best"}


def test_measure_render_reports_every_number(c943):
    m = measure_render(c943, "original", samples=5_000)
    assert m.cell == 943
    assert m.technique == "original"
    assert m.bodies >= 1
    assert m.faces > 0 and m.vertices > 0
    assert m.build_s > 0 and m.peak_rss_mb > 0
    assert m.n_discs > 0
    assert m.dev_mean_um is not None and m.dev_mean_um >= 0
    assert m.dev_p95_um is not None and m.dev_max_um is not None
    # By side (2026-12-12): shares of the visible surface, means on each side.
    assert 0 <= m.too_big_share <= 1 and 0 <= m.too_small_share <= 1
    assert m.too_big_share + m.too_small_share <= 1 + 1e-9
    assert m.signed_hidden_share is not None and m.signed_tolerance_um > 0
    assert m.signed_vertices == min(m.vertices, 100_000)
    # Round-trips through the JSON the CLI writes and --compare reads.
    assert RenderMeasurement.from_dict(json.loads(json.dumps(m.to_dict()))) == m
    # A file written before the signed fields still reads.
    old = {k: v for k, v in m.to_dict().items() if not k.startswith(("too_", "signed_"))}
    assert RenderMeasurement.from_dict(old).too_big_share is None


def test_the_signed_error_is_the_maps_and_a_sample_is_close(c943):
    """With every vertex, :func:`signed_error` is the error map's ``signed`` to the
    bit; a sample of the vertices is an estimate of it."""
    from sbfsem.geometry.meshdiff import deviation_map, signed_error
    from sbfsem.service.facade import SbfsemService, annotation_ground_truth

    svc = SbfsemService(offline=True)
    mesh = svc.build_mesh(c943, method="cylinder", pathway="original")
    centers, radii, polygons = annotation_ground_truth(c943)
    whole = signed_error(mesh, centers, radii, polygons)
    assert whole == deviation_map(mesh, centers, radii, polygons, samples=5_000).signed
    part = signed_error(mesh, centers, radii, polygons, vertices=mesh.n_vertices // 4)
    assert part.too_big_share == pytest.approx(whole.too_big_share, abs=0.03)
    assert part.too_small_share == pytest.approx(whole.too_small_share, abs=0.03)
    assert part.hidden_share == pytest.approx(whole.hidden_share, abs=0.03)


def test_a_surface_built_again_is_measured_once(c943):
    """A sweep's ``memo``: the same surface from another setting gets the first
    build's numbers, marked ``reused``; a different surface is measured."""
    from sbfsem.service.facade import SbfsemService

    svc = SbfsemService(offline=True)
    memo: dict = {}
    first = measure_render(c943, "tube", service=svc, samples=5_000, signed_vertices=2_000,
                           memo=memo)
    # Smoothing passes leave a tube as it is (the tube preset carries none).
    again = measure_render(c943, "tube", {"smooth_iterations": 3}, service=svc, samples=5_000,
                           signed_vertices=2_000, memo=memo)
    other = measure_render(c943, "original", service=svc, samples=5_000,
                           signed_vertices=2_000, memo=memo)
    assert first.mesh_sha1 == again.mesh_sha1 != other.mesh_sha1
    assert not first.reused and again.reused and not other.reused
    assert again.deviation_s == 0.0 and again.signed_s == 0.0
    skip = {"options", "build_s", "peak_rss_mb", "deviation_s", "signed_s", "reused",
            "estimate_mb", "timestamp"}
    a, b = first.to_dict(), again.to_dict()
    assert {k: v for k, v in a.items() if k not in skip} == {k: v for k, v in b.items()
                                                            if k not in skip}
    assert first.signed_vertices == min(first.vertices, 2_000)


def test_a_build_that_fails_or_overruns_is_a_failure_record(c943, tmp_path, monkeypatch):
    """"Always renders" is a failure count: an exception or the time cap is a record in
    --json's ``failures``, beside the results."""
    import time as _time

    from sbfsem import progress

    class _Svc:
        def __init__(self, **_):
            pass

        def load_neuron(self, *_a, **_k):
            return None

        def neuron(self, *_a):
            return c943

        def build_mesh(self, neuron, **options):
            if options.get("tie_um") == 1:
                raise RuntimeError("no surface")
            while True:   # a build that never ends, stopping where it may
                progress.check_stop()
                _time.sleep(0.01)

        def close(self):
            pass

    monkeypatch.setattr(measure, "SbfsemService", _Svc)
    with pytest.raises(measure.BuildTimeout):
        measure_render(c943, "voxel2", service=_Svc(), timeout_s=0.1)
    out = tmp_path / "run.json"
    assert main(["943", "--technique", "voxel2", "--in-process", "--timeout", "0.1",
                 "--json", str(out)]) == 1
    assert main(["943", "--technique", "voxel2", "--in-process", "--set", "tie_um=1",
                 "--json", str(tmp_path / "boom.json")]) == 1
    (late,) = json.loads(out.read_text())["failures"]
    assert (late["stage"], late["failed"], late["cell"]) == ("timeout", True, 943)
    (boom,) = json.loads((tmp_path / "boom.json").read_text())["failures"]
    assert boom["stage"] == "build" and "no surface" in boom["error"]
    assert boom["options"]["tie_um"] == 1


def test_measure_render_rejects_a_mistyped_knob(c943):
    with pytest.raises(ValueError, match="unknown render option"):
        measure_render(c943, "voxel", {"voxel_smoothing_um": 0.3})


def test_cli_lists_and_tabulates(capsys, tmp_path, monkeypatch, c943):
    assert main(["--list"]) == 0
    out = capsys.readouterr().out
    assert "voxel" in out and "tie_um" in out

    # --in-process avoids spawning a child; the neuron comes from a stub
    # service so no cache or network is involved.
    real = measure.SbfsemService(offline=True)

    class _Svc:
        def __init__(self, **_):
            pass

        def load_neuron(self, *_a, **_k):
            return None

        def neuron(self, *_a):
            return c943

        def build_mesh(self, neuron, **options):
            return real.build_mesh(neuron, **options)

        def close(self):
            pass

    monkeypatch.setattr(measure, "SbfsemService", _Svc)
    before = tmp_path / "before.json"
    assert main(["943", "--technique", "original", "--in-process",
                 "--samples", "3000", "--json", str(before)]) == 0
    out = capsys.readouterr().out
    assert "c943 original" in out and before.exists()
    assert main(["943", "--technique", "original", "--in-process",
                 "--samples", "3000", "--compare", str(before)]) == 0
    out = capsys.readouterr().out
    assert "Δ vs baseline" in out


def test_voxel2_is_a_named_technique():
    from sbfsem.service.measure import TECHNIQUES, technique_options

    assert "voxel2" in TECHNIQUES
    assert technique_options("voxel2", {"voxel2_um": 0.1}) == {
        "method": "cylinder", "pathway": "voxel2", "voxel2_um": 0.1,
    }

"""Tilt: the one rigid turn that levels a volume's IPL (2.124.0, the volume-alignment plan's stage 2).

The INL and GCL markers are fitted as two parallel planes; the smallest turn that
brings their normal onto ±Z, about the INL plane's point over the markers' centroid,
which goes to Z = 0.  The analytic cases know the turn exactly; the five volumes
with markers pin the angles measured on 2026-12-16.
"""

from __future__ import annotations

import numpy as np
import pytest

from sbfsem.analysis.boundary import (
    FLATTEN_BY,
    fit_tilt,
    flatten_by,
    load_ipl_boundaries,
    load_ipl_tilt,
)


def _layer(z, n: int = 15, lo: float = 0.0, hi: float = 100.0) -> np.ndarray:
    """Markers on an n x n grid at heights z(x, y), µm."""
    x, y = np.meshgrid(np.linspace(lo, hi, n), np.linspace(lo, hi, n))
    return np.column_stack([x.ravel(), y.ravel(), z(x, y).ravel()])


def _orthonormal(r: np.ndarray) -> None:
    np.testing.assert_allclose(r @ r.T, np.eye(3), atol=1e-12)
    assert np.linalg.det(r) == pytest.approx(1.0, abs=1e-12)  # a turn, never a mirror


def test_a_level_ipl_is_not_turned_only_lifted_so_the_inl_is_at_0():
    inl = _layer(lambda x, y: 0 * x + 40.0)
    gcl = _layer(lambda x, y: 0 * x + 70.0)
    tilt = fit_tilt(inl, gcl)
    assert tilt.angle_deg == pytest.approx(0.0, abs=1e-9)
    np.testing.assert_allclose(tilt.rotation, np.eye(3), atol=1e-12)
    assert tilt.gcl_z_um == pytest.approx(30.0, abs=1e-9)
    assert tilt.rms_um == pytest.approx(0.0, abs=1e-9)
    moved = tilt.apply(np.vstack([inl, gcl]))
    np.testing.assert_allclose(moved[:, :2], np.vstack([inl, gcl])[:, :2], atol=1e-9)
    np.testing.assert_allclose(moved[: len(inl), 2], 0.0, atol=1e-9)
    np.testing.assert_allclose(moved[len(inl):, 2], 30.0, atol=1e-9)


@pytest.mark.parametrize("degrees", [5.0, 20.0, 35.0])
def test_a_tilted_ipl_is_turned_by_its_tilt_and_lies_flat(degrees):
    """Two parallel planes tilted about Y, 30 µm apart along Z: the turn is the tilt,
    and the IPL between them is 30 cos(tilt) thick."""
    slope = np.tan(np.radians(degrees))
    inl = _layer(lambda x, y: slope * x + 10.0)
    gcl = _layer(lambda x, y: slope * x + 40.0)
    tilt = fit_tilt(inl, gcl, "test")
    _orthonormal(tilt.rotation)
    assert tilt.angle_deg == pytest.approx(degrees, abs=1e-9)
    assert tilt.gcl_z_um == pytest.approx(30.0 * np.cos(np.radians(degrees)), abs=1e-9)
    np.testing.assert_allclose(tilt.normal, [-np.sin(np.radians(degrees)), 0.0, np.cos(np.radians(degrees))],
                               atol=1e-12)
    inl_flat, gcl_flat = tilt.apply(inl), tilt.apply(gcl)
    np.testing.assert_allclose(inl_flat[:, 2], 0.0, atol=1e-9)
    np.testing.assert_allclose(gcl_flat[:, 2], tilt.gcl_z_um, atol=1e-9)
    # Rigid: every distance kept.
    pts = np.vstack([inl, gcl])
    moved = tilt.apply(pts)
    np.testing.assert_allclose(np.linalg.norm(moved[1:] - moved[:-1], axis=1),
                               np.linalg.norm(pts[1:] - pts[:-1], axis=1), atol=1e-9)
    # Turned about Y alone: Y is kept.
    np.testing.assert_allclose(moved[:, 1], pts[:, 1], atol=1e-9)


def test_a_gcl_below_the_inl_stays_below_it_with_no_mirror():
    """The monkey volumes' GCL lies under their INL: the turn takes the normal to −Z,
    the nearer pole, so the volume is not turned over."""
    inl = _layer(lambda x, y: 0.1 * x - 0.05 * y + 50.0)
    gcl = _layer(lambda x, y: 0.1 * x - 0.05 * y + 20.0)
    tilt = fit_tilt(inl, gcl)
    _orthonormal(tilt.rotation)
    assert tilt.normal[2] < 0
    assert tilt.angle_deg == pytest.approx(np.degrees(np.arctan(np.hypot(0.1, 0.05))), abs=1e-9)
    assert tilt.gcl_z_um == pytest.approx(-30.0 / np.sqrt(1 + 0.1**2 + 0.05**2), abs=1e-9)
    np.testing.assert_allclose(tilt.apply(gcl)[:, 2], tilt.gcl_z_um, atol=1e-9)


def test_one_layer_marked_more_densely_does_not_lean_the_fit():
    """Both layers share one slope, each its own offset: an INL marked four times as
    densely on one side cannot pull the plane, as one plane through every marker would."""
    slope = np.tan(np.radians(10.0))
    inl = np.vstack([_layer(lambda x, y: slope * x, n=10),
                     _layer(lambda x, y: slope * x, n=20, lo=0.0, hi=30.0)])
    gcl = _layer(lambda x, y: slope * x + 25.0, n=6)
    assert fit_tilt(inl, gcl).angle_deg == pytest.approx(10.0, abs=1e-9)


def test_too_few_markers_and_one_plane_are_refused():
    inl = _layer(lambda x, y: 0 * x)
    with pytest.raises(ValueError, match="at least 3 markers"):
        fit_tilt(inl, inl[:2])
    with pytest.raises(ValueError, match="one plane"):
        fit_tilt(inl, inl)
    with pytest.raises(ValueError, match="no IPL boundary markers"):
        load_ipl_tilt("rpc1")


def test_the_two_ways_to_flatten():
    assert FLATTEN_BY == ("warp", "tilt")
    assert flatten_by("tilt") == "tilt"
    with pytest.raises(ValueError, match="warp or tilt"):
        flatten_by("bend")


# Measured 2026-12-16 from the markers shipped with the package: the angle and where the
# GCL plane lies once turned (µm; below 0 where the GCL is under the INL).
MEASURED = {
    "NeitzInferiorMonkey": (12.82, -27.46),
    "NeitzNasalMonkey": (3.22, -28.58),
    "NeitzTemporalMonkey": (7.63, -24.43),
    "RC1": (0.28, 15.10),
    "RC2": (0.45, 42.37),
}


@pytest.mark.parametrize("source", sorted(MEASURED))
def test_each_marked_volumes_tilt(source):
    angle, gcl_z = MEASURED[source]
    tilt = load_ipl_tilt(source)
    _orthonormal(tilt.rotation)
    assert tilt.angle_deg == pytest.approx(angle, abs=0.01)
    assert tilt.gcl_z_um == pytest.approx(gcl_z, abs=0.01)
    b = load_ipl_boundaries(source)
    # The same markers the surfaces are fitted to, so the same turn.
    np.testing.assert_allclose(b.tilt.rotation, tilt.rotation, atol=1e-12)
    np.testing.assert_allclose(b.level(b.inl.marker_xyz_um()), tilt.apply(b.inl.marker_xyz_um()), atol=1e-9)
    # The INL markers end up about Z = 0, the GCL's about the GCL plane.
    assert abs(np.median(tilt.apply(b.inl.marker_xyz_um())[:, 2])) < 2.0
    assert np.median(tilt.apply(b.gcl.marker_xyz_um())[:, 2]) == pytest.approx(gcl_z, abs=1.0)
    assert set(tilt.as_dict()) == {"angle_deg", "normal", "pivot_um", "gcl_z_um", "rotation", "rms_um", "n_markers"}
